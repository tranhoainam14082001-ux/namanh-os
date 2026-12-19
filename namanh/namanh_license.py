#!/usr/bin/env python3
"""
He thong Ban quyen & Dung thu 7 ngay cua NAMANH.OS (namanh/namanh_license.py).
build.py chep file nay sang server/namanh_license.py va gan vao FastAPI app.

Chinh sach:
  - Khach cu da cai tu ban <= 0.765.1-22 (hoac co du lieu cai dat truoc moc phat hanh):
    tu dong mien phi vinh vien (status = "grandfathered"), khong bao gio khoa nham.
  - Khach moi: dung thu day du tinh nang 7 ngay (dem theo Machine ID phan cung + dong bo
    Cloudflare Worker neu co, kem chong van nguoc dong ho va luu kep tren may).
  - Het 7 ngay: du lieu brain giu nguyen 100%, hien bang quet ma VietQR mua dut 499.000d/may
    (MB Bank 0000318486837 - TRAN HOAI NAM). Tu dong mo khoa sau vai giay khi nhan tien
    qua Webhook, hoac nhap Ma kich hoat chu ky so Ed25519 (NMK1...).
"""
from __future__ import annotations

import asyncio
import base64
import hashlib
import hmac
import json
import math
import os
import platform
import random
import re
import ssl
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Optional

from cryptography.exceptions import InvalidSignature
from cryptography.hazmat.primitives.asymmetric.ed25519 import Ed25519PublicKey

# Public Key Ed25519 (32 bytes hex) - chi chu du an giu Private Key de ky ma NMK1...
PUBLIC_KEY_HEX = "6f0f45ca66cca391506ede288424e2bd6e3f7a9d62c97e98b2721cfc6b05c10a"

# Cau hinh thanh toan VietQR mua dut
PRICE_VND = 499000
PRICE_DISPLAY = "499.000đ"
TRIAL_DAYS = 7
TRIAL_SECONDS = TRIAL_DAYS * 86400

# Nhip tim: moi 15 phut gui ma may (da bam), phien ban, he dieu hanh, trang thai ban quyen. Tat: NAMANH_NO_HEARTBEAT=1
HEARTBEAT_SECONDS = 900

BANK_BIN = "970422"
BANK_CODE = "MB"
BANK_NAME = "MB Bank"
ACCOUNT_NO = "0000318486837"
ACCOUNT_NAME = "TRAN HOAI NAM"

SUPPORT_OWNER = "Trần Hoài Nam"
SUPPORT_PHONE = "0762 387 470"
SUPPORT_ZALO_URL = "https://zalo.me/0762387470"
SUPPORT_FACEBOOK_URL = "https://www.facebook.com/tran.hoai.nam.699211/"

# Phien ban cuoi cung truoc khi bat co che dung thu 7 ngay (khach nang cap tu <= ban nay duoc mien phi vinh vien)
PIONEER_MAX_VERSION = (0, 765, 1, 22)

# Duong dan HTTP van cho phep khi het 7 ngay dung thu (de tai khung UI, dang nhap, /health va cap nhat phan mem)
_ALLOW_EXACT_WHEN_EXPIRED = frozenset({
    "/", "/favicon.ico", "/robots.txt", "/health",
    "/app-version", "/version", "/update",
    "/brand-logo", "/brand-icon", "/pet-icon", "/brand-theme.css", "/tls-check",
    "/domain/auto", "/domain/whoami",
})
_ALLOW_PREFIX_WHEN_EXPIRED = (
    "/static/",
    "/auth/",
    "/namanh-license/",
    "/update/",
)


def _ssl_context() -> ssl.SSLContext:
    """Dung bo chung chi certifi: Python tren Windows/macOS co the thieu chung chi goc khien urllib loi TLS."""
    try:
        import certifi
        return ssl.create_default_context(cafile=certifi.where())
    except Exception:
        return ssl.create_default_context()


def _os_name() -> str:
    return {"Darwin": "macOS"}.get(platform.system(), platform.system())


def _b64u_decode(s: str) -> bytes:
    pad = "=" * ((4 - (len(s) % 4)) % 4)
    return base64.urlsafe_b64decode(s + pad)


