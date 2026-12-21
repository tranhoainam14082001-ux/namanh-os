#!/usr/bin/env python3
"""
NAMANH.OS - doi ten, mau va logo cho mot ban cai Javis OS (ma nguon MIT cua Nguyen Minh Quy).

Chay trong thu muc cai Javis OS:   python namanh_rebrand.py
Chay lai bao nhieu lan cung duoc (sau moi lan cap nhat Javis OS thi chay lai).

Chi doi nhung gi NGUOI DUNG NHIN THAY (chu tren giao dien, mau, logo). Ten noi bo trong code
(bien, thu muc "Javis/", lenh, header) giu nguyen de khong hong chuong trinh.
File LICENSE (MIT) cua tac gia giu nguyen - day la dieu kien cua giay phep.
"""
import colorsys, io, math, re, sys, pathlib

BRAND = "NAMANH.OS"          # ten day du
SHORT = "NAMANH"             # ten ngan (thay cho chu "Javis" dung mot minh)
# ---- BANG MAU: xanh duong gradient + bac gradient ----
ACCENT_H, ACCENT_CMAX = 258.0, 0.20     # mau nhan chinh (cam cu) -> xanh duong
SILVER_H, SILVER_CMAX = 255.0, 0.035    # mau nhan phu (tim cu) -> bac anh xanh
GRAD_BTN   = 'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 48%, #2563eb 100%)'   # nut chinh: xanh duong dam sac net
GRAD_TEXT_LIGHT = 'linear-gradient(90deg, #1e3a8a 0%, #2563eb 45%, #64748b 100%)'  # chu thuong hieu (nen sang)
GRAD_TEXT_DARK  = 'linear-gradient(90deg, #93c5fd 0%, #e2e8f0 55%, #94a3b8 100%)'  # chu thuong hieu (nen toi): xanh -> bac
# ---- THANH BEN TRAI: nen navy dam (ca giao dien sang va toi), chu sang, kieu phan mem chuyen nghiep ----
SIDEBAR_CSS = (
    # bien mau rieng cho thanh ben: moi thanh phan ben trong tu dung theo
    'html .rail{--text:#e8edf5;--text2:#a9b4c6;--text3:#c3ccda;--surface-2:rgba(255,255,255,.06);'
    '--glass-brd:rgba(148,163,184,.14);--accent:#93c5fd;--panel-solid:#101b33;'
    'background:linear-gradient(180deg,#111d38 0%,#0c1529 55%,#0a1121 100%);border-right:1px solid rgba(148,163,184,.14);'
    'box-shadow:inset -1px 0 0 rgba(255,255,255,.03);padding:12px 10px}\n'
    # logo + ten: can trai, co vach ngan ben duoi
    'html .rail .rail-brand{justify-content:flex-start;padding:2px 6px 14px;margin-bottom:8px;border-bottom:1px solid rgba(148,163,184,.16);height:auto}\n'
    'html .rail .rail-brand .brand-mark{filter:drop-shadow(0 4px 10px rgba(37,99,235,.45))}\n'
    'html .rail .rail-brand-text,html[data-theme="light"] .rail .rail-brand-text{background:linear-gradient(90deg,#ffffff 0%,#dbe4f0 50%,#9fb0c8 100%);'
    '-webkit-background-clip:text;background-clip:text;color:transparent;letter-spacing:2px;font-size:14.5px}\n'
    # nhan nhom: chu nho, in hoa, gian chu, mau ro hon
    'html .rail .rail-grp-lbl{font-size:10.5px;font-weight:700;letter-spacing:1.1px;text-transform:uppercase;color:#94a3b8;padding:12px 8px 6px 4px}\n'
    'html .rail .rail-grp-lbl:hover{background:transparent;color:#e2e8f0}\n'
    'html .rail .rail-grp-ico{opacity:.65;margin-right:8px}\n'
    'html .rail .rail-grp-ico svg{width:14px;height:14px}\n'
    'html .rail .rail-group.has-active:not(.open)>.rail-grp-lbl{color:#93c5fd}\n'
    # muc: cao deu, bo goc, chu sang ro, re chuot sang nhe
    'html .rail .rail-item{color:#cbd5e1;border-radius:8px;padding:8px 10px 8px 14px;margin:1px 0;font-weight:500}\n'
    'html .rail .rail-item .rail-ico{color:#94a3b8}\n'
    'html .rail .rail-item:hover{color:#fff;background:rgba(255,255,255,.07)}\n'
    'html .rail .rail-item:hover .rail-ico{color:#c7d2fe}\n'
    # muc dang chon: nen xanh -> bac trong suot, chu trang, vach xanh sang ben trai
    'html .rail .rail-item.active{color:#fff;background:linear-gradient(90deg,rgba(59,130,246,.34) 0%,rgba(148,163,184,.14) 100%);'
    'box-shadow:inset 0 0 0 1px rgba(147,197,253,.22)}\n'
    'html .rail .rail-item.active .rail-ico{color:#93c5fd}\n'
    'html .rail .rail-item.active::before{background:linear-gradient(180deg,#93c5fd,#2563eb);border-radius:3px}\n'
    # chan: ngon ngu, phien ban, nut sao
    'html .rail .rail-lang{border-top:1px solid rgba(148,163,184,.16)}\n'
    'html .rail .rail-lang-sel{background:rgba(255,255,255,.06);color:#e2e8f0;border-color:rgba(148,163,184,.28)}\n'
    'html .rail .rail-foot .rf-ver{color:#94a3b8}\n'
    'html .rail .rail-foot .rf-author{color:#6b7a94}\n'
    'html .rail .rail-collapse-btn{color:#cbd5e1;border-color:rgba(148,163,184,.28)}\n'
    'html .rail .rail-foot .rf-star{background:rgba(255,255,255,.07);color:#f1f5f9;border:1px solid rgba(148,163,184,.28);box-shadow:none}\n'
    'html .rail .rail-foot .rf-star:hover{background:rgba(255,255,255,.13);border-color:rgba(148,163,184,.45)}\n'
)
# ---- NUT BAM: sua dung selector html[data-theme="light"] (khong co dau cach sau html) de tong sang sac net ----
LT = 'html[data-theme="light"] '
BUTTONS_CSS = (
    # token nut & nen cho tong sang va tong toi
    'html[data-theme="light"]{--bg:#f1f5f9;--bg2:#ffffff;--bg3:#e9eef5;--border:#dbe3ee;'
    '--text:#0f172a;--text2:#334155;--text3:#64748b;--btn-line:#cbd5e1;--btn-fill:#ffffff;--btn-fill-hover:#eff6ff}\n'
    'html:root{--btn-line:rgba(148,163,184,.36);--btn-fill:rgba(30,41,59,.85);--btn-fill-hover:rgba(51,65,85,.95)}\n'
    # nut phu (.ws-btn, .s-btn-ghost, .gcard-btn.ghost, .mp-btn): tong toi
    'html .ws-btn:not(.tm-icon),html .s-btn-ghost,html .gcard-btn.ghost,html .mp-btn:not(.primary){border-radius:10px;font-weight:600;'
    'background:linear-gradient(180deg,#243147 0%,#1a2436 100%);border:1px solid rgba(148,163,184,.38);color:#f1f5f9;'
    'box-shadow:0 1px 3px rgba(0,0,0,.35),inset 0 1px 0 rgba(255,255,255,.08);transition:transform .15s,box-shadow .15s,border-color .15s,color .15s,background .15s}\n'
    'html .ws-btn:not(.tm-icon):hover,html .s-btn-ghost:hover,html .gcard-btn.ghost:hover,html .mp-btn:not(.primary):hover{transform:translateY(-1px);'
    'border-color:#60a5fa;color:#ffffff;background:linear-gradient(180deg,#2d3d57 0%,#1f2b40 100%);box-shadow:0 4px 12px -4px rgba(59,130,246,.45)}\n'
    # nut phu: tong sang (vien xam xanh ro, nen trang xam, chu dam #1e293b)
    + LT + '.ws-btn:not(.tm-icon),' + LT + '.s-btn-ghost,' + LT + '.gcard-btn.ghost,' + LT + '.mp-btn:not(.primary){'
    'background:linear-gradient(180deg,#ffffff 0%,#f1f5f9 100%);border-color:#cbd5e1;color:#1e293b;'
    'box-shadow:0 1px 2px rgba(15,23,42,.08),inset 0 1px 0 #ffffff}\n'
    + LT + '.ws-btn:not(.tm-icon):hover,' + LT + '.s-btn-ghost:hover,' + LT + '.gcard-btn.ghost:hover,' + LT + '.mp-btn:not(.primary):hover{'
    'color:#1d4ed8;border-color:#3b82f6;background:linear-gradient(180deg,#ffffff 0%,#eff6ff 100%);box-shadow:0 4px 12px -4px rgba(37,99,235,.28)}\n'
    'html .ws-btn:not(.tm-icon):active,html .s-btn-ghost:active,html .gcard-btn.ghost:active,html .mp-btn:not(.primary):active{transform:translateY(0);box-shadow:inset 0 1px 2px rgba(15,23,42,.12)}\n'
    'html .ws-btn:disabled,html .s-btn-ghost:disabled{opacity:.52;box-shadow:none;transform:none;cursor:not-allowed}\n'
    # nut chinh dang .ws-btn.primary (vuot specificity cua nut phu o ca 2 tong) + #wsNew + .ag-save-btn
    'html .ws-btn.primary:not(.tm-icon),html #wsNew,html .ag-save-btn,html .agent-editor .ag-save-btn{'
    'background:linear-gradient(135deg,#1d4ed8 0%,#2563eb 100%);border:1px solid #3b82f6;color:#ffffff;font-weight:600;'
    'box-shadow:0 4px 12px -3px rgba(37,99,235,.48),inset 0 1px 0 rgba(255,255,255,.22)}\n'
    'html .ws-btn.primary:not(.tm-icon):hover,html #wsNew:hover,html .ag-save-btn:hover,html .agent-editor .ag-save-btn:hover{'
    'filter:brightness(1.08);color:#ffffff;border-color:#60a5fa;background:linear-gradient(135deg,#1d4ed8 0%,#2563eb 100%);box-shadow:0 6px 16px -4px rgba(37,99,235,.58)}\n'
    + LT + '.ws-btn.primary:not(.tm-icon),' + LT + '#wsNew,' + LT + '.ag-save-btn,' + LT + '.agent-editor .ag-save-btn{'
    'background:linear-gradient(135deg,#1d4ed8 0%,#2563eb 100%);border:1px solid #1d4ed8;color:#ffffff;'
    'box-shadow:0 4px 12px -3px rgba(37,99,235,.45),inset 0 1px 0 rgba(255,255,255,.22)}\n'
    + LT + '.ws-btn.primary:not(.tm-icon):hover,' + LT + '#wsNew:hover,' + LT + '.ag-save-btn:hover,' + LT + '.agent-editor .ag-save-btn:hover{'
    'filter:brightness(1.08);color:#ffffff;border-color:#1e40af;background:linear-gradient(135deg,#1d4ed8 0%,#2563eb 100%)}\n'
    # nut nguy hiem (xoa/thu hoi)
    'html .ws-btn.danger:not(.tm-icon),html .ws-btn.tm-danger:not(.tm-icon){color:#fca5a5;border-color:rgba(248,113,113,.42);background:rgba(127,29,29,.22)}\n'
    'html .ws-btn.danger:not(.tm-icon):hover,html .ws-btn.tm-danger:not(.tm-icon):hover{background:rgba(220,38,38,.28);color:#ffffff;border-color:#f87171;box-shadow:0 4px 12px -5px rgba(239,68,68,.45)}\n'
    + LT + '.ws-btn.danger:not(.tm-icon),' + LT + '.ws-btn.tm-danger:not(.tm-icon){color:#b91c1c;border-color:#fca5a5;background:linear-gradient(180deg,#ffffff,#fff1f2)}\n'
    + LT + '.ws-btn.danger:not(.tm-icon):hover,' + LT + '.ws-btn.tm-danger:not(.tm-icon):hover{color:#991b1b;border-color:#ef4444;background:#ffe4e6}\n'
    # nut icon tren thanh tren, nut chon Brain va nut icon trong workspace (.ws-ico)
    'html .hud-icon-btn,html .bp-btn,html .ws-ico{border-radius:11px;background:linear-gradient(180deg,#1e293b 0%,#151e2e 100%);'
    'border:1px solid rgba(148,163,184,.30);color:#e2e8f0;box-shadow:0 1px 2px rgba(0,0,0,.28);transition:transform .15s,box-shadow .15s,border-color .15s,color .15s,background .15s}\n'
    'html .bp-btn,html .ws-ico{border-radius:9px}\n'
    + LT + '.hud-icon-btn,' + LT + '.bp-btn,' + LT + '.ws-ico{background:linear-gradient(180deg,#ffffff 0%,#f1f5f9 100%);border-color:#cbd5e1;color:#1e293b;'
    'box-shadow:0 1px 2px rgba(15,23,42,.08),inset 0 1px 0 #ffffff}\n'
    'html .hud-icon-btn:hover,html .bp-btn:hover,html .ws-ico:hover{transform:translateY(-1px);color:#93c5fd;border-color:#60a5fa;box-shadow:0 4px 12px -4px rgba(37,99,235,.45)}\n'
    + LT + '.hud-icon-btn:hover,' + LT + '.bp-btn:hover,' + LT + '.ws-ico:hover{color:#1d4ed8;border-color:#3b82f6;background:linear-gradient(180deg,#ffffff 0%,#eff6ff 100%)}\n'
    # vien sang khi chon bang ban phim
    'html .ws-btn:focus-visible,html .s-btn:focus-visible,html .s-btn-ghost:focus-visible,html .hud-icon-btn:focus-visible,html .bp-btn:focus-visible,html .ws-ico:focus-visible'
    '{outline:none;box-shadow:0 0 0 3px rgba(59,130,246,.42)}\n'
)
# ---- LAM DEP TONG THE GIAO DIEN (thanh tren, tab, the cong su, o nhap, popover, thanh cuon) ----
POLISH_CSS = (
    'html .hud-top{background:rgba(13,21,38,.88);backdrop-filter:blur(12px);border-bottom:1px solid rgba(148,163,184,.16);'
    'box-shadow:0 1px 0 rgba(255,255,255,.03)}\n'
    + LT + '.hud-top{background:rgba(255,255,255,.92);border-bottom:1px solid #e2e8f0;box-shadow:0 1px 3px rgba(15,23,42,.04)}\n'
    'html .ws-left,html .chatpage-side{background:linear-gradient(180deg,#0d1526 0%,#0b1220 100%);border-right:1px solid rgba(148,163,184,.14)}\n'
    'html .ws-right{background:#0d1526;border-left:1px solid rgba(148,163,184,.14)}\n'
    + LT + '.ws-left,' + LT + '.chatpage-side{background:#ffffff;border-color:#e2e8f0}\n'
    + LT + '.ws-right{background:#ffffff;border-color:#e2e8f0}\n'
    'html .ws-left-foot{padding-top:10px;border-top:1px solid rgba(148,163,184,.14)}\n'
    + LT + '.ws-left-foot{border-top-color:#e2e8f0}\n'
    'html .ws-seg{background:rgba(15,23,42,.65);padding:3px;border-radius:11px;border:1px solid rgba(148,163,184,.22);gap:4px}\n'
    'html .ws-seg button{border:1px solid transparent;border-radius:8px;color:#94a3b8;font-weight:600;transition:all .15s}\n'
    'html .ws-seg button:hover{color:#f1f5f9;background:rgba(255,255,255,.06);border-color:transparent}\n'
    'html .ws-seg button.on{background:linear-gradient(135deg,#1d4ed8,#2563eb);color:#ffffff;border-color:#3b82f6;box-shadow:0 2px 8px -2px rgba(37,99,235,.55)}\n'
    + LT + '.ws-seg{background:#eef2f7;border-color:#dbe3ee}\n'
    + LT + '.ws-seg button{color:#475569}\n'
    + LT + '.ws-seg button:hover{color:#0f172a;background:rgba(255,255,255,.65);border-color:transparent}\n'
    + LT + '.ws-seg button.on{background:#ffffff;color:#1d4ed8;border-color:#bfdbfe;box-shadow:0 2px 6px -2px rgba(15,23,42,.12)}\n'
    'html .cside-tab{color:#94a3b8;border-radius:9px;font-weight:600}\n'
    'html .cside-tab.active{background:rgba(37,99,235,.22);border-color:rgba(96,165,250,.45);color:#93c5fd}\n'
    + LT + '.cside-tab{color:#475569}\n'
    + LT + '.cside-tab.active{background:#eff6ff;border-color:#93c5fd;color:#1d4ed8}\n'
    'html .ws-item{border-radius:12px;transition:all .16s ease;border:1px solid transparent}\n'
    'html .ws-item:hover{background:rgba(255,255,255,.05);border-color:rgba(148,163,184,.16)}\n'
    'html .ws-item.on{background:linear-gradient(90deg,rgba(37,99,235,.24) 0%,rgba(30,41,59,.72) 100%);'
    'border-color:rgba(96,165,250,.48);box-shadow:inset 3px 0 0 #3b82f6,0 4px 12px -6px rgba(37,99,235,.4);color:#f8fafc}\n'
    + LT + '.ws-item:hover{background:#f8fafc;border-color:#e2e8f0}\n'
    + LT + '.ws-item.on{background:linear-gradient(90deg,#eff6ff 0%,#ffffff 100%);'
    'border-color:#93c5fd;box-shadow:inset 3px 0 0 #2563eb,0 4px 12px -6px rgba(37,99,235,.22);color:#0f172a}\n'
    'html .mb-pop,html .eff-pop,html .cp-menu,html .ws-menu{border-radius:16px;background:#101b33;'
    'border:1px solid rgba(148,163,184,.22);box-shadow:0 18px 44px -14px rgba(0,0,0,.78)}\n'
    + LT + '.mb-pop,' + LT + '.eff-pop,' + LT + '.cp-menu,' + LT + '.ws-menu{background:#ffffff;border:1px solid #dbe3ee;'
    'box-shadow:0 16px 40px -12px rgba(15,23,42,.18)}\n'
    'html .ws-form input,html .ws-form textarea,html .ws-form select,html .ws-search,html .ws-group,html .js-input{'
    'border-radius:10px;border:1px solid rgba(148,163,184,.32);background:#151e2e;color:#f1f5f9;transition:border-color .15s,box-shadow .15s}\n'
    'html .ws-form input,html .ws-form textarea,html .ws-form select,html .js-input{padding:8px 11px}\n'
    + LT + '.ws-form input,' + LT + '.ws-form textarea,' + LT + '.ws-form select,' + LT + '.ws-search,' + LT + '.ws-group,' + LT + '.js-input{'
    'background:#ffffff;border-color:#cbd5e1;color:#0f172a}\n'
    'html .ws-form input:focus,html .ws-form textarea:focus,html .ws-form select:focus,html .ws-search:focus,html .ws-group:focus,html .js-input:focus{'
    'outline:none;border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.16)}\n'
    '::-webkit-scrollbar{width:7px;height:7px}\n'
    '::-webkit-scrollbar-track{background:transparent}\n'
    '::-webkit-scrollbar-thumb{background:rgba(148,163,184,.32);border-radius:999px}\n'
    '::-webkit-scrollbar-thumb:hover{background:rgba(100,116,139,.58)}\n'
)
# ---- KHUNG CHAT STUDIO (nen san khau, thanh tieu de cong su, bong tin nhan, bang, khoi code, dock nhap lieu) ----
CHAT_CSS = (
    # nen khung chat: tao chieu sau nhe de bong tin nhan va khung nhap noi bat ro rang
    'html .ws-main,html .chatpage-main{background:radial-gradient(920px 460px at 85% -8%,rgba(37,99,235,.13),transparent 60%),'
    'radial-gradient(640px 380px at 10% 100%,rgba(14,165,233,.06),transparent 55%),#090e1a}\n'
    + LT + '.ws-main,' + LT + '.chatpage-main{background:radial-gradient(920px 440px at 88% -10%,rgba(37,99,235,.065),transparent 60%),'
    'linear-gradient(180deg,#f5f8fc 0%,#eef3fa 100%)}\n'
    # thanh tieu de trang Cong su + thanh nhan Hoi thoai o trang chu
    'html .ws-bar{padding:0 2px 8px;gap:8px}\n'
    'html .ws-idrow{padding:9px 14px;margin:0 0 6px;border-radius:14px;background:rgba(17,28,51,.78);'
    'border:1px solid rgba(148,163,184,.16);backdrop-filter:blur(10px);box-shadow:0 4px 16px -10px rgba(0,0,0,.55)}\n'
    + LT + '.ws-idrow{background:rgba(255,255,255,.9);border-color:#e2e8f0;box-shadow:0 2px 10px -6px rgba(15,23,42,.1)}\n'
    'html .ws-id strong{font-size:15px;font-weight:700;letter-spacing:-.01em}\n'
    'html .ws-id .agent-avatar{box-shadow:0 0 0 2px rgba(59,130,246,.24);border-radius:50%}\n'
    'html .hud-right .panel-label{padding-bottom:10px;margin-bottom:8px;border-bottom:1px solid rgba(148,163,184,.16);letter-spacing:.08em;font-weight:700}\n'
    + LT + '.hud-right .panel-label{border-bottom-color:#e2e8f0}\n'
    # luong tin nhan va trang thai rong can giua tinh te (lam mo mep tren nhe khi cuon qua thanh tieu de)
    'html .ws-slot .transcript,html .chatpage-slot .transcript{padding:14px 12px 18px 4px;gap:14px;'
    '-webkit-mask-image:linear-gradient(to bottom,transparent 0,#000 14px,#000 100%);'
    'mask-image:linear-gradient(to bottom,transparent 0,#000 14px,#000 100%)}\n'
    'html .ws-slot .transcript:empty,html .chatpage-slot .transcript:empty{-webkit-mask-image:none;mask-image:none}\n'
    'html .transcript.cm-co-thanh{padding-right:34px}\n'
    'html .transcript:empty::after{display:flex;align-items:center;justify-content:center;margin:auto;padding:14px 22px;'
    'max-width:440px;border-radius:16px;font-style:normal;font-size:14.5px;font-weight:500;text-align:center;line-height:1.5;'
    'color:#94a3b8;background:rgba(17,28,51,.55);border:1px dashed rgba(148,163,184,.26)}\n'
    + LT + '.transcript:empty::after{color:#475569;background:rgba(255,255,255,.82);border-color:#cbd5e1;box-shadow:0 4px 16px -8px rgba(15,23,42,.1)}\n'
    # bong nguoi dung: xanh hoang gia sac net, chu trang tuong phan cao, giu ro link/code/quote ben trong
    'html .msg-user .bubble{border-radius:20px 20px 5px 20px;padding:11px 16px;max-width:min(78%,680px);line-height:1.58;font-size:15.5px;'
    'background:linear-gradient(135deg,#1d4ed8 0%,#2563eb 100%);border:1px solid rgba(147,197,253,.34);color:#ffffff;'
    'box-shadow:0 8px 22px -10px rgba(37,99,235,.58),inset 0 1px 0 rgba(255,255,255,.22)}\n'
    + LT + '.msg-user .bubble{background:linear-gradient(135deg,#1e40af 0%,#2563eb 100%);border-color:rgba(30,64,175,.35);color:#ffffff;'
    'box-shadow:0 8px 20px -10px rgba(37,99,235,.48),inset 0 1px 0 rgba(255,255,255,.22)}\n'
    'html .msg-user .bubble a{color:#e0f2fe;text-decoration:underline;text-underline-offset:2px}\n'
    'html .msg-user .bubble a:hover{color:#ffffff}\n'
    'html .msg-user .bubble code{background:rgba(255,255,255,.16);color:#ffffff;border:1px solid rgba(255,255,255,.2);padding:1px 6px;border-radius:5px}\n'
    'html .msg-user .bubble .uquote{border-left:2px solid rgba(255,255,255,.72);background:rgba(255,255,255,.12);color:rgba(255,255,255,.94);'
    'padding:4px 10px;border-radius:0 8px 8px 0}\n'
    'html .msg-user .bubble .uquote:hover{background:rgba(255,255,255,.2);color:#ffffff}\n'
    'html .msg-user .bubble .clamp-more{color:#dbeafe;font-weight:600}\n'
    'html .msg-user .bubble strong{color:#ffffff}\n'
    # bong tro ly: the noi dung cao cap, de doc, phan cap typography ro rang
    'html .msg-javis .bubble{border-radius:6px 20px 20px 20px;padding:18px 22px;line-height:1.72;font-size:15.5px;'
    'background:linear-gradient(180deg,rgba(21,32,54,.94) 0%,rgba(15,23,41,.96) 100%);border:1px solid rgba(148,163,184,.16);color:#e8eef8;'
    'box-shadow:0 10px 28px -16px rgba(0,0,0,.68),inset 0 1px 0 rgba(255,255,255,.05)}\n'
    + LT + '.msg-javis .bubble{background:#ffffff;border-color:#e2e8f0;color:#0f172a;'
    'box-shadow:0 4px 18px -8px rgba(15,23,42,.08),0 1px 3px rgba(15,23,42,.04)}\n'
    'html .msg-javis .bubble h1,html .msg-javis .bubble h2,html .msg-javis .bubble h3{font-weight:700;letter-spacing:-.015em}\n'
    'html .msg-javis .bubble strong{color:#93c5fd;font-weight:600}\n'
    + LT + '.msg-javis .bubble strong{color:#1d4ed8}\n'
    'html .msg-javis .bubble ul li::marker,html .msg-javis .bubble ol li::marker{color:#60a5fa}\n'
    + LT + '.msg-javis .bubble ul li::marker,' + LT + '.msg-javis .bubble ol li::marker{color:#2563eb}\n'
    'html .msg-javis .bubble code{background:rgba(59,130,246,.14);color:#bfdbfe;border:1px solid rgba(96,165,250,.22);'
    'padding:2px 6px;border-radius:6px;font-size:13px}\n'
    + LT + '.msg-javis .bubble code{background:#eff6ff;color:#1e40af;border-color:#dbeafe}\n'
    'html .msg-javis .bubble blockquote{background:rgba(37,99,235,.09);border-left:3px solid #3b82f6;border-radius:0 10px 10px 0;'
    'padding:10px 14px;color:#cbd5e1}\n'
    + LT + '.msg-javis .bubble blockquote{background:#f8fafc;border-left-color:#2563eb;color:#334155}\n'
    # bang markdown trong bong chat: bo goc mem, ke ngang tinh te, hover hang
    'html .msg-javis .bubble .md-tablewrap{border-radius:12px;border:1px solid rgba(148,163,184,.2);margin:12px 0;background:rgba(15,23,42,.38)}\n'
    + LT + '.msg-javis .bubble .md-tablewrap{border-color:#e2e8f0;background:#ffffff}\n'
    'html .msg-javis .bubble .md-table{border-collapse:collapse;font-size:14px}\n'
    'html .msg-javis .bubble .md-table th,html .msg-javis .bubble .md-table td{border:none;border-bottom:1px solid rgba(148,163,184,.14);padding:10px 14px}\n'
    + LT + '.msg-javis .bubble .md-table th,' + LT + '.msg-javis .bubble .md-table td{border-bottom-color:#eef2f7}\n'
    'html .msg-javis .bubble .md-table tr:last-child td{border-bottom:none}\n'
    'html .msg-javis .bubble .md-table th{background:rgba(30,41,59,.78);color:#e2e8f0;font-weight:600;font-size:12.5px;letter-spacing:.02em}\n'
    + LT + '.msg-javis .bubble .md-table th{background:#f8fafc;color:#334155}\n'
    'html .msg-javis .bubble .md-table tbody tr:hover td{background:rgba(59,130,246,.07)}\n'
    + LT + '.msg-javis .bubble .md-table tbody tr:hover td{background:#f8fbff}\n'
    # khoi code trong chat: nen toi studio sac net o ca 2 che do sang/toi
    'html .msg-javis .bubble .code-wrap{border-radius:12px;overflow:hidden;border:1px solid rgba(148,163,184,.22);margin:12px 0;'
    'box-shadow:0 8px 20px -14px rgba(15,23,42,.55);--code-ink:#e2e8f0;--tok-k:#93c5fd;--tok-s:#86efac;--tok-n:#fcd34d;--tok-c:#64748b}\n'
    + LT + '.msg-javis .bubble .code-wrap{border-color:#1e293b}\n'
    'html .msg-javis .bubble .code-head{background:#162033;border:none;border-bottom:1px solid rgba(148,163,184,.16);padding:7px 12px;border-radius:0}\n'
    'html .msg-javis .bubble .code-lang{color:#94a3b8;font-weight:600;font-size:11px;letter-spacing:.08em}\n'
    'html .msg-javis .bubble .code-wrap .code-block{background:#0d1424;color:#e2e8f0;border:none;border-radius:0;padding:12px 15px;font-size:13.5px;line-height:1.6}\n'
    'html .msg-javis .bubble .code-wrap .code-block code{background:transparent;border:none;color:inherit;padding:0}\n'
    'html .msg-javis .bubble .code-wrap .code-copy{opacity:.85;background:rgba(255,255,255,.08);border:1px solid rgba(148,163,184,.24);'
    'color:#e2e8f0;border-radius:7px;padding:3px 9px;font-size:11.5px;font-weight:500;transition:all .15s}\n'
    'html .msg-javis .bubble .code-wrap .code-copy:hover{opacity:1;background:rgba(59,130,246,.28);border-color:#60a5fa;color:#ffffff}\n'
    # trang thai dang xu ly + hang nut thao tac + nut cuon xuong tin moi
    'html .msg-activity .act-bubble{border-radius:999px;padding:7px 15px;gap:10px;font-size:13px;font-weight:500;'
    'background:rgba(37,99,235,.14);border:1px solid rgba(96,165,250,.32);color:#bfdbfe;box-shadow:0 4px 16px -8px rgba(37,99,235,.5)}\n'
    + LT + '.msg-activity .act-bubble{background:#ffffff;border-color:#bfdbfe;color:#1e40af;box-shadow:0 4px 14px -6px rgba(37,99,235,.2)}\n'
    'html .act-dots i{width:6px;height:6px;background:#60a5fa}\n'
    + LT + '.act-dots i{background:#2563eb}\n'
    'html .msg-acts{margin-top:4px;gap:3px}\n'
    'html .msg-act{border-radius:7px;padding:2px 6px;transition:background .15s,color .15s,border-color .15s}\n'
    'html .msg-act:hover{background:rgba(59,130,246,.16);color:#93c5fd;border-color:rgba(96,165,250,.3)}\n'
    + LT + '.msg-act:hover{background:#eff6ff;color:#1d4ed8;border-color:#bfdbfe}\n'
    'html #newMsgBtn,html .jv-new-msg{background:rgba(17,28,51,.92);border-color:rgba(96,165,250,.45);color:#93c5fd;'
    'backdrop-filter:blur(8px);box-shadow:0 8px 20px -8px rgba(0,0,0,.6)}\n'
    + LT + '#newMsgBtn,' + LT + '.jv-new-msg{background:rgba(255,255,255,.94);border-color:#93c5fd;color:#1d4ed8;box-shadow:0 6px 18px -6px rgba(37,99,235,.22)}\n'
    # khung nhap lieu studio (composer dock) + cac chip chon model & muc suy nghi ben duoi
    'html .hud-voice{border-radius:22px;padding:7px 10px;--cp-under-h:38px;'
    'background:linear-gradient(180deg,#142038 0%,#101a2e 100%);border:1px solid rgba(148,163,184,.24);'
    'box-shadow:0 14px 32px -14px rgba(0,0,0,.72),inset 0 1px 0 rgba(255,255,255,.06);'
    'transition:border-color .18s ease,box-shadow .18s ease,background .18s ease}\n'
    + LT + '.hud-voice{background:#ffffff;border-color:#cbd5e1;'
    'box-shadow:0 10px 28px -12px rgba(15,23,42,.14),0 2px 6px -2px rgba(15,23,42,.05)}\n'
    'html .hud-voice:focus-within{border-color:#60a5fa;box-shadow:0 0 0 3px rgba(59,130,246,.22),0 14px 34px -12px rgba(37,99,235,.35)}\n'
    + LT + '.hud-voice:focus-within{border-color:#3b82f6;box-shadow:0 0 0 3px rgba(59,130,246,.16),0 12px 28px -10px rgba(37,99,235,.22)}\n'
    'html .hud-voice .voice-input{font-size:15.5px;padding:8px 6px}\n'
    'html .hud-voice .cp-plus{width:34px;height:34px;background:rgba(255,255,255,.06);border-color:rgba(148,163,184,.22);color:#cbd5e1}\n'
    'html .hud-voice .cp-plus:hover,html .hud-voice .cp-plus[aria-expanded="true"]{background:rgba(59,130,246,.22);border-color:#60a5fa;color:#ffffff}\n'
    + LT + '.hud-voice .cp-plus{background:#f1f5f9;border-color:#e2e8f0;color:#334155}\n'
    + LT + '.hud-voice .cp-plus:hover,' + LT + '.hud-voice .cp-plus[aria-expanded="true"]{background:#dbeafe;border-color:#93c5fd;color:#1d4ed8}\n'
    'html .hud-voice .mic-big.dict-btn:hover{background:rgba(59,130,246,.14);border-color:rgba(96,165,250,.4);color:#93c5fd}\n'
    + LT + '.hud-voice .mic-big.dict-btn:hover{background:#eff6ff;border-color:#bfdbfe;color:#1d4ed8}\n'
    'html #voiceBtn:not(.in-call):not(.handsfree),html .send-btn{width:36px;height:36px;'
    'box-shadow:0 6px 16px -5px rgba(37,99,235,.58),inset 0 1px 0 rgba(255,255,255,.26)}\n'
    'html #voiceBtn:not(.in-call):not(.handsfree):hover,html .send-btn:hover{opacity:1;transform:scale(1.04);filter:brightness(1.08);'
    'box-shadow:0 8px 20px -5px rgba(37,99,235,.7)}\n'
    'html .hud-voice > .cp-ctx{background:#0f192d;border-color:rgba(148,163,184,.22)}\n'
    + LT + '.hud-voice > .cp-ctx{background:#f8fafc;border-color:#cbd5e1}\n'
    'html .cp-under{top:calc(100% + 5px)}\n'
    'html .cp-under .cp-chips{gap:6px}\n'
    'html .cp-under .mb-chip,html .cp-under .cp-eff{height:30px;padding:0 11px;font-size:12.5px;font-weight:600;border-radius:999px;'
    'background:rgba(17,28,51,.78);border:1px solid rgba(148,163,184,.2);color:#cbd5e1;transition:all .15s}\n'
    'html .cp-under .mb-chip:hover,html .cp-under .cp-eff:hover,html .cp-under .cp-eff[aria-expanded="true"]{'
    'background:rgba(37,99,235,.22);border-color:rgba(96,165,250,.45);color:#ffffff}\n'
    + LT + '.cp-under .mb-chip,' + LT + '.cp-under .cp-eff{background:rgba(255,255,255,.9);border-color:#dbe3ee;color:#334155;'
    'box-shadow:0 1px 3px rgba(15,23,42,.05)}\n'
    + LT + '.cp-under .mb-chip:hover,' + LT + '.cp-under .cp-eff:hover,' + LT + '.cp-under .cp-eff[aria-expanded="true"]{'
    'background:#eff6ff;border-color:#93c5fd;color:#1d4ed8}\n'
    'html .cp-under .cp-limit{width:30px;height:30px;background:rgba(17,28,51,.78);border-color:rgba(148,163,184,.2)}\n'
    + LT + '.cp-under .cp-limit{background:rgba(255,255,255,.9);border-color:#dbe3ee}\n'
    # responsive dien thoai: gon gang, khong tran ngang, giu du 3 chip ben duoi khung nhap
    '@media (max-width:860px){'
    'html .ws-main{padding:8px 10px 10px}'
    'html .ws-idrow{padding:7px 11px;border-radius:12px;margin-bottom:4px}'
    'html .ws-slot .transcript,html .chatpage-slot .transcript{padding:8px 4px 12px 2px;gap:11px}'
    'html .msg-user .bubble{max-width:88%;padding:10px 14px;font-size:15px}'
    'html .msg-javis .bubble{padding:14px 15px;font-size:15px;border-radius:6px 16px 16px 16px}'
    'html .hud-voice{margin:4px 4px calc(4px + var(--cp-under-h));padding:6px 8px;border-radius:20px}'
    'html #cpChips > .mb-chip,html #cpChips > .cp-eff{height:30px;padding:0 9px;font-size:12.5px}'
    'html #cpChips > .cp-limit{width:30px;height:30px}'
    '}\n'
)
NEUTRALS = {  # nen am mau nga -> nen xam bac sach sang hien dai
    '--bg: #fbf9f7;': '--bg: #f1f5f9;',
    '--bg: #0e0e16;': '--bg: #0b0f17;', '--bg2: #181822;': '--bg2: #141a24;', '--bg3: #22222e;': '--bg3: #1e2633;',
    '--border: #36364c;': '--border: #334155;',
    '--scene-glow: #503752;': '--scene-glow: #1e3a5f;',
}
ROOT = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else ".").resolve()
DASH = ROOT / "dashboard"

