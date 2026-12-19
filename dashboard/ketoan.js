/* ketoan.js - "General accounting", the accounting tool of NAMANH (double-entry ledger kept in this browser).
 *
 * The model is pure (no DOM) and is tested under node: tests/js/test_ketoan_model.js.
 * mount(el) draws the page: module list on the left (phone: a row on top), a toolbar, cards and tables.
 * Data lives in localStorage ("javis.ketoan.v1"). Export/import JSON backs it up. Tokens come from style.css.
 * Accounts follow the Vietnamese chart of accounts (Circular 200 style, the common subset), not a vendor's catalogue.
 * Every visible string goes through t() (dashboard/i18n): the model holds keys, not text.
 */
(function () {
  "use strict";

  // ============ model (pure) ============
  // `kind` drives the overview; names are looked up as "ketoan.acc.<code>" when the page draws.
  var ACCOUNTS = [
    { code: "111", kind: "asset" },
    { code: "112", kind: "asset" },
    { code: "131", kind: "asset" },
    { code: "133", kind: "asset" },
    { code: "141", kind: "asset" },
    { code: "152", kind: "asset" },
    { code: "153", kind: "asset" },
    { code: "156", kind: "asset" },
    { code: "211", kind: "asset" },
    { code: "214", kind: "asset" },
    { code: "242", kind: "asset" },
    { code: "331", kind: "liability" },
    { code: "333", kind: "liability" },
    { code: "334", kind: "liability" },
    { code: "335", kind: "liability" },
    { code: "341", kind: "liability" },
    { code: "411", kind: "equity" },
    { code: "421", kind: "equity" },
    { code: "511", kind: "revenue" },
    { code: "515", kind: "revenue" },
    { code: "521", kind: "revenue" },
    { code: "632", kind: "expense" },
    { code: "635", kind: "expense" },
    { code: "641", kind: "expense" },
    { code: "642", kind: "expense" },
    { code: "711", kind: "revenue" },
    { code: "811", kind: "expense" },
    { code: "821", kind: "expense" },
    { code: "911", kind: "other" },
  ];
  var BY_CODE = {};
  ACCOUNTS.forEach(function (a) { BY_CODE[a.code] = a; });

  var KIND_LABEL = {
    asset: "ketoan.kind.asset", liability: "ketoan.kind.liability", equity: "ketoan.kind.equity",
    revenue: "ketoan.kind.revenue", expense: "ketoan.kind.expense", other: "ketoan.kind.other",
  };
  var PREFIX = [
    { code: "KT", label: "ketoan.type.KT" },
    { code: "PT", label: "ketoan.type.PT" },
    { code: "PC", label: "ketoan.type.PC" },
  ];

  function accountOf(code) {
    return Object.prototype.hasOwnProperty.call(BY_CODE, String(code)) ? BY_CODE[String(code)] : null;
  }
  function num(x) { var n = Number(x); return isFinite(n) ? n : 0; }

  // A voucher is valid when its date and text are set, it has at least two lines, every line names a known
  // account and carries one whole, positive amount on ONE side only, and total debit equals total credit.
  function validateVoucher(v) {
    var errs = [];
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String((v && v.date) || ""))) errs.push("date");
    if (!String((v && v.description) || "").trim()) errs.push("description");
    var lines = v && Array.isArray(v.lines) ? v.lines : [];
    if (lines.length < 2) errs.push("lines");
    var dr = 0, cr = 0;
    lines.forEach(function (l, i) {
      var d = num(l.debit), c = num(l.credit);
      if (!accountOf(l.account)) errs.push("account:" + i);
      if (d < 0 || c < 0 || d !== Math.floor(d) || c !== Math.floor(c)) errs.push("amount:" + i);
      else if ((d > 0) === (c > 0)) errs.push("side:" + i);
      dr += d; cr += c;
    });
    if (lines.length >= 2 && dr !== cr) errs.push("balance");
    return { ok: errs.length === 0, errors: errs, debit: dr, credit: cr };
  }

  function nextNumber(vouchers, prefix) {
    var max = 0, re = new RegExp("^" + prefix + "-(\\d+)$");
    vouchers.forEach(function (v) {
      var m = re.exec(String(v.number || ""));
      if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    return prefix + "-" + String(max + 1).padStart(4, "0");
  }

  function sortVouchers(vouchers) {
    return vouchers.slice().sort(function (a, b) {
      if (a.date !== b.date) return a.date < b.date ? -1 : 1;
      return String(a.number).localeCompare(String(b.number));
    });
  }

  // General ledger of one account: every line on that account in date order, with a running balance (debit minus credit).
  function ledger(vouchers, code) {
    var key = String(code), rows = [], bal = 0, dr = 0, cr = 0;
    sortVouchers(vouchers).forEach(function (v) {
      (v.lines || []).forEach(function (l) {
        if (String(l.account) !== key) return;
        var d = num(l.debit), c = num(l.credit);
        bal += d - c; dr += d; cr += c;
        rows.push({ id: v.id, date: v.date, number: v.number, description: v.description, debit: d, credit: c, balance: bal });
      });
    });
    return { rows: rows, debit: dr, credit: cr, closing: bal };
  }

  // Trial balance: turnover per account and the closing balance placed on the side it falls.
  function trialBalance(vouchers) {
    var map = {};
    vouchers.forEach(function (v) {
      (v.lines || []).forEach(function (l) {
        var k = String(l.account), a = accountOf(k);
        if (!a) return;
        var m = map[k] || (map[k] = { code: k, kind: a.kind, debit: 0, credit: 0 });
        m.debit += num(l.debit); m.credit += num(l.credit);
      });
    });
    var rows = Object.keys(map).sort().map(function (k) {
      var m = map[k], net = m.debit - m.credit;
      return { code: m.code, kind: m.kind, debit: m.debit, credit: m.credit,
        closeDebit: Math.max(net, 0), closeCredit: Math.max(-net, 0) };
    });
    var t = rows.reduce(function (s, r) {
      s.debit += r.debit; s.credit += r.credit; s.closeDebit += r.closeDebit; s.closeCredit += r.closeCredit;
      return s;
    }, { debit: 0, credit: 0, closeDebit: 0, closeCredit: 0 });
    return { rows: rows, totals: t, balanced: t.debit === t.credit && t.closeDebit === t.closeCredit };
  }

  // Figures for the overview. Income = accounts 5x and 7x, expenses = 6x and 8x (911 is the closing account, left out).
  function summary(vouchers) {
    var tb = trialBalance(vouchers), net = {};
    tb.rows.forEach(function (r) { net[r.code] = r.debit - r.credit; });
    var sumOf = function (test, sign) {
      return Object.keys(net).filter(test).reduce(function (s, k) { return s + sign * net[k]; }, 0);
    };
    var revenue = sumOf(function (k) { return /^[57]/.test(k); }, -1);
    var expense = sumOf(function (k) { return /^[68]/.test(k); }, 1);
    return {
      count: vouchers.length,
      revenue: revenue,
      expense: expense,
      profit: revenue - expense,
      cash: (net["111"] || 0) + (net["112"] || 0),
      receivable: net["131"] || 0,
      payable: 0 - (net["331"] || 0), // 0 - x: avoids -0 when the balance is zero
      inventory: (net["152"] || 0) + (net["153"] || 0) + (net["156"] || 0),
      balanced: tb.balanced,
    };
  }

  // Keep only lines that say something; a blank line added by mistake is dropped before validation.
  function cleanLines(lines) {
    return (lines || []).filter(function (l) {
      return String(l.account || "") !== "" || num(l.debit) !== 0 || num(l.credit) !== 0;
    }).map(function (l) {
      return { account: String(l.account || ""), debit: num(l.debit), credit: num(l.credit) };
    });
  }

  // Import: keep the vouchers that pass validation, merge by id (the file's copy wins), report what was skipped.
  function mergeImport(current, text) {
    var data;
    try { data = JSON.parse(text); } catch (e) { return { error: "bad-json" }; }
    var list = data && Array.isArray(data.vouchers) ? data.vouchers : null;
    if (!list) return { error: "no-vouchers" };
    var byId = {}, skipped = 0, added = 0;
    current.forEach(function (v) { byId[v.id] = v; });
    list.forEach(function (v) {
      var check = validateVoucher(v);
      if (!check.ok || !v.id) { skipped++; return; }
      if (byId[v.id]) { byId[v.id] = v; return; }
      byId[v.id] = v; added++;
    });
    return { vouchers: Object.keys(byId).map(function (k) { return byId[k]; }), added: added, skipped: skipped };
  }

  var MODEL = {
    ACCOUNTS: ACCOUNTS, KIND_LABEL: KIND_LABEL, PREFIX: PREFIX,
    accountOf: accountOf, validateVoucher: validateVoucher, nextNumber: nextNumber,
    ledger: ledger, trialBalance: trialBalance, summary: summary,
    cleanLines: cleanLines, mergeImport: mergeImport, sortVouchers: sortVouchers,
  };
  if (typeof module !== "undefined" && module.exports) { module.exports = MODEL; return; }

  // ============ page (browser) ============
  var KEY = "javis.ketoan.v1";
  var mem = null;          // in-memory copy, so the page still works when localStorage is blocked
  var root = null;
  var S = { view: "overview", q: "", ledger: "131", modal: null, notice: "", noticeKind: "ok" };
  var M = null;            // the voucher being edited in the modal

  // Translated through NAMANH's shared dictionary (window.t, dashboard/i18n). Running code holds no visible text.
  function tr(key, bien) {
    return typeof window.t === "function" ? window.t(key, bien) : key;
  }
  function accName(code) {
    return accountOf(code) ? tr("ketoan.acc." + code) : String(code);
  }

  function esc(t) {
    return String(t == null ? "" : t).replace(/[&<>"']/g, function (c) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c];
    });
  }
  function money(n) {
    var r = Math.round(num(n));
    return (r === 0 ? 0 : r).toLocaleString("vi-VN"); // avoids showing "-0"
  }
  function isoToday() {
    var d = new Date(), p = function (x) { return String(x).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function uid() { return "v" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }

  function store() {
    if (mem) return mem;
    try {
      var s = JSON.parse(localStorage.getItem(KEY) || "null");
      mem = s && Array.isArray(s.vouchers) ? s : { vouchers: [] };
    } catch (e) { mem = { vouchers: [] }; }
    return mem;
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(mem)); return true; } catch (e) { return false; }
  }
  function vouchers() { return store().vouchers; }

  var NAV = ["overview", "vouchers", "ledger", "trial", "accounts"];

  // ---------- views ----------
  function card(label, value, cls, note) {
    return '<div class="kt-card ' + (cls || "") + '"><span class="kt-card-l">' + esc(label) + '</span>' +
      '<b class="kt-card-v">' + value + '</b>' + (note ? '<small>' + esc(note) + '</small>' : "") + "</div>";
  }

  function viewOverview() {
    var s = summary(vouchers());
    var unit = " " + tr("ketoan.unit");
    var cards = [
      card(tr("ketoan.card.revenue"), money(s.revenue) + unit, "", tr("ketoan.card.revenue_note")),
      card(tr("ketoan.card.expense"), money(s.expense) + unit, "", tr("ketoan.card.expense_note")),
      card(tr("ketoan.card.profit"), money(s.profit) + unit, s.profit < 0 ? "is-bad" : "is-good", tr("ketoan.card.profit_note")),
      card(tr("ketoan.card.cash"), money(s.cash) + unit, "", tr("ketoan.card.cash_note")),
      card(tr("ketoan.card.receivable"), money(s.receivable) + unit, "", tr("ketoan.card.receivable_note")),
      card(tr("ketoan.card.payable"), money(s.payable) + unit, "", tr("ketoan.card.payable_note")),
      card(tr("ketoan.card.inventory"), money(s.inventory) + unit, "", tr("ketoan.card.inventory_note")),
      card(tr("ketoan.card.count"), String(s.count), "", s.balanced ? tr("ketoan.card.balanced") : tr("ketoan.card.check")),
    ].join("");
    var recent = sortVouchers(vouchers()).reverse().slice(0, 8);
    var rows = recent.length ? recent.map(function (v) {
      var amt = v.lines.reduce(function (a, l) { return a + num(l.debit); }, 0);
      return "<tr><td>" + esc(v.date) + "</td><td>" + esc(v.number) + "</td><td>" + esc(v.description) +
        '</td><td class="kt-num">' + money(amt) + "</td></tr>";
    }).join("") : '<tr><td colspan="4" class="kt-empty">' + esc(tr("ketoan.empty.first")) + "</td></tr>";
    return '<div class="kt-cards">' + cards + '</div>' +
      '<div class="kt-sec"><h3>' + esc(tr("ketoan.recent")) + '</h3>' +
      '<div class="kt-tbl-wrap"><table class="kt-tbl"><thead><tr><th>' + esc(tr("ketoan.col.date")) + "</th><th>" +
      esc(tr("ketoan.col.number")) + "</th><th>" + esc(tr("ketoan.col.desc")) + '</th><th class="kt-num">' +
      esc(tr("ketoan.col.amount")) + "</th></tr></thead>" +
      "<tbody>" + rows + "</tbody></table></div></div>";
  }

  function viewVouchers() {
    var q = S.q.trim().toLowerCase();
    var list = sortVouchers(vouchers()).reverse().filter(function (v) {
      if (!q) return true;
      var hay = [v.number, v.description].concat(v.lines.map(function (l) { return l.account; })).join(" ").toLowerCase();
      return hay.indexOf(q) !== -1;
    });
    var body = list.length ? list.map(function (v) {
      var dr = v.lines.reduce(function (a, l) { return a + num(l.debit); }, 0);
      var accs = v.lines.map(function (l) { return l.account; }).filter(function (x, i, a) { return a.indexOf(x) === i; }).join(", ");
      return '<tr data-act="edit" data-id="' + esc(v.id) + '" class="kt-row">' +
        "<td>" + esc(v.date) + "</td><td>" + esc(v.number) + "</td><td>" + esc(v.description) + "</td>" +
        "<td>" + esc(accs) + '</td><td class="kt-num">' + money(dr) + "</td>" +
        '<td class="kt-act"><button class="kt-link" data-act="delete" data-id="' + esc(v.id) + '">' + esc(tr("ketoan.act.delete")) + "</button></td></tr>";
    }).join("") : '<tr><td colspan="6" class="kt-empty">' + esc(tr(q ? "ketoan.empty.search" : "ketoan.empty.none")) + "</td></tr>";
    return '<div class="kt-bar"><input class="kt-search" type="search" placeholder="' + esc(tr("ketoan.search.vouchers")) +
      '" value="' + esc(S.q) + '" data-search>' + '<span class="kt-count">' + esc(tr("ketoan.count.vouchers", { n: list.length })) + "</span></div>" +
      '<div class="kt-tbl-wrap"><table class="kt-tbl"><thead><tr><th>' + esc(tr("ketoan.col.date")) + "</th><th>" + esc(tr("ketoan.col.number")) +
      "</th><th>" + esc(tr("ketoan.col.desc")) + "</th><th>" + esc(tr("ketoan.col.accounts")) + '</th><th class="kt-num">' +
      esc(tr("ketoan.col.amount")) + '</th><th></th></tr></thead>' +
      "<tbody>" + body + "</tbody></table></div>";
  }

  function accountSelect(name, selected, extra) {
    return '<select class="kt-in" data-line="' + name + '"' + (extra || "") + '><option value="">' + esc(tr("ketoan.field.pick_account")) + "</option>" +
      ACCOUNTS.map(function (a) {
        return '<option value="' + a.code + '"' + (String(selected) === a.code ? " selected" : "") + ">" +
          a.code + " - " + esc(accName(a.code)) + "</option>";
      }).join("") + "</select>";
  }

  function viewLedger() {
    var code = S.ledger, g = ledger(vouchers(), code);
    var pick = '<select class="kt-in kt-pick" data-ledger>' + ACCOUNTS.map(function (x) {
      return '<option value="' + x.code + '"' + (x.code === code ? " selected" : "") + ">" + x.code + " - " + esc(accName(x.code)) + "</option>";
    }).join("") + "</select>";
    var side = function (bal) { return tr(bal < 0 ? "ketoan.side.credit" : "ketoan.side.debit"); };
    var rows = g.rows.length ? g.rows.map(function (r) {
      return "<tr><td>" + esc(r.date) + "</td><td>" + esc(r.number) + "</td><td>" + esc(r.description) +
        '</td><td class="kt-num">' + (r.debit ? money(r.debit) : "") + '</td><td class="kt-num">' + (r.credit ? money(r.credit) : "") +
        '</td><td class="kt-num">' + money(Math.abs(r.balance)) + " " + esc(side(r.balance)) + "</td></tr>";
    }).join("") : '<tr><td colspan="6" class="kt-empty">' + esc(tr("ketoan.empty.ledger")) + "</td></tr>";
    return '<div class="kt-bar">' + pick + '<span class="kt-count">' + esc(accountOf(code) ? accName(code) : "") + "</span></div>" +
      '<div class="kt-tbl-wrap"><table class="kt-tbl"><thead><tr><th>' + esc(tr("ketoan.col.date")) + "</th><th>" + esc(tr("ketoan.col.number")) +
      "</th><th>" + esc(tr("ketoan.col.desc")) + '</th><th class="kt-num">' + esc(tr("ketoan.col.debit")) + '</th><th class="kt-num">' +
      esc(tr("ketoan.col.credit")) + '</th><th class="kt-num">' + esc(tr("ketoan.col.balance")) + "</th></tr></thead>" +
      "<tbody>" + rows + '</tbody><tfoot><tr><th colspan="3">' + esc(tr("ketoan.ledger.total")) + '</th><th class="kt-num">' + money(g.debit) +
      '</th><th class="kt-num">' + money(g.credit) + '</th><th class="kt-num">' + money(Math.abs(g.closing)) + " " +
      esc(side(g.closing)) + "</th></tr></tfoot></table></div>";
  }

  function viewTrial() {
    var tb = trialBalance(vouchers());
    // zero cells are left blank to keep the table tidy
    var z = function (n) { return num(n) === 0 ? "" : money(n); };
    var rows = tb.rows.length ? tb.rows.map(function (r) {
      return "<tr><td>" + r.code + "</td><td>" + esc(accName(r.code)) + '</td><td class="kt-num">' + z(r.debit) +
        '</td><td class="kt-num">' + z(r.credit) + '</td><td class="kt-num">' + z(r.closeDebit) +
        '</td><td class="kt-num">' + z(r.closeCredit) + "</td></tr>";
    }).join("") : '<tr><td colspan="6" class="kt-empty">' + esc(tr("ketoan.empty.trial")) + "</td></tr>";
    var t = tb.totals;
    return '<div class="kt-bar"><span class="kt-badge ' + (tb.balanced ? "is-good" : "is-bad") + '">' +
      esc(tr(tb.balanced ? "ketoan.trial.ok" : "ketoan.trial.bad")) + "</span></div>" +
      '<div class="kt-tbl-wrap"><table class="kt-tbl"><thead><tr><th>' + esc(tr("ketoan.col.tk")) + "</th><th>" + esc(tr("ketoan.col.name")) +
      '</th><th class="kt-num">' + esc(tr("ketoan.col.ps_debit")) + '</th><th class="kt-num">' + esc(tr("ketoan.col.ps_credit")) +
      '</th><th class="kt-num">' + esc(tr("ketoan.col.close_debit")) + '</th><th class="kt-num">' + esc(tr("ketoan.col.close_credit")) + "</th></tr></thead>" +
      "<tbody>" + rows + '</tbody><tfoot><tr><th colspan="2">' + esc(tr("ketoan.trial.total")) + '</th><th class="kt-num">' + money(t.debit) +
      '</th><th class="kt-num">' + money(t.credit) + '</th><th class="kt-num">' + money(t.closeDebit) +
      '</th><th class="kt-num">' + money(t.closeCredit) + "</th></tr></tfoot></table></div>";
  }

  function viewAccounts() {
    var q = S.q.trim().toLowerCase(), used = {};
    vouchers().forEach(function (v) { v.lines.forEach(function (l) { used[l.account] = (used[l.account] || 0) + 1; }); });
    var list = ACCOUNTS.filter(function (a) {
      return !q || (a.code + " " + accName(a.code)).toLowerCase().indexOf(q) !== -1;
    });
    var rows = list.map(function (a) {
      return '<tr class="kt-row" data-act="open-ledger" data-code="' + a.code + '"><td>' + a.code + "</td><td>" + esc(accName(a.code)) +
        "</td><td>" + esc(tr(KIND_LABEL[a.kind])) + '</td><td class="kt-num">' + (used[a.code] || 0) + "</td></tr>";
    }).join("");
    return '<div class="kt-bar"><input class="kt-search" type="search" placeholder="' + esc(tr("ketoan.search.accounts")) +
      '" value="' + esc(S.q) + '" data-search><span class="kt-count">' + esc(tr("ketoan.count.accounts", { n: list.length })) + "</span></div>" +
      '<div class="kt-tbl-wrap"><table class="kt-tbl"><thead><tr><th>' + esc(tr("ketoan.col.code")) + "</th><th>" + esc(tr("ketoan.col.name")) +
      "</th><th>" + esc(tr("ketoan.col.kind")) + '</th><th class="kt-num">' + esc(tr("ketoan.col.used")) + "</th></tr></thead>" +
      "<tbody>" + rows + "</tbody></table></div>";
  }

  var VIEW_FN = { overview: viewOverview, vouchers: viewVouchers, ledger: viewLedger, trial: viewTrial, accounts: viewAccounts };

  // ---------- modal: voucher form ----------
  var ERR_KEY = {
    date: "ketoan.err.date",
    description: "ketoan.err.description",
    lines: "ketoan.err.lines",
    balance: "ketoan.err.balance",
  };
  function errText(code) {
    var m = /^(account|amount|side):(\d+)$/.exec(code);
    if (!m) return ERR_KEY[code] ? tr(ERR_KEY[code]) : code;
    var i = Number(m[2]) + 1;
    if (m[1] === "account") return tr("ketoan.err.account", { i: i });
    if (m[1] === "amount") return tr("ketoan.err.amount", { i: i });
    return tr("ketoan.err.side", { i: i });
  }

  function openModal(id) {
    if (id) {
      var v = vouchers().find(function (x) { return x.id === id; });
      if (!v) return;
      M = { id: v.id, prefix: String(v.number).split("-")[0] || "KT", number: v.number, date: v.date,
        description: v.description, lines: v.lines.map(function (l) { return { account: l.account, debit: l.debit, credit: l.credit }; }), tried: false };
    } else {
      M = { id: null, prefix: "KT", number: nextNumber(vouchers(), "KT"), date: isoToday(), description: "",
        lines: [{ account: "", debit: 0, credit: 0 }, { account: "", debit: 0, credit: 0 }], tried: false };
    }
    S.modal = true;
    drawModal();
  }
  function closeModal() { S.modal = null; M = null; draw(); }

  function drawModal() {
    var ex = root.querySelector(".kt-modal-bg");
    if (ex) ex.remove();
    if (!S.modal || !M) return;
    var lines = M.lines.map(function (l, i) {
      return '<tr><td class="kt-idx">' + (i + 1) + "</td><td>" + accountSelect("account", l.account, ' data-i="' + i + '"') + "</td>" +
        '<td><input class="kt-in kt-num-in" inputmode="numeric" data-line="debit" data-i="' + i + '" value="' + (l.debit || "") + '"></td>' +
        '<td><input class="kt-in kt-num-in" inputmode="numeric" data-line="credit" data-i="' + i + '" value="' + (l.credit || "") + '"></td>' +
        '<td><button class="kt-link" data-act="line-del" data-i="' + i + '"' + (M.lines.length <= 2 ? " disabled" : "") + ">" +
        esc(tr("ketoan.act.remove")) + "</button></td></tr>";
    }).join("");
    var prefixOpts = PREFIX.map(function (p) {
      return '<option value="' + p.code + '"' + (p.code === M.prefix ? " selected" : "") + ">" + esc(tr(p.label)) + "</option>";
    }).join("");
    var title = M.id ? tr("ketoan.modal.edit", { n: M.number }) : tr("ketoan.modal.new");
    var html = '<div class="kt-modal-bg" data-act="close-bg"><div class="kt-modal" role="dialog" aria-modal="true" aria-label="' + esc(tr("ketoan.modal.aria")) + '">' +
      '<div class="kt-modal-h"><h3>' + esc(title) + '</h3><button class="kt-x" data-act="close" aria-label="' + esc(tr("ketoan.act.close")) + '">×</button></div>' +
      '<div class="kt-form">' +
      '<label>' + esc(tr("ketoan.field.type")) + '<select class="kt-in" data-f="prefix"' + (M.id ? " disabled" : "") + ">" + prefixOpts + "</select></label>" +
      '<label>' + esc(tr("ketoan.col.number")) + '<input class="kt-in" data-f="number" value="' + esc(M.number) + '"></label>' +
      '<label>' + esc(tr("ketoan.col.date")) + '<input class="kt-in" type="date" data-f="date" value="' + esc(M.date) + '"></label>' +
      '<label class="kt-wide">' + esc(tr("ketoan.col.desc")) + '<input class="kt-in" data-f="description" maxlength="240" value="' + esc(M.description) + '"></label>' +
      "</div>" +
      '<div class="kt-tbl-wrap kt-lines"><table class="kt-tbl"><thead><tr><th>#</th><th>' + esc(tr("ketoan.col.accounts")) + "</th><th>" +
      esc(tr("ketoan.col.debit")) + "</th><th>" + esc(tr("ketoan.col.credit")) + "</th><th></th></tr></thead><tbody>" +
      lines + "</tbody></table></div>" +
      '<div class="kt-foot"><button class="kt-btn ghost" data-act="line-add">' + esc(tr("ketoan.act.add_line")) + "</button>" +
      '<div class="kt-sums">' + esc(tr("ketoan.sum.debit")) + ' <b data-sum="dr">' + money(sumM("debit")) + '</b> · ' + esc(tr("ketoan.sum.credit")) +
      ' <b data-sum="cr">' + money(sumM("credit")) + "</b></div>" +
      '<span class="kt-status" data-status></span></div>' +
      '<div class="kt-errs" data-errs>' + modalErrors() + "</div>" +
      '<div class="kt-modal-f"><button class="kt-btn ghost" data-act="close">' + esc(tr("ketoan.act.cancel")) + '</button><button class="kt-btn" data-act="save">' +
      esc(tr("ketoan.act.save")) + "</button></div>" +
      "</div></div>";
    root.insertAdjacentHTML("beforeend", html);
    refreshStatus();
  }

  function sumM(k) { return M.lines.reduce(function (a, l) { return a + num(l[k]); }, 0); }
  function modalErrors() {
    if (!M || !M.tried) return "";
    var check = validateVoucher({ date: M.date, description: M.description, lines: cleanLines(M.lines) });
    if (check.ok) return "";
    return '<ul>' + check.errors.map(function (e) { return "<li>" + esc(errText(e)) + "</li>"; }).join("") + "</ul>";
  }
  function refreshStatus() {
    if (!root || !M) return;
    var dr = sumM("debit"), cr = sumM("credit");
    var st = root.querySelector("[data-status]");
    if (st) {
      var text = dr === cr && dr > 0 ? tr("ketoan.status.ok") : (dr === 0 && cr === 0 ? tr("ketoan.status.empty") : tr("ketoan.status.diff", { n: money(Math.abs(dr - cr)) }));
      st.textContent = text;
      st.className = "kt-status " + (dr === cr && dr > 0 ? "is-good" : "is-bad");
    }
    var a = root.querySelector('[data-sum="dr"]'), b = root.querySelector('[data-sum="cr"]');
    if (a) a.textContent = money(dr);
    if (b) b.textContent = money(cr);
  }

  function saveModal() {
    M.tried = true;
    var clean = cleanLines(M.lines);
    var check = validateVoucher({ date: M.date, description: M.description, lines: clean });
    if (!check.ok) { drawModal(); return; }
    var s = store();
    var number = String(M.number || "").trim() || nextNumber(s.vouchers, M.prefix);
    var v = { id: M.id || uid(), number: number, date: M.date, description: String(M.description).trim(), lines: clean };
    if (M.id) s.vouchers = s.vouchers.map(function (x) { return x.id === M.id ? v : x; });
    else s.vouchers.push(v);
    var ok = persist();
    S.notice = ok ? tr("ketoan.notice.saved", { n: number }) : tr("ketoan.notice.nosave");
    S.noticeKind = ok ? "ok" : "bad";
    S.modal = null; M = null;
    draw();
  }

  function removeVoucher(id) {
    var v = vouchers().find(function (x) { return x.id === id; });
    if (!v) return;
    if (!window.confirm(tr("ketoan.confirm.delete", { n: v.number }))) return;
    store().vouchers = store().vouchers.filter(function (x) { return x.id !== id; });
    persist();
    S.notice = tr("ketoan.notice.deleted", { n: v.number }); S.noticeKind = "ok";
    draw();
  }

  // ---------- import / export ----------
  function download(name, mime, text) {
    var url = URL.createObjectURL(new Blob([text], { type: mime }));
    var a = document.createElement("a");
    a.href = url; a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(url); a.remove(); }, 0);
  }
  function csvCell(x) {
    var s = String(x == null ? "" : x);
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  function exportCsv() {
    var head = [tr("ketoan.col.date"), tr("ketoan.csv.number"), tr("ketoan.col.desc"), tr("ketoan.col.accounts"), tr("ketoan.col.debit"), tr("ketoan.col.credit")];
    var lines = [head.map(csvCell).join(",")];
    sortVouchers(vouchers()).forEach(function (v) {
      v.lines.forEach(function (l) {
        lines.push([v.date, v.number, v.description, l.account, l.debit, l.credit].map(csvCell).join(","));
      });
    });
    download("so-nhat-ky-" + isoToday() + ".csv", "text/csv;charset=utf-8", "\uFEFF" + lines.join("\r\n"));
  }
  function exportJson() {
    var text = JSON.stringify({ app: "namanh-ketoan", version: 1, exported: new Date().toISOString(), vouchers: vouchers() }, null, 2);
    download("ketoan-sao-luu-" + isoToday() + ".json", "application/json", text);
  }
  function importPick() {
    var input = document.createElement("input");
    input.type = "file"; input.accept = "application/json,.json";
    input.onchange = function () {
      var f = input.files && input.files[0];
      if (!f) return;
      f.text().then(function (text) {
        var r = mergeImport(vouchers(), text);
        if (r.error) { S.notice = tr("ketoan.notice.badfile"); S.noticeKind = "bad"; draw(); return; }
        store().vouchers = r.vouchers;
        var ok = persist();
        if (!ok) S.notice = tr("ketoan.notice.savefail");
        else if (r.skipped) S.notice = tr("ketoan.notice.imported_skipped", { n: r.added, s: r.skipped });
        else S.notice = tr("ketoan.notice.imported", { n: r.added });
        S.noticeKind = ok ? "ok" : "bad";
        draw();
      });
    };
    input.click();
  }

  function openTasks() {
    try { localStorage.setItem("javis.nv.acc.pending", "acc:all"); } catch (e) {}
    if (window.JavisNav && window.JavisNav.go) window.JavisNav.go("tasks");
  }

  // ---------- frame ----------
  function layout() {
    var nav = NAV.map(function (id) {
      return '<button class="kt-nav' + (S.view === id ? " on" : "") + '" data-nav="' + id + '">' + esc(tr("ketoan.nav." + id)) + "</button>";
    }).join("");
    var head = S.view in VIEW_FN ? S.view : "overview";
    return '<div class="kt-app">' +
      '<aside class="kt-side"><div class="kt-brand"><span class="kt-mark" aria-hidden="true">K</span>' +
      '<div><b>' + esc(tr("ketoan.brand.name")) + "</b><small>" + esc(tr("ketoan.brand.sub")) + "</small></div></div>" +
      '<nav class="kt-navs">' + nav + '<span class="kt-sep"></span>' +
      '<button class="kt-nav" data-act="tasks">' + esc(tr("ketoan.act.tasks")) + "</button></nav></aside>" +
      '<section class="kt-main">' +
      '<header class="kt-head"><div><h2>' + esc(tr("ketoan.nav." + head)) + "</h2><p>" + esc(tr("ketoan.sub." + head)) + "</p></div>" +
      '<div class="kt-actions">' +
      '<button class="kt-btn" data-act="new">' + esc(tr("ketoan.act.new")) + "</button>" +
      '<button class="kt-btn ghost" data-act="csv">' + esc(tr("ketoan.act.csv")) + "</button>" +
      '<button class="kt-btn ghost" data-act="export">' + esc(tr("ketoan.act.backup")) + "</button>" +
      '<button class="kt-btn ghost" data-act="import">' + esc(tr("ketoan.act.restore")) + "</button>" +
      '<button class="kt-btn ghost" data-act="print">' + esc(tr("ketoan.act.print")) + "</button>" +
      "</div></header>" +
      (S.notice ? '<div class="kt-notice ' + (S.noticeKind === "bad" ? "is-bad" : "is-good") + '">' + esc(S.notice) + "</div>" : "") +
      '<div class="kt-body">' + (VIEW_FN[S.view] || viewOverview)() + "</div>" +
      "</section></div>";
  }

  function draw() {
    if (!root) return;
    root.innerHTML = layout();
    S.notice = S.notice && S.notice.length ? S.notice : "";
    drawModal();
  }
  function redrawBody() {
    if (!root) return;
    var body = root.querySelector(".kt-body");
    if (body) body.innerHTML = (VIEW_FN[S.view] || viewOverview)();
  }

  function onClick(e) {
    var t = e.target && e.target.nodeType === 1 ? e.target : (e.target && e.target.parentElement);
    var b = t && t.closest("[data-nav],[data-act]");
    if (!b || !root.contains(b)) return;
    if (b.dataset.nav) { S.view = b.dataset.nav; S.q = ""; S.notice = ""; draw(); return; }
    var act = b.dataset.act;
    if (act === "close-bg" && t !== b) return;
    if (act === "close-bg") return closeModal();
    if (b.disabled) return;
    switch (act) {
      case "new": return openModal(null);
      case "edit": return openModal(b.dataset.id);
      case "delete": return removeVoucher(b.dataset.id);
      case "close": return closeModal();
      case "save": return saveModal();
      case "line-add": M.lines.push({ account: "", debit: 0, credit: 0 }); return drawModal();
      case "line-del": M.lines.splice(Number(b.dataset.i), 1); return drawModal();
      case "csv": return exportCsv();
      case "export": return exportJson();
      case "import": return importPick();
      case "print": return window.print();
      case "tasks": return openTasks();
      case "open-ledger": S.ledger = b.dataset.code; S.view = "ledger"; S.q = ""; return draw();
    }
  }

  function onInput(e) {
    var el = e.target;
    if (!el || !root.contains(el)) return;
    if (el.hasAttribute("data-search")) {
      if (e.type !== "input") return;   // 'change' fires on blur: refocusing here would trap the cursor
      S.q = el.value;
      var pos = el.selectionStart;
      redrawBody();
      var again = root.querySelector("[data-search]");
      if (again) { again.focus(); try { again.setSelectionRange(pos, pos); } catch (x) {} }
      return;
    }
    if (el.hasAttribute("data-ledger")) { S.ledger = el.value; return redrawBody(); }
    if (!M || !S.modal) return;
    if (el.hasAttribute("data-f")) {
      var f = el.getAttribute("data-f");
      if (f === "prefix") {
        M.prefix = el.value;
        if (!M.id) M.number = nextNumber(vouchers(), M.prefix);
        return drawModal();
      }
      M[f] = el.value;
      return;
    }
    if (el.hasAttribute("data-line")) {
      var i = Number(el.getAttribute("data-i")), k = el.getAttribute("data-line"), line = M.lines[i];
      if (!line) return;
      if (k === "account") line.account = el.value;
      else {
        var n = parseInt(String(el.value).replace(/[^\d]/g, ""), 10) || 0;
        line[k] = n;
        el.value = n ? String(n) : "";
        var other = k === "debit" ? "credit" : "debit";
        if (n) {
          line[other] = 0;
          var twin = root.querySelector('[data-line="' + other + '"][data-i="' + i + '"]');
          if (twin) twin.value = "";
        }
      }
      refreshStatus();
    }
  }

  function onKey(e) {
    if (e.key === "Escape" && S.modal) closeModal();
  }

  var CLEANUP = null;
  function mount(el) {
    unmount();
    if (!el) return;
    root = el;
    root.classList.add("kt-host");
    root.addEventListener("click", onClick);
    root.addEventListener("input", onInput);
    root.addEventListener("change", onInput);
    document.addEventListener("keydown", onKey);
    CLEANUP = function () {
      root.removeEventListener("click", onClick);
      root.removeEventListener("input", onInput);
      root.removeEventListener("change", onInput);
      document.removeEventListener("keydown", onKey);
    };
    S.notice = "";
    draw();
  }
  function unmount() {
    if (CLEANUP) CLEANUP();
    CLEANUP = null;
    if (root) { root.classList.remove("kt-host"); root.innerHTML = ""; }
    root = null;
  }

  window.JavisKetoan = { mount: mount, unmount: unmount, _model: MODEL };
})();