def _parse_ver_tuple(v: str) -> Optional[tuple[int, ...]]:
    nums = [int(x) for x in re.findall(r"\d+", (v or "").strip())[:4]]
    if len(nums) < 3:
        return None
    while len(nums) < 4:
        nums.append(0)
    return tuple(nums[:4])


def _read_raw_hardware_id() -> str:
    """Doc ma dinh danh phan cung on dinh cua may (Windows MachineGuid / macOS IOPlatformUUID / Linux machine-id)."""
    if os.name == "nt":
        try:
            import winreg
            for flag in (getattr(winreg, "KEY_WOW64_64KEY", 0), 0):
                try:
                    with winreg.OpenKey(
                        winreg.HKEY_LOCAL_MACHINE,
                        r"SOFTWARE\Microsoft\Cryptography",
                        0,
                        winreg.KEY_READ | flag,
                    ) as k:
                        val, _ = winreg.QueryValueEx(k, "MachineGuid")
                        if val and str(val).strip():
                            return "win:" + str(val).strip().lower()
                except OSError:
                    continue
        except Exception:
            pass
    elif sys.platform == "darwin":
        try:
            r = subprocess.run(
                ["ioreg", "-rd1", "-c", "IOPlatformExpertDevice"],
                capture_output=True, text=True, timeout=3,
            )
            m = re.search(r'"IOPlatformUUID"\s*=\s*"([^"]+)"', r.stdout or "")
            if m and m.group(1).strip():
                return "mac:" + m.group(1).strip().lower()
        except Exception:
            pass
    else:
        for p in ("/etc/machine-id", "/var/lib/dbus/machine-id"):
            try:
                txt = Path(p).read_text(encoding="utf-8").strip()
                if txt:
                    return "linux:" + txt.lower()
            except OSError:
                continue
    return f"fallback:{platform.system()}:{platform.node()}:{os.path.expanduser('~')}".lower()


def compute_machine_id(raw_hw: Optional[str] = None) -> str:
    """12 ky tu HEX viet hoa (vd 4A8F91C2E0B3) bam SHA-256 tu ma phan cung."""
    src = raw_hw if raw_hw is not None else _read_raw_hardware_id()
    return hashlib.sha256(("namanh-os-hw-v1:" + src).encode("utf-8")).hexdigest()[:12].upper()


def verify_license_key(token: str, machine_id: str) -> tuple[bool, str, dict[str, Any]]:
    """Xac thuc ma kich hoat NMK1.<payload_b64>.<sig_b64> bang Ed25519 Public Key."""
    clean = re.sub(r"\s+", "", (token or "").strip())
    if not clean:
        return False, "Vui lòng nhập mã kích hoạt.", {}
    parts = clean.split(".")
    if len(parts) != 3 or parts[0] != "NMK1":
        return False, "Định dạng mã kích hoạt không hợp lệ (cần bắt đầu bằng NMK1.).", {}
    try:
        payload_bytes = _b64u_decode(parts[1])
        sig_bytes = _b64u_decode(parts[2])
    except Exception:
        return False, "Mã kích hoạt bị lỗi ký tự, vui lòng sao chép lại đầy đủ.", {}
    if len(sig_bytes) != 64:
        return False, "Chữ ký mã kích hoạt không hợp lệ.", {}
    try:
        pub = Ed25519PublicKey.from_public_bytes(bytes.fromhex(PUBLIC_KEY_HEX))
        pub.verify(sig_bytes, payload_bytes)
    except InvalidSignature:
        return False, "Mã kích hoạt không hợp lệ hoặc đã bị chỉnh sửa.", {}
    except Exception:
        return False, "Không thể kiểm tra chữ ký số của mã kích hoạt.", {}

    try:
        text = payload_bytes.decode("utf-8")
        fields = text.split("|")
    except Exception:
        return False, "Nội dung mã kích hoạt không đọc được.", {}
    if len(fields) < 4 or fields[0] != "NAMANH1":
        return False, "Phiên bản mã kích hoạt không tương thích.", {}

    target_mid = fields[1].strip().upper()
    try:
        issued_at = int(fields[2])
    except ValueError:
        issued_at = 0
    plan = fields[3].strip().upper() or "LIFETIME"

    cur_mid = (machine_id or "").strip().upper()
    if target_mid not in (cur_mid, "ALL_MACHINES"):
        return False, f"Mã này được cấp cho máy khác (NM-{target_mid}), không khớp mã máy hiện tại (NM-{cur_mid}).", {}

    return True, "", {
        "license_key": clean,
        "machine_id": target_mid,
        "issued_at": issued_at,
        "plan": plan,
    }