if not (DASH / "index.html").exists() or not (ROOT / "server" / "main.py").exists():
    sys.exit(f"Khong thay ban cai Javis OS o: {ROOT}\nHay chay script trong thu muc cai (co dashboard/ va server/).")

# ---------------------------------------------------------------- 1. MAU
def _lin(c): return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
def _srgb(c): return 12.92 * c if c <= 0.0031308 else 1.055 * c ** (1 / 2.4) - 0.055

def _to_oklch(r, g, b):
    r, g, b = (_lin(x / 255) for x in (r, g, b))
    l = 0.4122214708*r + 0.5363325363*g + 0.0514459929*b
    m = 0.2119034982*r + 0.6806995451*g + 0.1073969566*b
    s = 0.0883024619*r + 0.2817188376*g + 0.6299787005*b
    l, m, s = (math.copysign(abs(x) ** (1/3), x) for x in (l, m, s))
    L = 0.2104542553*l + 0.7936177850*m - 0.0040720468*s
    a = 1.9779984951*l - 2.4285922050*m + 0.4505937099*s
    bb = 0.0259040371*l + 0.7827717662*m - 0.8086757660*s
    return L, math.hypot(a, bb)

def _from_oklch(L, C, H):
    a, b = C * math.cos(math.radians(H)), C * math.sin(math.radians(H))
    l, m, s = ((L + 0.3963377774*a + 0.2158037573*b) ** 3, (L - 0.1055613458*a - 0.0638541728*b) ** 3,
               (L - 0.0894841775*a - 1.2914855480*b) ** 3)
    return (4.0767416621*l - 3.3077115913*m + 0.2309699292*s, -1.2684380046*l + 2.6097574011*m - 0.3413193965*s,
            -0.0041960863*l - 0.7034186147*m + 1.7076147010*s)

