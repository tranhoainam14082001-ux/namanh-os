// ============================================================================
// NAMANH.OS - Giao dien Dung thu 7 ngay & Kich hoat VietQR Mua dut 499.000d
// ============================================================================
(function () {
  "use strict";

  var POLL_MS = 4000;
  var RETRY_AUTH_MS = 3500;
  var state = null;
  var modalEl = null;
  var badgeEl = null;
  var pollTimer = null;
  var authRetryTimer = null;
  var styleInjected = false;
  var manualOpen = false;

  function esc(s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#39;");
  }

  function copyText(txt, btn) {
    var done = function () {
      if (!btn) return;
      var old = btn.textContent;
      btn.textContent = "Đã chép";
      btn.classList.add("copied");
      setTimeout(function () {
        btn.textContent = old;
        btn.classList.remove("copied");
      }, 1600);
    };
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).then(done).catch(function () {
        fallbackCopy(txt, done);
      });
    } else {
      fallbackCopy(txt, done);
    }
  }

  function fallbackCopy(txt, cb) {
    try {
      var ta = document.createElement("textarea");
      ta.value = txt;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      if (cb) cb();
    } catch (_e) {}
  }

  function injectCss() {
    if (styleInjected) return;
    styleInjected = true;
    var css = [
      "/* NAMANH.OS License UI */",
      ".nm-lic-badge{position:fixed;right:14px;bottom:14px;z-index:8900;display:inline-flex;align-items:center;gap:8px;padding:7px 13px;border-radius:999px;font-family:inherit;font-size:12.5px;font-weight:600;line-height:1.2;cursor:pointer;border:1px solid rgba(56,189,248,.38);background:rgba(15,23,42,.92);color:#f8fafc;box-shadow:0 8px 24px rgba(2,6,23,.36);backdrop-filter:blur(10px);transition:transform .16s ease,box-shadow .16s ease,border-color .16s ease}",
      ".nm-lic-badge:hover{transform:translateY(-1px);border-color:#38bdf8;box-shadow:0 10px 28px rgba(14,165,233,.28)}",
      ".nm-lic-badge.warn{border-color:rgba(245,158,11,.55);background:rgba(28,25,23,.94)}",
      ".nm-lic-dot{width:8px;height:8px;border-radius:50%;background:#38bdf8;box-shadow:0 0 0 3px rgba(56,189,248,.2);flex-shrink:0}",
      ".nm-lic-badge.warn .nm-lic-dot{background:#f59e0b;box-shadow:0 0 0 3px rgba(245,158,11,.24)}",
      ".nm-lic-cta{padding:3px 8px;border-radius:999px;background:linear-gradient(135deg,#0284c7,#2563eb);color:#fff;font-size:11.5px;font-weight:700}",
      "html[data-theme='light'] .nm-lic-badge{background:rgba(255,255,255,.96);color:#0f172a;border-color:#93c5fd;box-shadow:0 8px 24px rgba(15,23,42,.12)}",
      "html[data-theme='light'] .nm-lic-badge.warn{background:#fffbeb;color:#78350f;border-color:#fcd34d}",
      "",
      ".nm-lic-overlay{position:fixed;inset:0;z-index:99990;display:flex;align-items:center;justify-content:center;padding:18px;background:rgba(2,6,23,.78);backdrop-filter:blur(14px);overflow-y:auto}",
      "html[data-theme='light'] .nm-lic-overlay{background:rgba(15,23,42,.52)}",
      ".nm-lic-card{position:relative;width:100%;max-width:860px;margin:auto;border-radius:20px;background:linear-gradient(180deg,#0f172a 0%,#0b1120 100%);border:1px solid rgba(148,163,184,.22);color:#f1f5f9;box-shadow:0 28px 80px rgba(0,0,0,.62);overflow:hidden;font-family:inherit}",
      "html[data-theme='light'] .nm-lic-card{background:#ffffff;border-color:#cbd5e1;color:#0f172a;box-shadow:0 24px 70px rgba(15,23,42,.22)}",
      ".nm-lic-head{display:flex;align-items:flex-start;justify-content:space-between;gap:16px;padding:22px 26px 18px;border-bottom:1px solid rgba(148,163,184,.16);background:radial-gradient(circle at top left,rgba(14,165,233,.16),transparent 55%)}",
      "html[data-theme='light'] .nm-lic-head{border-bottom-color:#e2e8f0;background:radial-gradient(circle at top left,rgba(14,165,233,.10),transparent 55%)}",
      ".nm-lic-pill{display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:999px;font-size:11.5px;font-weight:700;letter-spacing:.02em;background:rgba(14,165,233,.16);color:#38bdf8;border:1px solid rgba(56,189,248,.3);margin-bottom:8px}",
      ".nm-lic-pill.expired{background:rgba(245,158,11,.16);color:#fbbf24;border-color:rgba(245,158,11,.35)}",
      "html[data-theme='light'] .nm-lic-pill{background:#e0f2fe;color:#0369a1;border-color:#7dd3fc}",
      "html[data-theme='light'] .nm-lic-pill.expired{background:#fef3c7;color:#b45309;border-color:#fcd34d}",
      ".nm-lic-title{margin:0;font-size:21px;font-weight:800;line-height:1.3;letter-spacing:-.01em}",
      ".nm-lic-sub{margin:6px 0 0;font-size:13.5px;line-height:1.5;color:#94a3b8}",
      "html[data-theme='light'] .nm-lic-sub{color:#475569}",
      ".nm-lic-close{width:34px;height:34px;border-radius:10px;border:1px solid rgba(148,163,184,.24);background:rgba(30,41,59,.6);color:#cbd5e1;font-size:18px;line-height:1;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;flex-shrink:0}",
      ".nm-lic-close:hover{background:rgba(51,65,85,.9);color:#fff}",
      "html[data-theme='light'] .nm-lic-close{background:#f1f5f9;border-color:#cbd5e1;color:#334155}",
      "html[data-theme='light'] .nm-lic-close:hover{background:#e2e8f0;color:#0f172a}",
      "",
      ".nm-lic-grid{display:grid;grid-template-columns:1.05fr .95fr;gap:0}",
      ".nm-lic-col-qr{padding:22px 26px;border-right:1px solid rgba(148,163,184,.16);display:flex;flex-direction:column;align-items:center}",
      "html[data-theme='light'] .nm-lic-col-qr{border-right-color:#e2e8f0}",
      ".nm-lic-col-info{padding:22px 26px;display:flex;flex-direction:column;justify-content:space-between;gap:18px}",
      ".nm-qr-frame{background:#ffffff;padding:12px;border-radius:16px;border:1px solid #e2e8f0;box-shadow:0 10px 26px rgba(0,0,0,.18);width:100%;max-width:252px;display:flex;flex-direction:column;align-items:center}",
      ".nm-qr-frame img{width:100%;height:auto;display:block;border-radius:8px;aspect-ratio:1/1;object-fit:contain;background:#f8fafc}",
      ".nm-qr-caption{margin-top:8px;font-size:11.5px;font-weight:600;color:#334155;text-align:center}",
      "",
      ".nm-bank-table{width:100%;margin-top:16px;border-radius:13px;border:1px solid rgba(148,163,184,.2);background:rgba(15,23,42,.55);padding:10px 13px;font-size:13px}",
      "html[data-theme='light'] .nm-bank-table{background:#f8fafc;border-color:#cbd5e1}",
      ".nm-bank-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:6px 0;border-bottom:1px dashed rgba(148,163,184,.16)}",
      "html[data-theme='light'] .nm-bank-row{border-bottom-color:#e2e8f0}",
      ".nm-bank-row:last-child{border-bottom:none}",
      ".nm-bank-lbl{color:#94a3b8;font-size:12.5px}",
      "html[data-theme='light'] .nm-bank-lbl{color:#64748b}",
      ".nm-bank-val{font-weight:700;display:inline-flex;align-items:center;gap:7px;text-align:right}",
      ".nm-bank-val.highlight{color:#38bdf8;font-size:14.5px}",
      "html[data-theme='light'] .nm-bank-val.highlight{color:#0284c7}",
      ".nm-bank-val.memo{font-family:ui-monospace,SFMono-Regular,Consolas,monospace;color:#fbbf24;font-size:13.5px}",
      "html[data-theme='light'] .nm-bank-val.memo{color:#b45309}",
      ".nm-copy-btn{padding:2px 8px;border-radius:6px;border:1px solid rgba(148,163,184,.3);background:rgba(30,41,59,.8);color:#e2e8f0;font-size:11px;font-weight:600;cursor:pointer}",
      ".nm-copy-btn:hover{border-color:#38bdf8;color:#fff}",
      ".nm-copy-btn.copied{background:#059669;border-color:#10b981;color:#fff}",
      "html[data-theme='light'] .nm-copy-btn{background:#ffffff;border-color:#cbd5e1;color:#1e293b}",
      "",
      ".nm-poll-bar{width:100%;margin-top:14px;padding:10px 12px;border-radius:11px;background:rgba(14,165,233,.10);border:1px solid rgba(56,189,248,.24);display:flex;align-items:center;justify-content:space-between;gap:10px;font-size:12.5px}",
      "html[data-theme='light'] .nm-poll-bar{background:#f0f9ff;border-color:#bae6fd;color:#0c4a6e}",
      ".nm-poll-left{display:flex;align-items:center;gap:8px;line-height:1.35}",
      ".nm-spinner{width:14px;height:14px;border:2px solid rgba(56,189,248,.3);border-top-color:#38bdf8;border-radius:50%;animation:nmSpin .9s linear infinite;flex-shrink:0}",
      "@keyframes nmSpin{to{transform:rotate(360deg)}}",
      ".nm-btn-check{padding:7px 12px;border-radius:8px;border:none;background:linear-gradient(135deg,#0284c7,#2563eb);color:#fff;font-size:12px;font-weight:700;cursor:pointer;white-space:nowrap}",
      ".nm-btn-check:hover{filter:brightness(1.07)}",
      ".nm-btn-check:disabled{opacity:.6;cursor:wait}",
      "",
      ".nm-price-box{padding:14px 16px;border-radius:14px;background:linear-gradient(135deg,rgba(2,132,199,.16),rgba(37,99,235,.12));border:1px solid rgba(56,189,248,.28)}",
      "html[data-theme='light'] .nm-price-box{background:linear-gradient(135deg,#f0f9ff,#eff6ff);border-color:#93c5fd}",
      ".nm-price-tag{font-size:26px;font-weight:800;color:#38bdf8;line-height:1.15}",
      "html[data-theme='light'] .nm-price-tag{color:#0369a1}",
      ".nm-price-tag small{font-size:13px;font-weight:600;color:#94a3b8;margin-left:6px}",
      "html[data-theme='light'] .nm-price-tag small{color:#475569}",
      ".nm-perks{list-style:none;padding:0;margin:12px 0 0;display:flex;flex-direction:column;gap:8px;font-size:13px;line-height:1.45}",
      ".nm-perks li{display:flex;align-items:flex-start;gap:8px}",
      ".nm-perk-ic{color:#10b981;font-weight:800;flex-shrink:0}",
      "",
      ".nm-key-box{padding:14px 15px;border-radius:13px;border:1px solid rgba(148,163,184,.2);background:rgba(15,23,42,.45)}",
      "html[data-theme='light'] .nm-key-box{background:#f8fafc;border-color:#cbd5e1}",
      ".nm-key-lbl{font-size:12.5px;font-weight:700;margin-bottom:8px;display:flex;align-items:center;justify-content:space-between}",
      ".nm-key-row{display:flex;gap:8px}",
      ".nm-key-inp{flex:1;min-width:0;padding:8px 11px;border-radius:9px;border:1px solid rgba(148,163,184,.3);background:rgba(2,6,23,.65);color:#f8fafc;font-size:12.5px;font-family:ui-monospace,SFMono-Regular,Consolas,monospace}",
      ".nm-key-inp:focus{outline:none;border-color:#38bdf8;box-shadow:0 0 0 3px rgba(56,189,248,.18)}",
      "html[data-theme='light'] .nm-key-inp{background:#ffffff;border-color:#cbd5e1;color:#0f172a}",
      ".nm-key-btn{padding:8px 14px;border-radius:9px;border:1px solid rgba(56,189,248,.4);background:rgba(14,165,233,.18);color:#38bdf8;font-size:12.5px;font-weight:700;cursor:pointer;white-space:nowrap}",
      ".nm-key-btn:hover{background:#0284c7;color:#fff}",
      "html[data-theme='light'] .nm-key-btn{background:#0284c7;border-color:#0284c7;color:#fff}",
      ".nm-msg{margin-top:8px;font-size:12px;line-height:1.4;font-weight:600}",
      ".nm-msg.err{color:#f87171}",
      "html[data-theme='light'] .nm-msg.err{color:#dc2626}",
      ".nm-msg.ok{color:#34d399}",
      "html[data-theme='light'] .nm-msg.ok{color:#059669}",
      "",
      ".nm-support{font-size:12.5px;color:#94a3b8;display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:8px;padding-top:10px;border-top:1px solid rgba(148,163,184,.16)}",
      "html[data-theme='light'] .nm-support{color:#475569;border-top-color:#e2e8f0}",
      ".nm-zalo-link{color:#38bdf8;font-weight:700;text-decoration:none}",
      ".nm-zalo-link:hover{text-decoration:underline}",
      "html[data-theme='light'] .nm-zalo-link{color:#0284c7}",
      "",
      "@media (max-width:740px){",
      "  .nm-lic-overlay{padding:10px;align-items:flex-start}",
      "  .nm-lic-head{padding:16px 18px 14px}",
      "  .nm-lic-title{font-size:18px}",
      "  .nm-lic-grid{grid-template-columns:1fr}",
      "  .nm-lic-col-qr{padding:18px;border-right:none;border-bottom:1px solid rgba(148,163,184,.16)}",
      "  .nm-lic-col-info{padding:18px}",
      "  .nm-qr-frame{max-width:220px}",
      "  .nm-poll-bar{flex-direction:column;align-items:stretch;text-align:center}",
      "  .nm-poll-left{justify-content:center}",
      "  .nm-lic-badge{right:10px;bottom:10px;font-size:11.5px;padding:6px 10px}",
      "}"
    ].join("\n");
    var st = document.createElement("style");
    st.id = "nm-license-style";
    st.textContent = css;
    document.head.appendChild(st);
  }

  function removeBadge() {
    if (badgeEl && badgeEl.parentNode) {
      badgeEl.parentNode.removeChild(badgeEl);
    }
    badgeEl = null;
  }

  function renderBadge(d) {
    if (!d || d.status !== "trial") {
      removeBadge();
      return;
    }
    injectCss();
    if (!badgeEl) {
      badgeEl = document.createElement("button");
      badgeEl.type = "button";
      badgeEl.id = "nmLicenseBadge";
      badgeEl.onclick = function () {
        manualOpen = true;
        openModal(state);
      };
      document.body.appendChild(badgeEl);
    }
    var days = Math.max(1, Number(d.days_left || 1));
    var warn = days <= 2;
    badgeEl.className = "nm-lic-badge" + (warn ? " warn" : "");
    badgeEl.innerHTML =
      '<span class="nm-lic-dot"></span>' +
      "<span>Dùng thử: còn " + esc(days) + " ngày</span>" +
      '<span class="nm-lic-cta">Mua đứt ' + esc(d.price_display || "499.000đ") + "</span>";
  }

  function stopPolling() {
    if (pollTimer) {
      clearInterval(pollTimer);
      pollTimer = null;
    }
  }

  function closeModal() {
    if (state && state.status === "expired") return; // Khoa cung khi da het han 7 ngay
    manualOpen = false;
    stopPolling();
    if (modalEl && modalEl.parentNode) {
      modalEl.parentNode.removeChild(modalEl);
    }
    modalEl = null;
  }

  function handleActivatedSuccess(newData) {
    state = newData;
    removeBadge();
    stopPolling();
    if (modalEl) {
      var msgBox = modalEl.querySelector("#nmLicStatusMsg");
      if (msgBox) {
        msgBox.className = "nm-msg ok";
        msgBox.textContent = "Đã kích hoạt bản quyền vĩnh viễn thành công! Đang mở khoá giao diện...";
      }
      setTimeout(function () {
        if (modalEl && modalEl.parentNode) {
          modalEl.parentNode.removeChild(modalEl);
        }
        modalEl = null;
        manualOpen = false;
        window.location.reload();
      }, 1200);
    }
  }

  function checkPaymentNow(btn) {
    if (btn) {
      btn.disabled = true;
      btn.textContent = "Đang kiểm tra...";
    }
    fetch("/namanh-license/check-payment", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: "{}"
    })
      .then(function (r) { return r.ok ? r.json() : null; })
      .then(function (d) {
        if (!d || !d.ok) return;
        if (d.status === "activated" || d.status === "grandfathered") {
          handleActivatedSuccess(d);
          return;
        }
        state = d;
        var hint = modalEl && modalEl.querySelector("#nmPollText");
        if (hint && btn) {
          hint.textContent = "Chưa ghi nhận giao dịch mới. Hệ thống vẫn đang tự động kiểm tra mỗi 4 giây...";
        }
      })
      .catch(function () {})
      .finally(function () {
        if (btn) {
          btn.disabled = false;
          btn.textContent = "Tôi đã chuyển khoản";
        }
      });
  }

  function startPolling() {
    stopPolling();
    pollTimer = setInterval(function () {
      if (!modalEl) {
        stopPolling();
        return;
      }
      checkPaymentNow(null);
    }, POLL_MS);
  }

  function openModal(d) {
    if (!d) return;
    injectCss();
    var isExpired = d.status === "expired";
    var bank = d.bank || {};
    var sup = d.support || {};

    if (!modalEl) {
      modalEl = document.createElement("div");
      modalEl.className = "nm-lic-overlay";
      modalEl.id = "nmLicenseModal";
      modalEl.addEventListener("click", function (ev) {
        if (ev.target === modalEl && !isExpired) {
          closeModal();
        }
      });
      document.body.appendChild(modalEl);
    }

    var pillText = isExpired
      ? "Hết thời gian dùng thử " + (d.trial_days || 7) + " ngày"
      : "Đang dùng thử miễn phí - Còn " + Math.max(1, Number(d.days_left || 1)) + " ngày";

    var headTitle = isExpired
      ? "Kích hoạt Bản quyền Vĩnh viễn NAMANH.OS"
      : "Nâng cấp Bản quyền Vĩnh viễn NAMANH.OS";

    // Chi hua "tu dong mo khoa" khi may chu that su co API xac nhan chuyen khoan (license_api_url);
    // khong co API thi khach chuyen khoan roi gui bien lai kem Ma may qua Zalo/Facebook de nhan ma NMK1.
    var auto = !!d.auto_check_enabled;
    var headSub = isExpired
      ? (auto
        ? "Toàn bộ dữ liệu Second Brain và cộng sự của bạn vẫn được giữ nguyên an toàn. Quét mã VietQR bên dưới để mở khoá trọn đời trong vài giây."
        : "Toàn bộ dữ liệu Second Brain và cộng sự của bạn vẫn được giữ nguyên an toàn. Quét mã VietQR bên dưới, rồi gửi biên lai kèm Mã máy qua Zalo hoặc Facebook để nhận mã kích hoạt trọn đời.")
      : (auto
        ? "Mua đứt 1 lần duy nhất theo máy - không thu phí hàng tháng, tự động mở khoá ngay sau khi chuyển khoản."
        : "Mua đứt 1 lần duy nhất theo máy - không thu phí hàng tháng. Chuyển khoản xong, gửi biên lai kèm Mã máy qua Zalo hoặc Facebook để nhận mã kích hoạt.");

    var pollLabel = auto
      ? "Đang tự động chờ xác nhận chuyển khoản (mỗi 4 giây)..."
      : "Chuyển khoản xong, gửi biên lai kèm Mã máy qua Zalo hoặc Facebook. Bạn sẽ nhận mã NMK1 để dán vào ô bên dưới.";
    var pollBar = auto
      ? '<div class="nm-poll-left"><span class="nm-spinner"></span><span id="nmPollText">' + esc(pollLabel) + "</span></div>" +
        '<button type="button" class="nm-btn-check" id="nmCheckBtn">Tôi đã chuyển khoản</button>'
      : '<div class="nm-poll-left"><span id="nmPollText">' + esc(pollLabel) + "</span></div>";

    modalEl.innerHTML =
      '<div class="nm-lic-card" role="dialog" aria-modal="true" aria-labelledby="nmLicTitle">' +
        '<div class="nm-lic-head">' +
          "<div>" +
            '<div class="nm-lic-pill' + (isExpired ? " expired" : "") + '">' + esc(pillText) + "</div>" +
            '<h2 class="nm-lic-title" id="nmLicTitle">' + esc(headTitle) + "</h2>" +
            '<p class="nm-lic-sub">' + esc(headSub) + "</p>" +
          "</div>" +
          (isExpired ? "" : '<button type="button" class="nm-lic-close" id="nmLicClose" aria-label="Đóng">&times;</button>') +
        "</div>" +
        '<div class="nm-lic-grid">' +
          '<div class="nm-lic-col-qr">' +
            '<div class="nm-qr-frame">' +
              '<img id="nmQrImg" src="' + esc(bank.qr_url || "") + '" alt="Mã VietQR MB Bank ' + esc(d.price_display) + '">' +
              '<div class="nm-qr-caption">Mở App Ngân hàng bất kỳ để quét VietQR</div>' +
            "</div>" +
            '<div class="nm-bank-table">' +
              '<div class="nm-bank-row"><span class="nm-bank-lbl">Ngân hàng</span><span class="nm-bank-val">' + esc(bank.name || "MB Bank") + "</span></div>" +
              '<div class="nm-bank-row"><span class="nm-bank-lbl">Chủ tài khoản</span><span class="nm-bank-val">' + esc(bank.account_name || "TRAN HOAI NAM") + "</span></div>" +
              '<div class="nm-bank-row"><span class="nm-bank-lbl">Số tài khoản</span><span class="nm-bank-val">' + esc(bank.account_no || "0000318486837") + ' <button type="button" class="nm-copy-btn" data-copy="' + esc(bank.account_no || "0000318486837") + '">Sao chép</button></span></div>' +
              '<div class="nm-bank-row"><span class="nm-bank-lbl">Số tiền mua đứt</span><span class="nm-bank-val highlight">' + esc(d.price_display || "499.000đ") + "</span></div>" +
              '<div class="nm-bank-row"><span class="nm-bank-lbl">Nội dung CK</span><span class="nm-bank-val memo">' + esc(d.transfer_memo || "") + ' <button type="button" class="nm-copy-btn" data-copy="' + esc(d.transfer_memo || "") + '">Sao chép</button></span></div>' +
            "</div>" +
            '<div class="nm-poll-bar">' +
              pollBar +
            "</div>" +
          "</div>" +
          '<div class="nm-lic-col-info">' +
            "<div>" +
              '<div class="nm-price-box">' +
                '<div class="nm-price-tag">' + esc(d.price_display || "499.000đ") + "<small>/ 1 máy · Trọn đời</small></div>" +
                '<ul class="nm-perks">' +
                  '<li><span class="nm-perk-ic">&#10003;</span><span><strong>Mua đứt 1 lần duy nhất</strong> - không phí duy trì hàng tháng.</span></li>' +
                  '<li><span class="nm-perk-ic">&#10003;</span><span><strong>Giữ nguyên 100% dữ liệu</strong> brain, cộng sự, lịch sử chat và kết nối.</span></li>' +
                  '<li><span class="nm-perk-ic">&#10003;</span><span><strong>Tự động cập nhật tính năng mới</strong> hằng đêm trọn đời.</span></li>' +
                  '<li><span class="nm-perk-ic">&#10003;</span><span><strong>Tự khôi phục bản quyền</strong> theo phần cứng khi cài lại phần mềm.</span></li>' +
                "</ul>" +
              "</div>" +
              '<div class="nm-key-box" style="margin-top:16px">' +
                '<div class="nm-key-lbl">' +
                  "<span>Mã máy: <code>" + esc(d.machine_code || "") + "</code></span>" +
                  '<button type="button" class="nm-copy-btn" data-copy="' + esc(d.machine_code || "") + '">Chép mã máy</button>' +
                "</div>" +
                '<div class="nm-key-row">' +
                  '<input type="text" class="nm-key-inp" id="nmKeyInput" placeholder="Dán mã kích hoạt NMK1..." autocomplete="off" spellcheck="false">' +
                  '<button type="button" class="nm-key-btn" id="nmKeySubmit">Kích hoạt</button>' +
                "</div>" +
                '<div id="nmLicStatusMsg" class="nm-msg" aria-live="polite"></div>' +
              "</div>" +
            "</div>" +
            '<div class="nm-support">' +
              "<span>Hỗ trợ trực tiếp: <strong>" + esc(sup.owner || "Trần Hoài Nam") + "</strong></span>" +
              '<a class="nm-zalo-link" href="' + esc(sup.zalo_url || "https://zalo.me/0762387470") + '" target="_blank" rel="noopener">Zalo / SĐT: ' + esc(sup.phone || "0762 387 470") + "</a>" +
              '<a class="nm-zalo-link" href="' + esc(sup.facebook_url || "https://www.facebook.com/tran.hoai.nam.699211/") + '" target="_blank" rel="noopener">Facebook</a>' +
            "</div>" +
          "</div>" +
        "</div>" +
      "</div>";

    var closeBtn = modalEl.querySelector("#nmLicClose");
    if (closeBtn) closeBtn.onclick = closeModal;

    var copyBtns = modalEl.querySelectorAll("[data-copy]");
    for (var i = 0; i < copyBtns.length; i++) {
      (function (b) {
        b.onclick = function () {
          copyText(b.getAttribute("data-copy") || "", b);
        };
      })(copyBtns[i]);
    }

    var checkBtn = modalEl.querySelector("#nmCheckBtn");
    if (checkBtn) {
      checkBtn.onclick = function () {
        checkPaymentNow(checkBtn);
      };
    }

    var keyInput = modalEl.querySelector("#nmKeyInput");
    var keyBtn = modalEl.querySelector("#nmKeySubmit");
    var msgBox = modalEl.querySelector("#nmLicStatusMsg");

    function submitKey() {
      var val = (keyInput && keyInput.value || "").trim();
      if (!val) {
        if (msgBox) {
          msgBox.className = "nm-msg err";
          msgBox.textContent = "Vui lòng dán mã kích hoạt bắt đầu bằng NMK1...";
        }
        if (keyInput) keyInput.focus();
        return;
      }
      if (keyBtn) {
        keyBtn.disabled = true;
        keyBtn.textContent = "Đang kiểm...";
      }
      fetch("/namanh-license/activate", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ license_key: val })
      })
        .then(function (r) { return r.json(); })
        .then(function (res) {
          if (res && res.ok && res.license) {
            handleActivatedSuccess(res.license);
          } else {
            if (msgBox) {
              msgBox.className = "nm-msg err";
              msgBox.textContent = (res && res.error) || "Mã kích hoạt chưa chính xác.";
            }
          }
        })
        .catch(function () {
          if (msgBox) {
            msgBox.className = "nm-msg err";
            msgBox.textContent = "Không kết nối được tới máy chủ NAMANH.OS cục bộ.";
          }
        })
        .finally(function () {
          if (keyBtn) {
            keyBtn.disabled = false;
            keyBtn.textContent = "Kích hoạt";
          }
        });
    }

    if (keyBtn) keyBtn.onclick = submitKey;
    if (keyInput) {
      keyInput.addEventListener("keydown", function (e) {
        if (e.key === "Enter") submitKey();
      });
    }

    if (auto) startPolling();
  }

  function applyStatus(d) {
    state = d;
    if (d.status === "expired") {
      removeBadge();
      openModal(d);
    } else if (d.status === "trial") {
      renderBadge(d);
      if (manualOpen) openModal(d);
    } else {
      removeBadge();
      if (modalEl && !manualOpen) closeModal();
    }
  }

  function fetchStatus() {
    fetch("/namanh-license/status", { credentials: "same-origin", cache: "no-store" })
      .then(function (r) {
        if (r.status === 401) {
          // Nguoi dung chua dang nhap mat khau app -> doi dang nhap xong moi kiem tra lai
          if (!authRetryTimer) {
            authRetryTimer = setInterval(fetchStatus, RETRY_AUTH_MS);
          }
          return null;
        }
        if (authRetryTimer) {
          clearInterval(authRetryTimer);
          authRetryTimer = null;
        }
        return r.ok ? r.json() : null;
      })
      .then(function (d) {
        if (d && d.ok) applyStatus(d);
      })
      .catch(function () {});
  }

  window.NAMANHLicense = {
    refresh: fetchStatus,
    open: function () {
      manualOpen = true;
      if (state) openModal(state);
      else fetchStatus();
    },
    getState: function () { return state; }
  };

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", fetchStatus);
  } else {
    fetchStatus();
  }
})();