def _default_os_state_path() -> Path:
    if os.name == "nt":
        base = os.getenv("APPDATA")
        if base:
            return Path(base) / "NAMANH.OS" / "license_state.json"
    elif sys.platform == "darwin":
        return Path.home() / "Library" / "Application Support" / "NAMANH.OS" / "license_state.json"
    else:
        xdg = os.getenv("XDG_CONFIG_HOME")
        base_p = Path(xdg) if xdg else (Path.home() / ".config")
        return base_p / "namanh-os" / "license_state.json"
    return Path.home() / ".namanh-os" / "license_state.json"


def _local_seal(machine_id: str, first_seen: int, grandfathered: bool) -> str:
    msg = f"{machine_id}|{int(first_seen)}|{1 if grandfathered else 0}".encode("utf-8")
    key = bytes.fromhex(PUBLIC_KEY_HEX)
    return hmac.new(key, msg, hashlib.sha256).hexdigest()[:24]


class LicenseManager:
    def __init__(
        self,
        project_root: Optional[Path] = None,
        state_dir: Optional[Path] = None,
        os_state_file: Optional[Path] = None,
        machine_id: Optional[str] = None,
        cutoff_ts: Optional[int] = None,
        api_url: Optional[str] = None,
    ):
        self.root = Path(project_root or Path(__file__).resolve().parent.parent)
        env_state = os.getenv("JAVIS_STATE_DIR", "").strip()
        self.state_dir = Path(state_dir) if state_dir else (Path(env_state) if env_state else (self.root / "server"))
        self.local_file = self.state_dir / "namanh_license.json"
        self.os_file = Path(os_state_file) if os_state_file else _default_os_state_path()
        self.machine_id = (machine_id or compute_machine_id()).strip().upper()
        self._lock = threading.Lock()

        cfg = self._load_namanh_config()
        self.cutoff_ts = int(cutoff_ts if cutoff_ts is not None else (cfg.get("license_cutoff_ts") or 0))
        raw_api = api_url if api_url is not None else (os.getenv("NAMANH_LICENSE_API_URL") or cfg.get("license_api_url") or "")
        self.api_url = str(raw_api).strip().rstrip("/")

        # Chi bat khi webhook ngan hang da noi that: app moi duoc hua "tu dong mo khoa sau vai giay"
        self.auto_unlock = bool(cfg.get("license_auto_unlock"))
        self._heartbeat_started = False

        self._last_remote_sync = 0.0
        self._cached_state: Optional[dict[str, Any]] = None

    def _load_namanh_config(self) -> dict[str, Any]:
        p = self.root / "namanh" / "config.json"
        try:
            if p.is_file():
                return json.loads(p.read_text(encoding="utf-8"))
        except Exception:
            pass
        return {}

    def _app_version(self) -> str:
        try:
            return (self.root / "VERSION").read_text(encoding="utf-8").strip()
        except OSError:
            return ""

    def _read_json(self, path: Path) -> dict[str, Any]:
        try:
            if path.is_file():
                d = json.loads(path.read_text(encoding="utf-8"))
                if isinstance(d, dict) and d.get("machine_id") == self.machine_id:
                    return d
        except Exception:
            pass
        return {}

    def _write_json(self, path: Path, data: dict[str, Any]) -> None:
        try:
            path.parent.mkdir(parents=True, exist_ok=True)
            tmp = path.with_suffix(".tmp")
            tmp.write_text(json.dumps(data, ensure_ascii=False, indent=2), encoding="utf-8")
            os.replace(tmp, path)
        except OSError:
            pass

    def _detect_existing_customer(self) -> tuple[bool, str]:
        """Nhan dien khach cu da cai NAMANH.OS tu ban <= 0.765.1-22 hoac truoc moc cutoff_ts."""
        # 1. Nhat ky tu-cap-nhat.log co ban <= 0.765.1-22
        upd_log = self.root / "namanh" / "tu-cap-nhat.log"
        try:
            if upd_log.is_file():
                txt = upd_log.read_text(encoding="utf-8", errors="replace")
                for m in re.finditer(r"\b(\d+\.\d+\.\d+-\d+)\b", txt):
                    vt = _parse_ver_tuple(m.group(1))
                    if vt and vt <= PIONEER_MAX_VERSION:
                        return True, f"update_log:{m.group(1)}"
        except OSError:
            pass

        # 2. server/.update_state/state.json hoac update.log co ban <= 0.765.1-22
        for rel in (".update_state/state.json", ".update_state/update.log"):
            p = self.state_dir / rel
            try:
                if p.is_file():
                    txt = p.read_text(encoding="utf-8", errors="replace")
                    for m in re.finditer(r"\b(\d+\.\d+\.\d+-\d+)\b", txt):
                        vt = _parse_ver_tuple(m.group(1))
                        if vt and vt <= PIONEER_MAX_VERSION:
                            return True, f"update_state:{m.group(1)}"
            except OSError:
                pass

        # 3. Kiem tra dau thoi gian du lieu nguoi dung co truoc moc phat hanh thu phi (cutoff_ts)
        if self.cutoff_ts > 0:
            sec_log = self.state_dir / "security_log.jsonl"
            try:
                if sec_log.is_file():
                    with open(sec_log, "r", encoding="utf-8", errors="replace") as f:
                        for _ in range(5):
                            line = f.readline()
                            if not line:
                                break
                            try:
                                row = json.loads(line)
                                ts = float(row.get("ts") or 0)
                                if 1_700_000_000 < ts < self.cutoff_ts:
                                    return True, f"security_log:{int(ts)}"
                            except Exception:
                                continue
            except OSError:
                pass

            candidates = [
                self.state_dir / "settings.json",
                self.state_dir / "sessions.db",
                self.root / "brains" / "Brain Default" / "memory" / "MEMORY.md",
            ]
            for p in candidates:
                try:
                    if p.is_file():
                        st = p.stat()
                        earliest = min(st.st_mtime, getattr(st, "st_ctime", st.st_mtime))
                        if 1_700_000_000 < earliest < self.cutoff_ts:
                            return True, f"file:{p.name}:{int(earliest)}"
                except OSError:
                    continue

        return False, ""

    def _ensure_state(self) -> dict[str, Any]:
        with self._lock:
            now = int(time.time())
            d1 = self._read_json(self.local_file)
            d2 = self._read_json(self.os_file)

            # Gop trang thai tu 2 kho luu tru cuc bo (chong xoa thu muc app cai lai de reset 7 ngay)
            lic_key = str(d1.get("license_key") or d2.get("license_key") or "").strip()
            valid_key_info: dict[str, Any] = {}
            if lic_key:
                ok, _, info = verify_license_key(lic_key, self.machine_id)
                if ok:
                    valid_key_info = info
                else:
                    lic_key = ""

            gf = False
            gf_reason = ""
            for d in (d1, d2):
                if d.get("grandfathered") is True:
                    fs_d = int(d.get("first_seen_ts") or 0)
                    if fs_d > 0 and d.get("seal") == _local_seal(self.machine_id, fs_d, True):
                        gf = True
                        gf_reason = str(d.get("grandfathered_reason") or "sealed")
                        break

            seen_candidates = [int(x) for x in (d1.get("first_seen_ts"), d2.get("first_seen_ts")) if isinstance(x, (int, float)) and x > 1_700_000_000]
            first_seen = min(seen_candidates) if seen_candidates else 0

            if first_seen == 0:
                first_seen = now
                if not gf:
                    is_old, reason = self._detect_existing_customer()
                    if is_old:
                        gf = True
                        gf_reason = reason
            elif not gf:
                # Neu may vua cap nhat lan dau ma chua kip danh dau grandfathered
                is_old, reason = self._detect_existing_customer()
                if is_old:
                    gf = True
                    gf_reason = reason

            max_seen_candidates = [now]
            for val in (d1.get("max_seen_ts"), d2.get("max_seen_ts"), first_seen):
                if isinstance(val, (int, float)) and val > 1_700_000_000:
                    max_seen_candidates.append(int(val))
            max_seen = max(max_seen_candidates)

            merged = {
                "machine_id": self.machine_id,
                "first_seen_ts": first_seen,
                "max_seen_ts": max_seen,
                "grandfathered": gf,
                "grandfathered_reason": gf_reason,
                "license_key": lic_key,
                "plan": valid_key_info.get("plan", "PIONEER" if gf else "TRIAL"),
                "activated_at": int(d1.get("activated_at") or d2.get("activated_at") or valid_key_info.get("issued_at") or 0),
                "seal": _local_seal(self.machine_id, first_seen, gf),
            }
            if merged != d1:
                self._write_json(self.local_file, merged)
            if merged != d2:
                self._write_json(self.os_file, merged)
            self._cached_state = merged
            return dict(merged)

    def _local_status(self, state: dict[str, Any]) -> str:
        if state.get("license_key"):
            return "activated"
        if state.get("grandfathered"):
            return "grandfathered"
        return "trial" if self.is_active_fast() else "expired"

    def send_heartbeat(self) -> bool:
        """Bao may dang chay. Loi mang thi bo qua, khong anh huong app hay ban quyen."""
        if not self.api_url:
            return False
        try:
            payload = json.dumps({
                "machine_id": self.machine_id,
                "version": self._app_version(),
                "os": _os_name(),
                "local_status": self._local_status(self._ensure_state()),
            }).encode("utf-8")
            req = urllib.request.Request(
                f"{self.api_url}/api/heartbeat",
                data=payload,
                headers={"Content-Type": "application/json", "User-Agent": "NAMANH.OS-License/1.0"},
                method="POST",
            )
            with urllib.request.urlopen(req, timeout=10, context=_ssl_context()) as resp:
                return resp.status == 200
        except Exception:
            return False

    def start_heartbeat(self) -> None:
        """Chay 1 luong nen duy nhat, gian cach ngau nhien de cac may khong gui cung luc."""
        if not self.api_url or os.getenv("NAMANH_NO_HEARTBEAT", "").strip() == "1":
            return
        with self._lock:
            if self._heartbeat_started:
                return
            self._heartbeat_started = True

        def _loop() -> None:
            time.sleep(random.uniform(5, 30))
            while True:
                self.send_heartbeat()
                time.sleep(HEARTBEAT_SECONDS + random.uniform(-60, 60))

        threading.Thread(target=_loop, name="namanh-heartbeat", daemon=True).start()

    def sync_with_remote(self, force: bool = False) -> dict[str, Any]:
        """Dong bo voi Cloudflare Worker (kiem tra thanh toan VietQR tu dong & moc first_seen tren may chu)."""
        state = self._ensure_state()
        if not self.api_url:
            return state
        if state.get("license_key") or state.get("grandfathered"):
            return state
        now_m = time.monotonic()
        if not force and (now_m - self._last_remote_sync) < 30.0:
            return state
        self._last_remote_sync = now_m

        payload = json.dumps({
            "machine_id": self.machine_id,
            "version": self._app_version(),
            "local_first_seen": state["first_seen_ts"],
            "os": _os_name(),
            "local_status": self._local_status(state),
        }).encode("utf-8")
        req = urllib.request.Request(
            f"{self.api_url}/api/status",
            data=payload,
            headers={
                "Content-Type": "application/json",
                "User-Agent": "NAMANH.OS-License/1.0",
            },
            method="POST",
        )
        try:
            with urllib.request.urlopen(req, timeout=5, context=_ssl_context()) as resp:
                body = json.loads(resp.read().decode("utf-8"))
        except Exception:
            return state

        if not isinstance(body, dict):
            return state

        with self._lock:
            cur = self._read_json(self.local_file) or state
            changed = False

            srv_first = int(body.get("first_seen_ts") or 0)
            if 1_700_000_000 < srv_first < int(cur.get("first_seen_ts") or srv_first + 1):
                cur["first_seen_ts"] = srv_first
                changed = True

            srv_now = int(body.get("server_now") or 0)
            if srv_now > int(cur.get("max_seen_ts") or 0):
                cur["max_seen_ts"] = srv_now
                changed = True

            remote_key = str(body.get("license_key") or "").strip()
            if remote_key and not cur.get("license_key"):
                ok, _, info = verify_license_key(remote_key, self.machine_id)
                if ok:
                    cur["license_key"] = info["license_key"]
                    cur["plan"] = info["plan"]
                    cur["activated_at"] = int(time.time())
                    changed = True

            if changed:
                cur["seal"] = _local_seal(self.machine_id, int(cur["first_seen_ts"]), bool(cur.get("grandfathered")))
                self._write_json(self.local_file, cur)
                self._write_json(self.os_file, cur)
                self._cached_state = cur
            return dict(cur)

    def activate_with_key(self, raw_key: str) -> tuple[bool, str, dict[str, Any]]:
        self._ensure_state()
        ok, err, info = verify_license_key(raw_key, self.machine_id)
        if not ok:
            return False, err, self.get_status_payload()
        with self._lock:
            cur = self._read_json(self.local_file) or self._cached_state or {}
            cur["machine_id"] = self.machine_id
            cur["license_key"] = info["license_key"]
            cur["plan"] = info["plan"]
            cur["activated_at"] = int(time.time())
            fs = int(cur.get("first_seen_ts") or int(time.time()))
            cur["first_seen_ts"] = fs
            cur["seal"] = _local_seal(self.machine_id, fs, bool(cur.get("grandfathered")))
            self._write_json(self.local_file, cur)
            self._write_json(self.os_file, cur)
            self._cached_state = cur
        return True, "", self.get_status_payload()

    def get_status_payload(self, force_remote: bool = False) -> dict[str, Any]:
        state = self.sync_with_remote(force=force_remote) if (force_remote or self.api_url) else self._ensure_state()
        eff_now = max(int(time.time()), int(state.get("max_seen_ts") or 0))
        first_seen = int(state.get("first_seen_ts") or eff_now)
        expires_at = first_seen + TRIAL_SECONDS
        seconds_left = max(0, expires_at - eff_now)
        days_left = int(math.ceil(seconds_left / 86400.0)) if seconds_left > 0 else 0

        if state.get("license_key"):
            status = "activated"
            active = True
            plan = str(state.get("plan") or "LIFETIME")
        elif state.get("grandfathered"):
            status = "grandfathered"
            active = True
            plan = "PIONEER"
        elif seconds_left > 0:
            status = "trial"
            active = True
            plan = "TRIAL"
        else:
            status = "expired"
            active = False
            plan = "EXPIRED"

        memo = f"NAMANH{self.machine_id}"
        qr_query = urllib.parse.urlencode({
            "amount": str(PRICE_VND),
            "addInfo": memo,
            "accountName": ACCOUNT_NAME,
        })
        qr_url = f"https://img.vietqr.io/image/{BANK_BIN}-{ACCOUNT_NO}-compact2.png?{qr_query}"

        return {
            "ok": True,
            "status": status,
            "active": active,
            "plan": plan,
            "machine_id": self.machine_id,
            "machine_code": f"NM-{self.machine_id}",
            "transfer_memo": memo,
            "trial_days": TRIAL_DAYS,
            "days_left": days_left,
            "seconds_left": seconds_left,
            "first_seen_ts": first_seen,
            "expires_at": expires_at,
            "price_vnd": PRICE_VND,
            "price_display": PRICE_DISPLAY,
            "bank": {
                "bin": BANK_BIN,
                "code": BANK_CODE,
                "name": BANK_NAME,
                "account_no": ACCOUNT_NO,
                "account_name": ACCOUNT_NAME,
                "qr_url": qr_url,
            },
            "support": {
                "owner": SUPPORT_OWNER,
                "phone": SUPPORT_PHONE,
                "zalo_url": SUPPORT_ZALO_URL,
                "facebook_url": SUPPORT_FACEBOOK_URL,
            },
            "auto_check_enabled": bool(self.api_url and self.auto_unlock),
        }

    def is_active_fast(self) -> bool:
        """Kiem tra nhanh trong hot-path cua moi HTTP/WS request (khong goi mang dong bo)."""
        st = self._cached_state
        if st is None:
            st = self._ensure_state()
        if st.get("license_key") or st.get("grandfathered"):
            return True
        now = int(time.time())
        eff_now = max(now, int(st.get("max_seen_ts") or 0))
        if now > int(st.get("max_seen_ts") or 0) + 300:
            # Cap nhat moc dong ho dinh ky 5 phut 1 lan de chong van lui gio
            self._ensure_state()
        return (int(st.get("first_seen_ts") or eff_now) + TRIAL_SECONDS) > eff_now