def remap(r, g, b):
    h, l, s = colorsys.rgb_to_hls(r / 255, g / 255, b / 255)
    hd = h * 360
    if l > 0.8 and 15 <= hd <= 55 and s < 0.6:          # nen kem/nga am -> trang bac lanh
        L, C = _to_oklch(r, g, b)
        if C < 0.03:
            return tuple(max(0, min(255, round(_srgb(max(0, min(1, x))) * 255))) for x in _from_oklch(L, min(C, 0.012), 250))
    if s < 0.25 or l < 0.08 or l > 0.97: return None
    if 8 <= hd <= 42: target, cmax = ACCENT_H, ACCENT_CMAX      # cam -> xanh duong
    elif 245 <= hd <= 300: target, cmax = SILVER_H, SILVER_CMAX  # tim -> bac
    else: return None                          # vang/do/xanh la/xam: giu nguyen
    L, C = _to_oklch(r, g, b)
    C = min(C, cmax)
    while C > 0 and not all(-1e-4 <= x <= 1.0001 for x in _from_oklch(L, C, target)): C -= 0.002
    return tuple(max(0, min(255, round(_srgb(max(0, min(1, x))) * 255))) for x in _from_oklch(L, max(C, 0), target))

HEX = re.compile(r'#([0-9a-fA-F]{6}|[0-9a-fA-F]{3})\b')
RGB = re.compile(r'rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})(\s*,\s*[\d.]+\s*)?\)')

