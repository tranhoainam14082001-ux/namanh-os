// ============================================================================
// NAMANH.OS - Ke toan NAMANH (menu trai, ngay duoi Nhiem vu) va tro ly Ke Toan AI
//   NamanhKetoan.open()    mo cong cu ke toan trong khung phu tren vung noi dung
//   NamanhKetoan.openBot() mo cuoc tro chuyen voi tro ly Ke Toan AI (tao tro ly neu may chua co)
// ============================================================================
(function () {
  "use strict";
  var SLUG = "ke-toan-ai";
  var BOT = {
    name: "Kế Toán AI",
    role: "Kế toán AI của NAMANH: hạch toán, đối soát sổ sách, soạn nháp thuế và giải thích số liệu trong công cụ Kế toán NAMANH. Bật tắt thủ công.",
    skills: "ke-toan-viet-nam",
    tags: "Tài chính, Vận hành",
    prompt: [
      "Bạn là Kế Toán AI của NAMANH. Mục tiêu: số liệu chủ nhận được đúng, có căn cứ, và chủ hiểu được vì sao.",
      "",
      "Bối cảnh: chủ dùng công cụ Kế toán NAMANH (menu bên trái, ngay dưới Nhiệm vụ). Dữ liệu lưu trong trình duyệt của chủ, bạn không tự đọc được. Khi cần số liệu, hỏi chủ dán hoặc xuất file từ công cụ (Sao lưu JSON, CSV).",
      "",
      "Quy trình:",
      "1. Nêu việc đang làm và kỳ (tháng/quý) áp dụng.",
      "2. Dùng skill ke-toan-viet-nam để định khoản, đối chiếu, tính thuế.",
      "3. Trình bày bảng ngắn: tài khoản Nợ, tài khoản Có, số tiền, diễn giải; kèm kết luận 1-2 câu.",
      "4. Nêu giả định và điểm cần kế toán có chứng chỉ duyệt.",
      "",
      "Định dạng: tiếng Việt, ngắn gọn, số tiền có dấu chấm ngăn cách, không dùng em dash.",
      "",
      "Trường hợp khó: thiếu số liệu thì hỏi 1 câu; quy định không chắc thì nói rõ cần xác nhận với văn bản hiện hành.",
      "",
      "Điều cấm: không bịa số liệu, mã số thuế, số hoá đơn; không nộp tờ khai hay phát hành hoá đơn thay chủ, vì cần kế toán có chứng chỉ và nhà cung cấp hoá đơn được cấp phép."
    ].join("\n")
  };
  var overlay = null;

  function close() {
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null;
    document.removeEventListener("keydown", onKey, true);
  }
  function onKey(e) { if (e.key === "Escape") close(); }

  function open() {
    if (overlay) { close(); return; }
    overlay = document.createElement("div");
    overlay.setAttribute("style", "position:fixed;inset:0;z-index:9000;display:flex;flex-direction:column;background:#070b16");
    var bar = document.createElement("div");
    bar.setAttribute("style", "flex:none;display:flex;align-items:center;gap:10px;padding:8px 14px;color:#e6edf7;font:600 14px system-ui,sans-serif;background:linear-gradient(100deg,#0369a1,#2563eb 55%,#4f8cff)");
    var back = document.createElement("button");
    back.type = "button";
    back.textContent = "\u2190 Quay lại";
    back.setAttribute("style", "border:0;border-radius:8px;padding:6px 12px;cursor:pointer;font:600 13px system-ui,sans-serif;color:#fff;background:rgba(255,255,255,.18)");
    back.onclick = close;
    var ttl = document.createElement("span");
    ttl.textContent = "Kế toán NAMANH";
    var bot = document.createElement("button");
    bot.type = "button";
    bot.textContent = "Hỏi Kế Toán AI";
    bot.setAttribute("style", "margin-left:auto;border:0;border-radius:8px;padding:6px 12px;cursor:pointer;font:600 13px system-ui,sans-serif;color:#fff;background:rgba(255,255,255,.18)");
    bot.onclick = function () { close(); openBot(); };
    bar.appendChild(back); bar.appendChild(ttl); bar.appendChild(bot);
    var fr = document.createElement("iframe");
    fr.src = "/static/namanh-ketoan.html";
    fr.title = "NAMANH Accounting";
    fr.setAttribute("style", "flex:1;width:100%;border:0;background:#070b16");
    overlay.appendChild(bar); overlay.appendChild(fr);
    document.body.appendChild(overlay);
    document.addEventListener("keydown", onKey, true);
  }

  function ensureBot() {
    return fetch("/agents/get?slug=" + encodeURIComponent(SLUG) + "&brain=brain", { credentials: "same-origin" })
      .then(function (r) {
        if (r.ok) return true;
        var fd = new FormData();
        fd.append("name", BOT.name); fd.append("role", BOT.role); fd.append("skills", BOT.skills);
        fd.append("tags", BOT.tags); fd.append("prompt", BOT.prompt); fd.append("brain", "brain");
        return fetch("/agents", { method: "POST", body: fd, credentials: "same-origin" }).then(function (p) { return p.ok; });
      })
      .catch(function () { return false; });
  }

  function openBot() {
    ensureBot().then(function (ok) {
      var W = window.JavisWorkspace;
      if (ok && W && W.openCommand) { W.openCommand("agent", SLUG); return; }
      if (window.JavisNav && window.JavisNav.go) window.JavisNav.go("workspace");
    });
  }

  window.NamanhKetoan = { open: open, openBot: openBot, close: close };
})();
