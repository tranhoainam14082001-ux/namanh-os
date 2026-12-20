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
  var overlay = null, chat = null, showChat = null;

  function close() {
    if (chat && chat.ws) { try { chat.ws.close(); } catch (e) {} }
    chat = null;
    if (overlay && overlay.parentNode) overlay.parentNode.removeChild(overlay);
    overlay = null; showChat = null;
    document.removeEventListener("keydown", onKey, true);
  }
  function onKey(e) { if (e.key === "Escape") close(); }

  function isPhone() {
    var w = Math.min(window.innerWidth || 9999, (window.screen && screen.width) || 9999);
    var ua = /Android|iP(hone|od)/i.test(navigator.userAgent || "");
    return w < 900 || ua;
  }
  function mk(tag, style, text) {
    var n = document.createElement(tag);
    if (style) n.setAttribute("style", style);
    if (text) n.textContent = text;
    return n;
  }
  var BTN = "border:0;border-radius:8px;padding:6px 12px;cursor:pointer;font:600 13px system-ui,sans-serif;color:#fff;background:rgba(255,255,255,.18)";

  function ensureSession() {
    var key = "namanh_ketoan_sid";
    var sid = "";
    try { sid = localStorage.getItem(key) || ""; } catch (e) {}
    if (sid) return Promise.resolve(sid);
    var fd = new FormData();
    fd.append("brain", "brain"); fd.append("channel", "agent:" + SLUG); fd.append("project_id", "");
    return fetch("/sessions/new", { method: "POST", body: fd, credentials: "same-origin" })
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (!d || !d.id) throw new Error("no session");
        try { localStorage.setItem(key, d.id); } catch (e) {}
        return d.id;
      });
  }

  // Khung chat nhung ngay trong cong cu: nhan tin truc tiep cho tro ly Ke Toan AI qua cung kenh /ws cua khung chat chinh.
  function buildChat(host) {
    var st = { ws: null, sid: "", busy: false, cur: null, ready: false };
    chat = st;
    var head = mk("div", "flex:none;display:flex;align-items:center;gap:10px;padding:10px 12px;color:#e6edf7;border-bottom:1px solid #1e2b47;background:linear-gradient(100deg,#0369a1,#2563eb 60%,#4f8cff)");
    var av = mk("div", "flex:none;width:34px;height:34px;border-radius:50%;display:flex;align-items:center;justify-content:center;font:700 13px system-ui,sans-serif;background:rgba(255,255,255,.2)", "KT");
    var ht = mk("div", "flex:1;min-width:0;font:700 15px system-ui,sans-serif;line-height:1.2");
    ht.appendChild(document.createTextNode("Kế Toán AI"));
    var sub = mk("div", "font:400 12px system-ui,sans-serif;opacity:.85", "Trợ lý kế toán NAMANH");
    ht.appendChild(sub);
    head.appendChild(av); head.appendChild(ht);
    if (host.getAttribute("data-phone") === "1") {
      var xb = mk("button", "flex:none;width:36px;height:36px;border:0;border-radius:50%;cursor:pointer;font:600 20px system-ui,sans-serif;color:#fff;background:rgba(255,255,255,.2)", "\u00D7");
      xb.type = "button"; xb.setAttribute("aria-label", "Đóng"); xb.onclick = function () { host.style.display = "none"; };
      head.appendChild(xb);
    }
    var list = mk("div", "flex:1;min-height:0;overflow:auto;-webkit-overflow-scrolling:touch;padding:12px;display:flex;flex-direction:column;gap:10px");
    var note = mk("div", "flex:none;padding:0 14px 6px;font:12px system-ui,sans-serif;color:#8da2c0", "");
    var chips = mk("div", "flex:none;display:none;flex-wrap:wrap;gap:6px;padding:8px 10px 0;background:#0b1224");
    var row = mk("div", "flex:none;display:flex;align-items:flex-end;gap:6px;padding:8px 10px calc(8px + env(safe-area-inset-bottom));background:#0b1224;border-top:1px solid #1e2b47");
    var IB = "flex:none;width:40px;height:40px;border:1px solid #1e2b47;border-radius:50%;cursor:pointer;font:600 17px system-ui,sans-serif;color:#e6edf7;background:#0f172a";
    var plus = mk("button", IB, "+"); plus.type = "button"; plus.title = "Đính kèm ảnh, tài liệu";
    var mic = mk("button", IB, "\uD83C\uDFA4"); mic.type = "button"; mic.title = "Nói để nhập chữ";
    var fi = mk("input"); fi.type = "file"; fi.multiple = true; fi.style.display = "none";
    var ta = mk("textarea", "flex:1;min-width:0;resize:none;height:40px;max-height:140px;box-sizing:border-box;border-radius:20px;border:1px solid #1e2b47;background:#0f172a;color:#e6edf7;padding:9px 14px;font:16px/1.3 system-ui,sans-serif;outline:none");
    ta.placeholder = "Nhập câu hỏi...";
    ta.addEventListener("input", function () { ta.style.height = "40px"; ta.style.height = Math.min(ta.scrollHeight, 140) + "px"; });
    var send = mk("button", "flex:none;height:40px;border:0;border-radius:20px;padding:0 16px;cursor:pointer;font:700 13px system-ui,sans-serif;color:#fff;background:linear-gradient(135deg,#0284c7,#2563eb)", "Gửi");
    row.appendChild(plus); row.appendChild(mic); row.appendChild(ta); row.appendChild(send); row.appendChild(fi);
    host.appendChild(head); host.appendChild(list); host.appendChild(note); host.appendChild(chips); host.appendChild(row);

    var atts = [];
    function paintChips() {
      chips.innerHTML = "";
      chips.style.display = atts.length ? "flex" : "none";
      atts.forEach(function (a, i) {
        var c = mk("span", "display:inline-flex;align-items:center;gap:6px;max-width:100%;padding:4px 8px;border-radius:999px;font:12px system-ui,sans-serif;color:#e6edf7;background:#16213a;border:1px solid " + (a.err ? "#ef4444" : "#1e2b47"));
        if (a.kind === "image" && a.thumb) { var im = mk("img", "width:22px;height:22px;object-fit:cover;border-radius:5px"); im.src = a.thumb; c.appendChild(im); }
        c.appendChild(mk("span", "overflow:hidden;text-overflow:ellipsis;white-space:nowrap;max-width:150px", a.name + (a.busy ? " ..." : a.err ? " (lỗi)" : "")));
        var x = mk("button", "border:0;background:none;color:#8da2c0;cursor:pointer;font-size:14px", "\u00D7"); x.type = "button";
        x.onclick = function () { atts.splice(i, 1); paintChips(); };
        c.appendChild(x); chips.appendChild(c);
      });
    }
    function addFiles(files) {
      Array.prototype.slice.call(files || []).slice(0, 10).forEach(function (f) {
        if (f.size > 25 * 1024 * 1024) { note.textContent = f.name + " quá 25 MB."; return; }
        var a = { name: f.name || "anh.png", kind: /^image\//.test(f.type) ? "image" : "file", busy: true, path: "", err: "", thumb: "" };
        if (a.kind === "image" && window.URL) a.thumb = URL.createObjectURL(f);
        atts.push(a); paintChips();
        var fd = new FormData(); fd.append("file", f, a.name);
        fetch("/upload", { method: "POST", body: fd, credentials: "same-origin" })
          .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!j.ok || !j.staged) throw new Error(j.error || "upload"); a.path = j.staged; }); })
          .catch(function (e) { a.err = String(e && e.message || e); })
          .then(function () { a.busy = false; paintChips(); });
      });
    }
    plus.onclick = function () { fi.click(); };
    fi.onchange = function () { addFiles(fi.files); fi.value = ""; };
    ta.addEventListener("paste", function (e) {
      var fs = e.clipboardData && e.clipboardData.files;
      if (fs && fs.length) { e.preventDefault(); addFiles(fs); }
    });
    host.addEventListener("dragover", function (e) { e.preventDefault(); });
    host.addEventListener("drop", function (e) { if (e.dataTransfer && e.dataTransfer.files.length) { e.preventDefault(); addFiles(e.dataTransfer.files); } });

    var dict = null;
    mic.onclick = function () {
      var Dc = window.JavisDictate;
      if (!Dc) { note.textContent = "Trình duyệt này chưa hỗ trợ nhập bằng giọng nói."; return; }
      if (dict) { try { dict.stop(); } catch (e) {} return; }
      var base = ta.value, heard = "";
      dict = Dc.create({
        onText: function (text, final) { heard = String(text || ""); if (!final) ta.value = Dc.joinText(base, heard); },
        onState: function (state) {
          mic.style.background = state !== "idle" ? "#dc2626" : "#0f172a";
          if (state !== "idle") return;
          dict = null;
          if (heard) ta.value = Dc.joinText(base, heard);
          try { ta.focus(); } catch (e) {}
        },
        onError: function (code) { note.textContent = code === "denied" ? "Chưa cấp quyền micro." : "Không nhập được bằng giọng nói."; }
      });
      dict.start();
    };

    function bubble(who, text) {
      var me = who === "me";
      var b = mk("div", "max-width:88%;white-space:pre-wrap;word-break:break-word;border-radius:12px;padding:8px 12px;font:15px/1.45 system-ui,sans-serif;align-self:" + (me ? "flex-end" : "flex-start") + ";color:#e6edf7;background:" + (me ? "linear-gradient(135deg,#0369a1,#2563eb)" : "#16213a"), text);
      list.appendChild(b); list.scrollTop = list.scrollHeight;
      return b;
    }
    function setBusy(v) { st.busy = v; send.textContent = v ? "Đang trả lời..." : "Gửi"; send.style.opacity = v ? ".6" : "1"; }
    function connect() {
      var proto = location.protocol === "https:" ? "wss://" : "ws://";
      var ws = new WebSocket(proto + location.host + "/ws");
      st.ws = ws;
      ws.onopen = function () { st.ready = true; note.textContent = ""; };
      ws.onclose = function () { st.ready = false; if (chat === st) { note.textContent = "Mất kết nối, đang nối lại..."; setTimeout(function () { if (chat === st) connect(); }, 2000); } };
      ws.onmessage = function (ev) {
        var d; try { d = JSON.parse(ev.data); } catch (e) { return; }
        if (!d || (d.session_id && d.session_id !== st.sid)) return;
        if (d.type === "stream" && st.busy) {
          if (!st.cur) st.cur = bubble("bot", "");
          st.cur.textContent += d.content || ""; list.scrollTop = list.scrollHeight;
        } else if (d.type === "response" && st.busy) {
          var txt = String(d.content || "");
          if (txt.trim() || st.cur) { if (!st.cur) st.cur = bubble("bot", ""); if (txt.trim()) st.cur.textContent = txt; }
          list.scrollTop = list.scrollHeight;
        } else if (d.type === "error" && st.busy) {
          bubble("bot", "Lỗi: " + String(d.content || d.message || "không rõ"));
        } else if (d.type === "turn_done" && st.busy) {
          st.cur = null; setBusy(false); note.textContent = "";
        } else if ((d.type === "thinking" || d.type === "tool_call") && st.busy && !st.cur) {
          note.textContent = "Kế Toán AI đang xử lý...";
        }
      };
    }
    function submit() {
      var text = ta.value.trim();
      if (st.busy || !st.ready || !st.sid) return;
      if (atts.some(function (a) { return a.busy; })) { note.textContent = "Đang tải tệp lên, chờ một chút."; return; }
      var ok = atts.filter(function (a) { return a.path && !a.err; });
      if (!text && !ok.length) return;
      var out = text;
      if (ok.length) {
        var lines = ok.map(function (a) { return "- " + a.path; }).join("\n");
        out = "[File đính kèm để ĐỌC (đường dẫn):\n" + lines + "\nMặc định: chỉ đọc file rồi trả lời, KHÔNG tự lưu đi đâu.]\n\n" +
          (text || "Hãy đọc (các) file trên và phản hồi, tóm tắt nội dung chính.");
      }
      var shown = (ok.length ? "\uD83D\uDCCE " + ok.map(function (a) { return a.name; }).join(", ") + (text ? "\n" : "") : "") + text;
      ta.value = ""; ta.style.height = "40px"; atts = []; paintChips();
      bubble("me", shown); st.cur = null; setBusy(true); note.textContent = "Kế Toán AI đang xử lý...";
      st.ws.send(JSON.stringify({ message: out, brain: "brain", session_id: st.sid, voice: false, origin_chat: "", voice_input: false, wf_run: false }));
    }
    send.onclick = submit;
    ta.addEventListener("keydown", function (e) { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } });
    note.textContent = "Đang chuẩn bị trợ lý...";
    bubble("bot", "Chào anh, em là Kế Toán AI. Anh cứ hỏi ngay ở đây về định khoản, thuế, đối chiếu sổ sách. Dữ liệu trong công cụ em không tự đọc được, anh dán số liệu vào nhé.");
    ensureBot().then(function (ok) {
      if (!ok) throw new Error("bot");
      return ensureSession();
    }).then(function (sid) { st.sid = sid; connect(); })
      .catch(function () { note.textContent = "Chưa tạo được trợ lý Kế Toán AI trên máy này."; });
  }

  function open(withChat) {
    if (overlay) { close(); return; }
    overlay = mk("div", "position:fixed;left:0;top:0;right:0;bottom:0;height:100vh;height:100dvh;z-index:9000;display:flex;flex-direction:column;background:#070b16");
    var bar = mk("div", "flex:none;display:flex;align-items:center;gap:8px;padding:8px 10px;color:#e6edf7;font:600 14px system-ui,sans-serif;background:linear-gradient(100deg,#0369a1,#2563eb 55%,#4f8cff)");
    var back = mk("button", BTN, "\u2190 Quay lại");
    back.type = "button"; back.onclick = close;
    var ttl = mk("span", "", "Kế toán NAMANH");
    var bot = mk("button", "margin-left:auto;" + BTN, "Hỏi Kế Toán AI");
    bot.type = "button";
    bar.appendChild(back); bar.appendChild(ttl); bar.appendChild(bot);
    var body = mk("div", "flex:1;min-height:0;display:flex;position:relative");
    var fr = mk("iframe", "flex:1;min-width:0;border:0;background:#070b16");
    fr.src = "/static/namanh-ketoan.html?v=3";
    fr.title = "NAMANH Accounting";
    var phone = isPhone();
    var side = mk("div", phone ? "position:fixed;left:0;top:0;right:0;bottom:0;height:100vh;height:100dvh;z-index:9100;display:none;flex-direction:column;background:#070b16;padding-bottom:env(safe-area-inset-bottom)" : "flex:none;width:400px;max-width:45vw;display:none;flex-direction:column;border-left:1px solid #1e2b47;background:#070b16");
    body.appendChild(fr); body.appendChild(side);
    overlay.appendChild(bar); overlay.appendChild(body);
    document.body.appendChild(overlay);
    document.addEventListener("keydown", onKey, true);
    var built = false;
    function toggle(show) {
      var on = show === undefined ? side.style.display === "none" : show;
      side.style.display = on ? "flex" : "none";
      if (on && !built) { built = true; side.setAttribute("data-phone", phone ? "1" : "0"); buildChat(side); }
    }
    showChat = toggle;
    bot.onclick = function () { toggle(); };
    if (withChat === true) toggle(true);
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

  // Muc menu "Ke Toan AI": mo cong cu kem khung chat ben canh, khong roi trang.
  function openBot() {
    if (overlay) { if (showChat) showChat(true); return; }
    open(true);
  }

  window.NamanhKetoan = { open: function () { open(false); }, openBot: openBot, close: close };
})();