def _hex(m):
    h = m.group(1)
    if len(h) == 3: h = ''.join(c * 2 for c in h)
    n = remap(int(h[0:2], 16), int(h[2:4], 16), int(h[4:6], 16))
    if not n: return m.group(0)
    o = '#%02x%02x%02x' % n
    return o.upper() if m.group(1).isupper() else o

def _rgb(m):
    n = remap(int(m.group(1)), int(m.group(2)), int(m.group(3)))
    if not n: return m.group(0)
    return f"{'rgba' if m.group(4) else 'rgb'}({n[0]}, {n[1]}, {n[2]}{m.group(4) or ''})"

def recolor(t): return RGB.sub(_rgb, HEX.sub(_hex, t))

# ---------------------------------------------------------------- 2. TEN
CREDIT_OLD = re.compile(r'>by Javis Foundation<')
WORD = re.compile(r'(?<![\w$\-/.@])(?<!MCP )Javis(?![\w$\-/(\[]|\.\w| Core| Gate| GitHub| Foundation| Store)')   # "Javis" dung mot minh, khong phai code/duong dan/header

def rename(t, js=False):
    t = CREDIT_OLD.sub('>based on Javis OS · MIT<', t)
    t = t.replace('JAVIS <i>OS</i>', 'NAMANH<i>.OS</i>')
    t = re.sub(r'JAVIS OS(?![\w_])', BRAND, t)
    t = re.sub(r'(?<![\w\-/])Javis OS(?![\w\-])', BRAND, t)
    # giu nguyen dong ghi cong tac gia vua them
    t = t.replace(f'based on {BRAND} · MIT', 'based on Javis OS · MIT')
    if js:
        # trong JS chi doi trong chuoi chu, tranh dong vao ten bien/thuoc tinh
        t = re.sub(r'(["\'`])((?:\\.|(?!\1).)*?)\1',
                   lambda m: m.group(1) + WORD.sub(SHORT, m.group(2)) + m.group(1)
                   if not re.search(r'^[\w./-]*$', m.group(2)) and not re.search(r'\[[^\]]*Javis', m.group(2))
                   else m.group(0), t)   # bo qua chuoi "[... Javis:" - day la dau hieu server doc
    else:
        t = WORD.sub(SHORT, t)
    t = t.replace('based on NAMANH OS', 'based on Javis OS')
    return t