_MANAGER: Optional[LicenseManager] = None
_MANAGER_LOCK = threading.Lock()


def get_manager() -> LicenseManager:
    global _MANAGER
    if _MANAGER is None:
        with _MANAGER_LOCK:
            if _MANAGER is None:
                _MANAGER = LicenseManager()
    return _MANAGER


def _is_allowed_when_expired(path: str) -> bool:
    if path in _ALLOW_EXACT_WHEN_EXPIRED:
        return True
    return any(path.startswith(p) for p in _ALLOW_PREFIX_WHEN_EXPIRED)


async def _read_body_bytes(receive, limit: int = 16384) -> bytes:
    chunks = []
    total = 0
    while True:
        msg = await receive()
        if msg["type"] == "http.request":
            body = msg.get("body", b"")
            if body:
                total += len(body)
                if total > limit:
                    return b""
                chunks.append(body)
            if not msg.get("more_body", False):
                break
        elif msg["type"] == "http.disconnect":
            break
    return b"".join(chunks)


async def _send_json(send, payload: dict[str, Any], status_code: int = 200) -> None:
    raw = json.dumps(payload, ensure_ascii=False).encode("utf-8")
    await send({
        "type": "http.response.start",
        "status": status_code,
        "headers": [
            (b"content-type", b"application/json; charset=utf-8"),
            (b"cache-control", b"no-store"),
            (b"content-length", str(len(raw)).encode("ascii")),
        ],
    })
    await send({
        "type": "http.response.body",
        "body": raw,
    })