def rename_json_values(t):
    # file i18n: chi doi phan GIA TRI ("khoa": "gia tri"), khong doi khoa
    return re.sub(r'(:\s*")((?:\\.|[^"\\])*)(")', lambda m: m.group(1) + rename(m.group(2)).replace('Javis Store', 'Store') + m.group(3), t)

changed = []
GRAD_SELECTORS = set()
NO_RECOLOR = {'pet.js', 'pet-menu.js', 'star-nudge.js'}   # bang mau linh vat: 'Cam' phai van la cam
def write_if(p, new, old):
    if new != old:
        p.write_text(new, encoding='utf-8', errors='surrogateescape'); changed.append(str(p.relative_to(ROOT)))

for p in DASH.rglob('*'):
    if not p.is_file() or '.min.' in p.name or p.stat().st_size > 900_000: continue
    if p.suffix not in ('.css', '.js', '.html', '.svg', '.json'): continue
    old = p.read_text(encoding='utf-8', errors='surrogateescape')
    new = old
    if p.suffix in ('.css', '.js', '.html', '.svg') and p.name not in NO_RECOLOR: new = recolor(new)
    if p.name == 'pet.js':   # linh vat mac dinh: ngoi sao mau xanh duong (bang mau 'blue' co san), cac bang mau khac giu dung ten
        new = new.replace('palette: "cam", side:', 'palette: "blue", side:').replace('color: "#fd6100", eyeColor:', 'color: "#548ec5", eyeColor:')
        # mac dinh tat linh vat de logo NA hien o goc tren trai (nguoi dung bat lai duoc trong Cai dat)
        new = new.replace('var MAC_DINH = { enabled: true, shape: "star"', 'var MAC_DINH = { enabled: false, shape: "star"')
    if p.suffix == '.html': new = rename(new)
    elif p.suffix == '.js': new = rename(new, js=True)
    elif p.suffix == '.json' and (p.parent.name == 'i18n' or p.name == 'manifest.json'): new = rename_json_values(new)
    if p.suffix == '.css':
        # gom cac nut chinh (nen --accent-solid) de phu gradient xanh duong o cuoi style.css
        _nocomment = re.sub(r'/\*[\s\S]*?\*/', '', new)
        for m in re.finditer(r'(^|})\s*([^{}@]+?)\s*\{[^{}]*background:\s*var\(--accent-solid\)', _nocomment):
            for sel in m.group(2).split(','):
                sel = sel.strip()
                if sel and not sel.startswith(('from', 'to', '/*')) and '%' not in sel: GRAD_SELECTORS.add(sel)
    if p.name == 'style.css':
        for a_, b_ in NEUTRALS.items(): new = new.replace(a_, b_)
    write_if(p, new, old)

# Khoi giao dien NAMANH.OS o cuoi style.css (viet lai moi lan cho dung danh sach nut)
_css = DASH / 'style.css'
_old_css = _css.read_text(encoding='utf-8', errors='surrogateescape')
_base = _old_css.split('\n/* NAMANH.OS theme */')[0]
_sel = ', '.join('html ' + x for x in sorted(GRAD_SELECTORS))
# chi cac NUT moi co bong + sang khi re chuot (bo qua huy hieu dem, tay nam, ::after...)
_btn = ', '.join('html ' + x for x in sorted(GRAD_SELECTORS)
                 if not re.search(r'count|badge|grip|::|steps|bw-rd|bw-sw|aria-expanded', x))
# nut tron/icon nho (gui, mic, goi) giu hinh dang goc, chi doi mau + bong
_hov = [x for x in _btn.split(', ') if x and ':' not in x.split(' ')[-1]] if _btn else []
# khong bo goc vuong cho nut tron (gui, mic, goi, nut noi)
_rad = [x for x in _btn.split(', ') if x and not re.search(r'send|voice|mic|call|fab|round|circle|dot|go\b|pet', x, re.I)] if _btn else []
_theme = ('\n/* NAMANH.OS theme */\n:root{--nm-grad-btn:' + GRAD_BTN + '}\n'
          'html:root{--rail-bg:linear-gradient(180deg,#161d29 0%,#0c1119 100%)}\n'
          'html:root[data-theme="light"]{--rail-bg:linear-gradient(180deg,#ffffff 0%,#eef2f7 55%,#e2e8f0 100%)}\n'
          + (_sel + '{background-image:var(--nm-grad-btn)}\n' if _sel else '') +
          '.brand-text,.rail-brand-text{background:' + GRAD_TEXT_DARK + ';-webkit-background-clip:text;background-clip:text;color:transparent}\n'
          ':root[data-theme="light"] .brand-text,:root[data-theme="light"] .rail-brand-text{background:' + GRAD_TEXT_LIGHT + ';-webkit-background-clip:text;background-clip:text;color:transparent}\n'
          '.rail-brand-text i{-webkit-text-fill-color:transparent}\n'
          + SIDEBAR_CSS +
          BUTTONS_CSS +
          POLISH_CSS
          # nut chinh: gradient xanh, bo goc, chu trang ro net, bong xanh, nhac len khi re chuot, an xuong khi bam
          + (', '.join(_rad) + '{border-radius:10px}\n' if _rad else '')
          + (_btn + '{color:#ffffff;font-weight:600;letter-spacing:.1px;box-shadow:0 6px 16px -6px rgba(37,99,235,.6),inset 0 1px 0 rgba(255,255,255,.25);'
             'transition:transform .15s,box-shadow .15s,filter .15s}\n' if _btn else '') +
          (', '.join(x + ':hover' for x in _hov) + '{filter:brightness(1.08);transform:translateY(-1px);box-shadow:0 10px 22px -8px rgba(37,99,235,.7),inset 0 1px 0 rgba(255,255,255,.3)}\n' if _hov else '') +
          (', '.join(x + ':active' for x in _hov) + '{transform:translateY(0);filter:brightness(.97);box-shadow:0 3px 8px -4px rgba(37,99,235,.6)}\n' if _hov else '') +
          CHAT_CSS)