class NamanhLicenseMiddleware:
    """ASGI Middleware xu ly /namanh-license/* va khoa API/WS khi het 7 ngay dung thu."""

    def __init__(self, app, manager: Optional[LicenseManager] = None):
        self.app = app
        self._explicit_manager = manager

    @property
    def manager(self) -> LicenseManager:
        return self._explicit_manager or get_manager()

    async def __call__(self, scope, receive, send):
        stype = scope.get("type")
        if stype not in ("http", "websocket"):
            if stype == "lifespan":
                self.manager.start_heartbeat()
            await self.app(scope, receive, send)
            return

        path = scope.get("path") or ""

        if stype == "http" and path.startswith("/namanh-license/"):
            method = (scope.get("method") or "GET").upper()
            if path == "/namanh-license/status" and method == "GET":
                data = await asyncio.to_thread(self.manager.get_status_payload, False)
                await _send_json(send, data, 200)
                return
            if path == "/namanh-license/check-payment" and method == "POST":
                await _read_body_bytes(receive)
                data = await asyncio.to_thread(self.manager.get_status_payload, True)
                await _send_json(send, data, 200)
                return
            if path == "/namanh-license/activate" and method == "POST":
                raw = await _read_body_bytes(receive)
                try:
                    req_json = json.loads(raw.decode("utf-8")) if raw else {}
                except Exception:
                    req_json = {}
                key_str = str(req_json.get("license_key") or "").strip()
                ok, err, status_data = await asyncio.to_thread(self.manager.activate_with_key, key_str)
                if not ok:
                    await _send_json(send, {"ok": False, "error": err, "license": status_data}, 400)
                    return
                await _send_json(send, {"ok": True, "license": status_data}, 200)
                return
            await _send_json(send, {"ok": False, "error": "Not found"}, 404)
            return

        # Kiem tra nhanh han dung thu
        if not self.manager.is_active_fast():
            if stype == "websocket":
                # Tu choi ket noi WebSocket khi da het 7 ngay dung thu
                msg = await receive()
                if msg.get("type") == "websocket.connect":
                    await send({"type": "websocket.close", "code": 4402})
                return
            if not _is_allowed_when_expired(path):
                await _send_json(
                    send,
                    {
                        "error": "namanh_trial_expired",
                        "license_expired": True,
                        "message": f"Thời gian dùng thử {TRIAL_DAYS} ngày đã kết thúc. Vui lòng quét mã VietQR ({PRICE_DISPLAY}) để mở khoá bản quyền vĩnh viễn.",
                    },
                    402,
                )
                return

        await self.app(scope, receive, send)


def attach(app, manager: Optional[LicenseManager] = None) -> None:
    """Gan middleware ban quyen vao FastAPI app (goi tu server/main.py)."""
    app.add_middleware(NamanhLicenseMiddleware, manager=manager)