write_if(_css, _base + _theme, _old_css)

# Server: doi chu "Javis" trong CHUOI CHU cua Python (tin nhan, thong bao, loi gioi thieu cua tro ly).
# Khong dong vao: comment, ten bien, duong dan "Javis/...", chuoi regex (r"..."), chuoi dau hieu "[... Javis ...]".
import io, tokenize

def rename_py(src):
    try:
        toks = list(tokenize.generate_tokens(io.StringIO(src).readline))
    except (tokenize.TokenError, SyntaxError, IndentationError):
        return src
    lines = src.splitlines(keepends=True)
    offs = [0]
    for ln in lines: offs.append(offs[-1] + len(ln))
    edits = []
    fs_middle = getattr(tokenize, 'FSTRING_MIDDLE', -1)
    in_raw_f = []
    for tk in toks:
        if tk.type == getattr(tokenize, 'FSTRING_START', -2):
            in_raw_f.append('r' in tk.string.lower()); continue
        if tk.type == getattr(tokenize, 'FSTRING_END', -3):
            if in_raw_f: in_raw_f.pop()
            continue
        if tk.type == tokenize.STRING:
            pref = re.match(r'^[A-Za-z]*', tk.string).group(0).lower()
            if 'r' in pref or 'b' in pref: continue
        elif tk.type == fs_middle:
            if in_raw_f and in_raw_f[-1]: continue
        else:
            continue
        body = tk.string
        if 'Javis' not in body or ' ' not in body or re.search(r'\[[^\]]*Javis', body): continue
        nb = re.sub(r'(?<![\w\-/])Javis OS(?![\w\-])', BRAND, body)
        nb = WORD.sub(SHORT, nb)
        if nb != body:
            a = offs[tk.start[0] - 1] + tk.start[1]; b = offs[tk.end[0] - 1] + tk.end[1]
            edits.append((a, b, nb))
    for a, b, nb in sorted(edits, reverse=True):
        src = src[:a] + nb + src[b:]
    return src

# Phan "tu hoc" (improvement) kiem tra DAU VAN TAY ma nguon cua nhieu file: sua 1 chu la tinh nang tu khoa.
# Doc danh sach file do tu chinh ho so cua tac gia va KHONG dong vao.
import json as _json
PINNED = set()
for ev in (ROOT / 'docs').rglob('*.json'):
    try:
        d = _json.loads(ev.read_text(encoding='utf-8'))
        if isinstance(d, dict):
            for k in ('source_hashes', 'sources', 'footprint'):
                v = d.get(k)
                if isinstance(v, dict): PINNED.update(pathlib.Path(x).name for x in v)
    except Exception: pass
PINNED.add('claude_sdk_engine.py')

_SKIP_SRV = {'repos', 'cache', 'browser-panel', 'worktrees', '.venv', '__pycache__'}
for p in (ROOT / 'server').rglob('*.py'):
    if any(part in _SKIP_SRV for part in p.relative_to(ROOT / 'server').parts): continue
    if p.name in PINNED or p.name.startswith('improvement_'): continue
    old = p.read_text(encoding='utf-8', errors='surrogateescape')
    if 'Javis' not in old: continue
    new = rename_py(old)
    if new != old:
        try: compile(new, str(p), 'exec')
        except SyntaxError: continue          # an toan: loi thi giu nguyen file goc
        write_if(p, new, old)

# Tieng Viet la ngon ngu mac dinh (nguoi dung doi duoc o goc duoi ben trai)
_cfgp = ROOT / 'server' / 'config.py'
_c_old = _cfgp.read_text(encoding='utf-8', errors='surrogateescape')
write_if(_cfgp, _c_old.replace('"ui_lang": "",', '"ui_lang": "vi",', 1), _c_old)

# Cai dat da luu: neu ten workspace van la mac dinh cu thi doi
for sp in list(ROOT.glob('server/settings.json')) + list(ROOT.glob('**/state/settings.json')):
    try:
        old = sp.read_text(encoding='utf-8')
        write_if(sp, old.replace('"workspace_name": "Javis OS"', f'"workspace_name": "{BRAND}"'), old)
    except Exception: pass

# ---------------------------------------------------------------- 2b. MUC HO TRO KHACH HANG (menu trai)
# Muc "Ho tro khach hang" la DONG RIENG ngay duoi nhom Ket noi (khong thuoc nhom nao, khong co tieu de), mo Zalo cua chu o tab moi.
# Chu da chot (#222, #224): KHONG dua muc nay vao trong nhom Ket noi.
# Menu thuoc ma Javis goc (dashboard/console.js) nen phai va o day de build.py keo ban goc ve khong ghi de.
HO_TRO_MARK = 'NAMANH.OS: muc ho tro khach hang'
HO_TRO_ZALO = 'https://zalo.me/0762387470'
_con = DASH / 'console.js'
_con_raw = _con.read_bytes().decode('utf-8')
_con_crlf = '\r\n' in _con_raw            # giu nguyen kieu xuong dong cua file goc (LF tren ban build, CRLF neu may Windows)
_con_old = _con_raw.replace('\r\n', '\n')
if HO_TRO_MARK not in _con_old:
    _a1 = '  const RAIL_BY_ID = Object.fromEntries(RAIL_ITEMS.map(i => [i.id, i]));\n'
    _a2 = '    if (top.length) groups.unshift({ label: "solo:" + RAIL_TOP.join(","), icon: "", foot: false, solo: true, items: top });\n'
    if _con_old.count(_a1) != 1 or _con_old.count(_a2) != 1:
        print('LOI: dashboard/console.js khong con dung cho doan menu nay (ma Javis goc da doi?) - kiem tra lai namanh_rebrand.py', file=sys.stderr)
        sys.exit(2)
    _ins1 = (
        '  // ' + HO_TRO_MARK + ': dong rieng, khong thuoc nhom nao (buoc 2b). Khong phai trang: co `launch`\n'
        '  // nen nav.go() chi mo tab moi roi dung, khong doi trang.\n'
        '  RAIL_BY_ID.nm_ho_tro = {\n'
        '    id: "nm_ho_tro", icon: ic("headset"),\n'
        '    get label() { const k = "rail.nm_ho_tro"; const s = t(k); return s && s !== k ? s : "Hỗ trợ khách hàng"; },\n'
        '    launch() { window.open("' + HO_TRO_ZALO + '", "_blank", "noopener,noreferrer"); },\n'
        '  };\n'
    )
    # Chen khoi solo ngay SAU nhom Ket noi trong danh sách nhom đã dựng (solo không có tiêu đề, không gập).
    _ins2 = (
        '    // ' + HO_TRO_MARK + ': dat dong rieng ngay SAU nhom Ket noi (buoc 2b).\n'
        '    const _nmHoTro = railItem("nm_ho_tro");\n'
        '    if (_nmHoTro) {\n'
        '      const _knLbl = (RAIL_GROUPS.find(x => x.id === "ket_noi") || {}).label;\n'
        '      let _at = groups.findIndex(g => g.label === _knLbl) + 1;\n'
        '      if (_at <= 0) { _at = groups.findIndex(g => g.foot); if (_at < 0) _at = groups.length; }\n'
        '      groups.splice(_at, 0, { label: "solo:nm_ho_tro", icon: "", foot: false, solo: true, items: [_nmHoTro] });\n'
        '    }\n'
    )
    _new_con = _con_old.replace(_a1, _a1 + _ins1, 1).replace(_a2, _a2 + _ins2, 1)
    _con.write_bytes((_new_con.replace('\n', '\r\n') if _con_crlf else _new_con).encode('utf-8'))
    changed.append('dashboard/console.js')

# ---------------------------------------------------------------- 2c. KE TOAN NAMANH + TRO LY KE TOAN AI (menu trai)
# Hai muc nam NGAY DUOI "Nhiem vu" (khong nam trong Nhiem vu): "Ke toan NAMANH" mo cong cu ke toan (khung phu, namanh_ketoan_ui.js),
# "Ke Toan AI" mo cuoc tro chuyen voi tro ly ke toan. Giong muc ho tro: co `launch` nen khong doi trang.
KT_MARK = 'NAMANH.OS: ke toan'
_con_old = _con.read_bytes().decode('utf-8').replace('\r\n', '\n')
_con_crlf = '\r\n' in _con.read_bytes().decode('utf-8')
if KT_MARK not in _con_old:
    _b1 = '  const RAIL_BY_ID = Object.fromEntries(RAIL_ITEMS.map(i => [i.id, i]));\n'
    _b2 = 'ids: ["tasks", "workspace", '   # chi khop dau nhom: tac gia them muc o cuoi (vd "share") van dung
    if _con_old.count(_b1) != 1 or _con_old.count(_b2) != 1:
        print('LOI: dashboard/console.js khong con dung cho doan menu ke toan (ma Javis goc da doi?) - kiem tra lai namanh_rebrand.py', file=sys.stderr)
        sys.exit(2)
    _kt_items = (
        '  // ' + KT_MARK + ': hai muc ngay duoi Nhiem vu. Khong phai trang: `launch` goi namanh-ketoan-ui.js.\n'
        '  RAIL_BY_ID.nm_ketoan = {\n'
        '    id: "nm_ketoan", icon: ic("file-spreadsheet"),\n'
        '    get label() { const k = "rail.nm_ketoan"; const s = t(k); return s && s !== k ? s : "Kế toán NAMANH"; },\n'
        '    launch() { if (window.NamanhKetoan) window.NamanhKetoan.open(); },\n'
        '  };\n'
        '  RAIL_BY_ID.nm_ketoan_bot = {\n'
        '    id: "nm_ketoan_bot", icon: ic("bot"),\n'
        '    get label() { const k = "rail.nm_ketoan_bot"; const s = t(k); return s && s !== k ? s : "Kế Toán AI"; },\n'
        '    launch() { if (window.NamanhKetoan) window.NamanhKetoan.openBot(); },\n'
        '  };\n'
    )
    _new_con = _con_old.replace(_b1, _b1 + _kt_items, 1).replace(
        _b2, 'ids: ["tasks", "nm_ketoan", "nm_ketoan_bot", "workspace", ', 1)
    _con.write_bytes((_new_con.replace('\n', '\r\n') if _con_crlf else _new_con).encode('utf-8'))
    if 'dashboard/console.js' not in changed: changed.append('dashboard/console.js')

# ---------------------------------------------------------------- 3. LOGO
def draw_logo(size, maskable=False):
    """Logo NA: chu NA mau bac gradient tren nen xanh duong gradient, vien bac mong, anh sang phia tren."""
    from PIL import Image, ImageDraw, ImageFont, ImageFilter
    S = size * 4
    img = Image.new('RGBA', (S, S), (0, 0, 0, 0))
    grad = Image.new('RGBA', (S, S))
    gd = ImageDraw.Draw(grad)
    a, b = (23, 37, 120), (59, 130, 246)           # xanh navy -> xanh duong
    for i in range(S * 2):
        t = i / (S * 2)
        gd.line([(i, 0), (0, i)], fill=tuple(round(a[k] + (b[k] - a[k]) * t) for k in range(3)) + (255,), width=2)
    # anh sang mem goc tren trai
    glow = Image.new('L', (S, S), 0)
    ImageDraw.Draw(glow).ellipse([-S * 0.2, -S * 0.5, S * 0.8, S * 0.3], fill=38)
    glow = glow.filter(ImageFilter.GaussianBlur(S * 0.08))
    grad = Image.composite(Image.new('RGBA', (S, S), (255, 255, 255, 255)), grad, glow)
    mask = Image.new('L', (S, S), 0)
    md = ImageDraw.Draw(mask)
    rad = int(S * 0.24)
    if maskable: md.rectangle([0, 0, S, S], fill=255)
    else: md.rounded_rectangle([0, 0, S - 1, S - 1], radius=rad, fill=255)
    img.paste(grad, (0, 0), mask)
    d = ImageDraw.Draw(img)
    if not maskable:                                # vien bac mong
        w_ = max(2, int(S * 0.012))
        d.rounded_rectangle([w_ // 2, w_ // 2, S - 1 - w_ // 2, S - 1 - w_ // 2], radius=rad, outline=(203, 213, 225, 200), width=w_)
    target_w = S * (0.52 if maskable else 0.66)
    font = None
    for f in ('DejaVuSans-Bold.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 'arialbd.ttf',
              'C:/Windows/Fonts/arialbd.ttf', 'C:/Windows/Fonts/segoeuib.ttf', '/System/Library/Fonts/Supplemental/Arial Bold.ttf'):
        try:
            font = ImageFont.truetype(f, 100); fpath = f; break
        except Exception: continue
    if font is None:
        raise RuntimeError('Khong tim thay font dam (DejaVuSans-Bold) de ve logo')
    bw = d.textbbox((0, 0), 'NA', font=font)[2]
    font = ImageFont.truetype(fpath, int(100 * target_w / bw))
    box = d.textbbox((0, 0), 'NA', font=font)
    w, h = box[2] - box[0], box[3] - box[1]
    x, y = (S - w) / 2 - box[0], (S - h) / 2 - box[1] + S * 0.01
    txt = Image.new('L', (S, S), 0)
    ImageDraw.Draw(txt).text((x, y), 'NA', font=font, fill=255)
    shadow = txt.filter(ImageFilter.GaussianBlur(S * 0.02))
    img.paste(Image.new('RGBA', (S, S), (8, 20, 60, 140)), (0, int(S * 0.012)), shadow)
    silver = Image.new('RGBA', (S, S))
    sd = ImageDraw.Draw(silver)
    for i in range(S):                                   # bac: trang -> bac -> trang nhe (anh kim loai)
        t = i / S
        k = t * 2 if t < 0.5 else 2 - t * 2
        c = (round(255 - 44 * k), round(255 - 38 * k), round(255 - 28 * k))
        sd.line([(0, i), (S, i)], fill=c + (255,))
    img.paste(silver, (0, 0), txt)
    return img.resize((size, size), Image.LANCZOS)

LOGO_SVG = '''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>
<linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#172578"/><stop offset="1" stop-color="#3b82f6"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".5" stop-color="#b9c1ce"/><stop offset="1" stop-color="#ffffff"/></linearGradient>
<radialGradient id="h" cx=".3" cy="0" r=".7"><stop offset="0" stop-color="#fff" stop-opacity=".28"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient></defs>
<rect width="512" height="512" rx="123" fill="url(#g)"/><rect width="512" height="512" rx="123" fill="url(#h)"/>
<rect x="5" y="5" width="502" height="502" rx="118" fill="none" stroke="#cbd5e1" stroke-opacity=".8" stroke-width="9"/>
<text x="256" y="330" text-anchor="middle" font-family="Be Vietnam Pro,Segoe UI,Arial,sans-serif" font-weight="800" font-size="230" letter-spacing="-6" fill="url(#s)">NA</text></svg>
'''

try:
    import PIL  # noqa
    for name, size, mk in (('logo.png', 512, False), ('tab-icon.png', 64, False), ('favicon.png', 64, False),
                           ('icon-192.png', 192, False), ('icon-512.png', 512, False),
                           ('icon-maskable-192.png', 192, True), ('icon-maskable-512.png', 512, True)):
        if (DASH / name).exists():
            buf = io.BytesIO(); draw_logo(size, mk).save(buf, 'PNG')
            if (DASH / name).read_bytes() != buf.getvalue():
                (DASH / name).write_bytes(buf.getvalue()); changed.append('dashboard/' + name)
except ImportError:
    print('(Chua co thu vien Pillow nen chua ve logo PNG. Cai: pip install pillow roi chay lai.)')
svg = DASH / 'logo.svg'
if svg.exists():
    old = svg.read_text(encoding='utf-8')
    write_if(svg, LOGO_SVG, old)

n = len(set(changed))
print(f'{BRAND}: da cap nhat {n} file.')
if n:
    print('Khoi dong lai de thay giao dien moi (stop-javis roi start-javis, hoac Restart trong Cai dat).')
sys.exit(10 if n else 0)   # 10 = co thay doi (script cap-nhat dung de biet co can khoi dong lai)
