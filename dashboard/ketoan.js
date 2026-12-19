/* ketoan.js - "General accounting", the accounting tool of NAMANH (double-entry ledger kept in this browser).
 *
 * The model is pure (no DOM) and is tested under node: tests/js/test_ketoan_model.js.
 * Contacts, sales and purchase documents, payments and transfers are modelled in ketoan-docs.js (window.JavisKetoanDocs),
 * loaded just before this file in the lazy group "ketoan". Approving a document, recording a payment or a transfer
 * posts vouchers into the same ledger.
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
  var D = window.JavisKetoanDocs || null; // ketoan-docs.js, loaded before this file by the lazy group "ketoan"
  var mem = null;          // in-memory copy, so the page still works when localStorage is blocked
  var root = null;
  var S = { view: "overview", q: "", ledger: "131", notice: "", noticeKind: "ok", from: "", to: "" };
  var M = null;            // the open modal: { kind, id, tried, vals, lines, ... }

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
  // Blank for zero, so a table with many empty cells stays readable.
  function z(n) { return num(n) === 0 ? "" : money(n); }
  function intOf(x) { return parseInt(String(x == null ? "" : x).replace(/[^\d]/g, ""), 10) || 0; }
  function isoToday() {
    var d = new Date(), p = function (x) { return String(x).padStart(2, "0"); };
    return d.getFullYear() + "-" + p(d.getMonth() + 1) + "-" + p(d.getDate());
  }
  function yearStart() { return isoToday().slice(0, 4) + "-01-01"; }
  function uid() { return "v" + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function note(text, kind) { S.notice = text; S.noticeKind = kind || "ok"; }
  function byDateDesc(a, b) {
    if (a.date !== b.date) return a.date < b.date ? 1 : -1;
    return String(b.number || "").localeCompare(String(a.number || ""));
  }
  function findIn(list, id) {
    for (var i = 0; i < list.length; i++) if (list[i].id === id) return list[i];
    return null;
  }

  // ---------- storage ----------
  function normStore(s) {
    s = s && typeof s === "object" ? s : {};
    return {
      vouchers: Array.isArray(s.vouchers) ? s.vouchers : [],
      contacts: Array.isArray(s.contacts) ? s.contacts : [],
      docs: Array.isArray(s.docs) ? s.docs : [],
      transfers: Array.isArray(s.transfers) ? s.transfers : [],
    };
  }
  function store() {
    if (mem) return mem;
    var s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || "null"); } catch (e) { s = null; }
    mem = normStore(s);
    return mem;
  }
  function persist() {
    try { localStorage.setItem(KEY, JSON.stringify(mem)); return true; } catch (e) { return false; }
  }
  function saveOrFail(okText) {
    var ok = persist();
    note(ok ? okText : tr("ketoan.notice.nosave"), ok ? "ok" : "bad");
  }
  function vouchers() { return store().vouchers; }
  function contacts() { return store().contacts; }
  function docsOf(type) { return store().docs.filter(function (d) { return d.type === type; }); }
  function contactName(id) { return D ? D.contactName(contacts(), id) : ""; }
  function docsUsing(contactId) {
    return store().docs.some(function (d) { return d.contactId === contactId; });
  }

  // ---------- postings: every document action ends as a voucher in the ledger ----------
  function postVoucher(date, description, lines, src) {
    var s = store();
    var v = { id: uid(), number: nextNumber(s.vouchers, "KT"), date: date,
      description: String(description).slice(0, 240), lines: cleanLines(lines) };
    if (src) v.src = src;
    if (!validateVoucher(v).ok) return null;
    s.vouchers.push(v);
    return v;
  }
  function dropVoucher(id) {
    var s = store();
    s.vouchers = s.vouchers.filter(function (x) { return x.id !== id; });
  }
  // Amount still owed on an approved document, for a contact (receivable or payable).
  function openFor(contactId, type) {
    return store().docs.filter(function (d) {
      return d.contactId === contactId && d.type === type && d.state === "approved";
    }).reduce(function (s, d) { return s + D.openOf(d); }, 0);
  }

  // ---------- document actions ----------
  function docPrefix(type) { return type === "sale" ? "HD" : "MH"; }
  function cleanDocLines(lines) {
    return (lines || []).filter(function (l) {
      return String(l.account || "") !== "" || String(l.description || "").trim() !== "" || num(l.qty) !== 0 || num(l.price) !== 0;
    }).map(function (l) {
      return { description: String(l.description || "").trim(), account: String(l.account || ""),
        qty: num(l.qty), price: num(l.price), taxRate: num(l.taxRate) };
    });
  }
  function approveDoc(id) {
    var s = store(), d = findIn(s.docs, id);
    if (!d || d.state === "approved") return draw();
    if (!D.validateDoc(d, s.contacts).ok) { note(tr("ketoan.notice.doc_invalid"), "bad"); return draw(); }
    var text = tr(d.type === "sale" ? "ketoan.post.sale" : "ketoan.post.bill", { n: d.number, c: contactName(d.contactId) });
    var v = postVoucher(d.date, text, D.postingLines(d), { kind: d.type, id: d.id });
    if (!v) { note(tr("ketoan.notice.doc_invalid"), "bad"); return draw(); }
    d.state = "approved";
    d.voucherId = v.id;
    saveOrFail(tr("ketoan.notice.approved", { n: d.number }));
    draw();
  }
  function revertDoc(id) {
    var s = store(), d = findIn(s.docs, id);
    if (!d || d.state !== "approved") return draw();
    if ((d.payments || []).length) { note(tr("ketoan.notice.has_payments"), "bad"); return draw(); }
    dropVoucher(d.voucherId);
    d.state = "draft";
    delete d.voucherId;
    saveOrFail(tr("ketoan.notice.reverted", { n: d.number }));
    draw();
  }
  function deleteDoc(id) {
    var s = store(), d = findIn(s.docs, id);
    if (!d) return draw();
    if (d.state === "approved") { note(tr("ketoan.notice.locked"), "bad"); return draw(); }
    if (!window.confirm(tr("ketoan.confirm.doc_delete", { n: d.number }))) return;
    s.docs = s.docs.filter(function (x) { return x.id !== id; });
    saveOrFail(tr("ketoan.notice.deleted", { n: d.number }));
    draw();
  }
  function removePayment(docId, payId) {
    var s = store(), d = findIn(s.docs, docId);
    var p = d ? findIn(d.payments || [], payId) : null;
    if (!p) return draw();
    if (!window.confirm(tr("ketoan.confirm.pay_delete", { n: d.number }))) return;
    dropVoucher(p.voucherId);
    d.payments = d.payments.filter(function (x) { return x.id !== payId; });
    saveOrFail(tr("ketoan.notice.pay_deleted", { n: d.number }));
    draw();
  }
  function removeTransfer(id) {
    var s = store(), t = findIn(s.transfers, id);
    if (!t) return draw();
    if (!window.confirm(tr("ketoan.confirm.transfer_delete"))) return;
    dropVoucher(t.voucherId);
    s.transfers = s.transfers.filter(function (x) { return x.id !== id; });
    saveOrFail(tr("ketoan.notice.transfer_deleted"));
    draw();
  }
  function removeContact(id) {
    var s = store(), c = findIn(s.contacts, id);
    if (!c) return draw();
    if (docsUsing(id)) { note(tr("ketoan.notice.contact_used"), "bad"); return draw(); }
    if (!window.confirm(tr("ketoan.confirm.contact_delete", { n: c.name }))) return;
    s.contacts = s.contacts.filter(function (x) { return x.id !== id; });
    saveOrFail(tr("ketoan.notice.deleted", { n: c.name }));
    draw();
  }

  // ---------- views ----------
  var NAV = ["overview", "contacts", "sales", "bills", "transfers", "reports", "vouchers", "ledger", "trial", "accounts"];
  var NEW_ACT = {
    overview: ["new", "ketoan.act.new"], vouchers: ["new", "ketoan.act.new"],
    sales: ["new-sale", "ketoan.act.new_sale"], bills: ["new-bill", "ketoan.act.new_bill"],
    contacts: ["new-contact", "ketoan.act.new_contact"], transfers: ["new-transfer", "ketoan.act.new_transfer"],
  };

  function card(label, value, cls, hint) {
    return '<div class="kt-card ' + (cls || "") + '"><span class="kt-card-l">' + esc(label) + '</span>' +
      '<b class="kt-card-v">' + value + '</b>' + (hint ? '<small>' + esc(hint) + '</small>' : "") + "</div>";
  }
  function searchBar(key, countHtml) {
    return '<div class="kt-bar"><input class="kt-search" type="search" placeholder="' + esc(tr(key)) +
      '" value="' + esc(S.q) + '" data-search>' + countHtml + "</div>";
  }
  function emptyRow(cols, key) {
    return '<tr><td colspan="' + cols + '" class="kt-empty">' + esc(tr(key)) + "</td></tr>";
  }
  function statusClass(st) { return st === "overdue" ? "is-bad" : st === "paid" ? "is-good" : ""; }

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
    }).join("") : emptyRow(4, "ketoan.empty.first");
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
      var locked = !!v.src;
      var rowAttr = locked ? "" : ' data-act="edit" data-id="' + esc(v.id) + '" class="kt-row"';
      var act = locked
        ? '<span class="kt-badge">' + esc(tr("ketoan.src." + v.src.kind)) + "</span>"
        : '<button class="kt-link" data-act="delete" data-id="' + esc(v.id) + '">' + esc(tr("ketoan.act.delete")) + "</button>";
      return "<tr" + rowAttr + ">" +
        "<td>" + esc(v.date) + "</td><td>" + esc(v.number) + "</td><td>" + esc(v.description) + "</td>" +
        "<td>" + esc(accs) + '</td><td class="kt-num">' + money(dr) + '</td><td class="kt-act">' + act + "</td></tr>";
    }).join("") : emptyRow(6, q ? "ketoan.empty.search" : "ketoan.empty.none");
    return searchBar("ketoan.search.vouchers", '<span class="kt-count">' + esc(tr("ketoan.count.vouchers", { n: list.length })) + "</span>") +
      '<div class="kt-tbl-wrap"><table class="kt-tbl"><thead><tr><th>' + esc(tr("ketoan.col.date")) + "</th><th>" + esc(tr("ketoan.col.number")) +
      "</th><th>" + esc(tr("ketoan.col.desc")) + "</th><th>" + esc(tr("ketoan.col.accounts")) + '</th><th class="kt-num">' +
      esc(tr("ketoan.col.amount")) + '</th><th></th></tr></thead>' +
      "<tbody>" + body + "</tbody></table></div>";
  }

  function viewDocs(type) {
    var q = S.q.trim().toLowerCase(), today = isoToday();
    var list = docsOf(type).filter(function (d) {
      return !q || (d.number + " " + contactName(d.contactId)).toLowerCase().indexOf(q) !== -1;
    }).sort(byDateDesc);
    var body = list.length ? list.map(function (d) {
      var t = D.docTotals(d), st = D.docStatus(d, today), open = D.openOf(d);
      var acts = "";
      if (d.state === "draft") {
        acts = '<button class="kt-link" data-act="approve" data-id="' + esc(d.id) + '">' + esc(tr("ketoan.act.approve")) + "</button>" +
          '<button class="kt-link" data-act="delete-doc" data-id="' + esc(d.id) + '">' + esc(tr("ketoan.act.delete")) + "</button>";
      } else if (open > 0) {
        acts = '<button class="kt-link" data-act="pay" data-id="' + esc(d.id) + '">' + esc(tr("ketoan.act.pay")) + "</button>";
      }
      return '<tr class="kt-row" data-act="open-doc" data-id="' + esc(d.id) + '">' +
        "<td>" + esc(d.date) + "</td><td>" + esc(d.number) + "</td><td>" + esc(contactName(d.contactId)) + "</td>" +
        "<td>" + esc(d.due) + '</td><td class="kt-num">' + money(t.total) + '</td><td class="kt-num">' +
        (d.state === "draft" ? "" : money(open)) + '</td><td><span class="kt-badge ' + statusClass(st) + '">' +
        esc(tr("ketoan.doc.status." + st)) + '</span></td><td class="kt-act">' + acts + "</td></tr>";
    }).join("") : emptyRow(8, q ? "ketoan.empty.search" : "ketoan.empty.docs");
    return searchBar("ketoan.search.docs", '<span class="kt-count">' + esc(tr("ketoan.count.docs", { n: list.length })) + "</span>") +
      '<div class="kt-tbl-wrap"><table class="kt-tbl"><thead><tr><th>' + esc(tr("ketoan.col.date")) + "</th><th>" + esc(tr("ketoan.col.number")) +
      "</th><th>" + esc(tr(type === "sale" ? "ketoan.field.customer" : "ketoan.field.vendor")) + "</th><th>" + esc(tr("ketoan.col.due")) +
      '</th><th class="kt-num">' + esc(tr("ketoan.col.total")) + '</th><th class="kt-num">' + esc(tr("ketoan.col.open")) +
      "</th><th>" + esc(tr("ketoan.col.status")) + "</th><th></th></tr></thead>" +
      "<tbody>" + body + "</tbody></table></div>";
  }
  function viewSales() { return viewDocs("sale"); }
  function viewBills() { return viewDocs("bill"); }

  function viewContacts() {
    var q = S.q.trim().toLowerCase();
    var list = contacts().filter(function (c) {
      return !q || (c.name + " " + (c.phone || "") + " " + (c.email || "")).toLowerCase().indexOf(q) !== -1;
    }).sort(function (a, b) { return String(a.name).localeCompare(String(b.name), "vi"); });
    var body = list.length ? list.map(function (c) {
      var open = openFor(c.id, c.kind === "customer" ? "sale" : "bill");
      return '<tr class="kt-row" data-act="edit-contact" data-id="' + esc(c.id) + '">' +
        "<td>" + esc(c.name) + "</td><td>" + esc(tr("ketoan.contact." + c.kind)) + "</td><td>" + esc(c.phone || "") +
        "</td><td>" + esc(c.email || "") + '</td><td class="kt-num">' + z(open) + '</td><td class="kt-act">' +
        '<button class="kt-link" data-act="delete-contact" data-id="' + esc(c.id) + '">' + esc(tr("ketoan.act.delete")) + "</button></td></tr>";
    }).join("") : emptyRow(6, q ? "ketoan.empty.search" : "ketoan.empty.contacts");
    return searchBar("ketoan.search.contacts", '<span class="kt-count">' + esc(tr("ketoan.count.contacts", { n: list.length })) + "</span>") +
      '<div class="kt-tbl-wrap"><table class="kt-tbl"><thead><tr><th>' + esc(tr("ketoan.col.name")) + "</th><th>" + esc(tr("ketoan.col.kind_contact")) +
      "</th><th>" + esc(tr("ketoan.field.phone")) + "</th><th>" + esc(tr("ketoan.field.email")) + '</th><th class="kt-num">' +
      esc(tr("ketoan.col.open")) + '</th><th></th></tr></thead><tbody>' + body + "</tbody></table></div>";
  }

  function viewTransfers() {
    var list = store().transfers.slice().sort(byDateDesc);
    var body = list.length ? list.map(function (t) {
      return "<tr><td>" + esc(t.date) + "</td><td>" + esc(accName(t.from)) + "</td><td>" + esc(accName(t.to)) +
        '</td><td class="kt-num">' + money(t.amount) + "</td><td>" + esc(t.note || "") + '</td><td class="kt-act">' +
        '<button class="kt-link" data-act="delete-transfer" data-id="' + esc(t.id) + '">' + esc(tr("ketoan.act.delete")) + "</button></td></tr>";
    }).join("") : emptyRow(6, "ketoan.empty.transfers");
    return '<div class="kt-tbl-wrap"><table class="kt-tbl"><thead><tr><th>' + esc(tr("ketoan.col.date")) + "</th><th>" +
      esc(tr("ketoan.field.from")) + "</th><th>" + esc(tr("ketoan.field.to")) + '</th><th class="kt-num">' +
      esc(tr("ketoan.col.amount")) + "</th><th>" + esc(tr("ketoan.col.note")) + "</th><th></th></tr></thead>" +
      "<tbody>" + body + "</tbody></table></div>";
  }

  function agingTable(title, a) {
    var head = '<tr><th>' + esc(tr("ketoan.col.name")) + "</th>" + D.BUCKETS.map(function (b) {
      return '<th class="kt-num">' + esc(tr("ketoan.bucket." + b)) + "</th>";
    }).join("") + '<th class="kt-num">' + esc(tr("ketoan.col.total")) + "</th></tr>";
    var rows = a.rows.length ? a.rows.map(function (r) {
      return "<tr><td>" + esc(r.name) + "</td>" + D.BUCKETS.map(function (b) {
        return '<td class="kt-num">' + z(r[b]) + "</td>";
      }).join("") + '<td class="kt-num">' + money(r.total) + "</td></tr>";
    }).join("") : emptyRow(6, "ketoan.empty.aging");
    var foot = a.rows.length ? "<tfoot><tr><th>" + esc(tr("ketoan.ledger.total")) + "</th>" + D.BUCKETS.map(function (b) {
      return '<th class="kt-num">' + z(a.totals[b]) + "</th>";
    }).join("") + '<th class="kt-num">' + money(a.totals.total) + "</th></tr></tfoot>" : "";
    return '<div class="kt-sec"><h3>' + esc(title) + '</h3><div class="kt-tbl-wrap"><table class="kt-tbl"><thead>' + head +
      "</thead><tbody>" + rows + "</tbody>" + foot + "</table></div></div>";
  }

  function viewReports() {
    var from = S.from || yearStart(), to = S.to || isoToday();
    var pl = D.profitLoss(vouchers(), from, to);
    var unit = " " + tr("ketoan.unit");
    var cards = [
      card(tr("ketoan.card.revenue"), money(pl.revenue) + unit),
      card(tr("ketoan.card.expense"), money(pl.expense) + unit),
      card(tr("ketoan.card.profit"), money(pl.profit) + unit, pl.profit < 0 ? "is-bad" : "is-good"),
    ].join("");
    var plRows = pl.rows.filter(function (r) { return r.amount !== 0; }).map(function (r) {
      return "<tr><td>" + r.code + "</td><td>" + esc(accName(r.code)) + '</td><td class="kt-num">' + money(r.amount) + "</td></tr>";
    }).join("") || emptyRow(3, "ketoan.empty.pl");
    var range = '<div class="kt-bar"><label>' + esc(tr("ketoan.field.from")) + ' <input class="kt-in" type="date" data-rep="from" value="' +
      esc(from) + '"></label><label>' + esc(tr("ketoan.field.to")) + ' <input class="kt-in" type="date" data-rep="to" value="' +
      esc(to) + '"></label></div>';
    var rec = D.aging(store().docs, contacts(), "sale", to);
    var pay = D.aging(store().docs, contacts(), "bill", to);
    return range + '<div class="kt-cards">' + cards + '</div>' +
      '<div class="kt-sec"><h3>' + esc(tr("ketoan.rep.pl")) + '</h3><div class="kt-tbl-wrap"><table class="kt-tbl"><thead><tr><th>TK</th><th>' +
      esc(tr("ketoan.col.name")) + '</th><th class="kt-num">' + esc(tr("ketoan.col.amount")) + "</th></tr></thead><tbody>" + plRows +
      "</tbody></table></div></div>" +
      agingTable(tr("ketoan.rep.receivable"), rec) + agingTable(tr("ketoan.rep.payable"), pay);
  }

  function viewLedger() {
    var code = S.ledger, g = ledger(vouchers(), code);
    var pick = '<select class="kt-in kt-pick" data-ledger>' + ACCOUNTS.map(function (x) {
      return '<option value="' + x.code + '"' + (x.code === code ? " selected" : "") + ">" + x.code + " - " + esc(accName(x.code)) + "</option>";
    }).join("") + "</select>";
    var side = function (bal) { return tr(bal < 0 ? "ketoan.side.credit" : "ketoan.side.debit"); };
    var rows = g.rows.length ? g.rows.map(function (r) {
      return "<tr><td>" + esc(r.date) + "</td><td>" + esc(r.number) + "</td><td>" + esc(r.description) +
        '</td><td class="kt-num">' + z(r.debit) + '</td><td class="kt-num">' + z(r.credit) +
        '</td><td class="kt-num">' + money(Math.abs(r.balance)) + " " + esc(side(r.balance)) + "</td></tr>";
    }).join("") : emptyRow(6, "ketoan.empty.ledger");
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
    var rows = tb.rows.length ? tb.rows.map(function (r) {
      return "<tr><td>" + r.code + "</td><td>" + esc(accName(r.code)) + '</td><td class="kt-num">' + z(r.debit) +
        '</td><td class="kt-num">' + z(r.credit) + '</td><td class="kt-num">' + z(r.closeDebit) +
        '</td><td class="kt-num">' + z(r.closeCredit) + "</td></tr>";
    }).join("") : emptyRow(6, "ketoan.empty.trial");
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
    return searchBar("ketoan.search.accounts", '<span class="kt-count">' + esc(tr("ketoan.count.accounts", { n: list.length })) + "</span>") +
      '<div class="kt-tbl-wrap"><table class="kt-tbl"><thead><tr><th>' + esc(tr("ketoan.col.code")) + "</th><th>" + esc(tr("ketoan.col.name")) +
      "</th><th>" + esc(tr("ketoan.col.kind")) + '</th><th class="kt-num">' + esc(tr("ketoan.col.used")) + "</th></tr></thead>" +
      "<tbody>" + rows + "</tbody></table></div>";
  }

  var VIEW_FN = {
    overview: viewOverview, contacts: viewContacts, sales: viewSales, bills: viewBills, transfers: viewTransfers,
    reports: viewReports, vouchers: viewVouchers, ledger: viewLedger, trial: viewTrial, accounts: viewAccounts,
  };

  // ---------- modal ----------
  var ERR_KEY = {
    date: "ketoan.err.date",
    description: "ketoan.err.description",
    lines: "ketoan.err.lines",
    balance: "ketoan.err.balance",
  };
  function errVoucher(code) {
    var m = /^(account|amount|side):(\d+)$/.exec(code);
    if (!m) return ERR_KEY[code] ? tr(ERR_KEY[code]) : code;
    var i = Number(m[2]) + 1;
    return tr("ketoan.err." + m[1], { i: i });
  }
  function errDoc(code) {
    var m = /^line:(\d+):(\w+)$/.exec(code);
    if (m) return tr("ketoan.err.line." + m[2], { i: Number(m[1]) + 1 });
    return tr("ketoan.err.doc." + code);
  }
  function errPay(code) { return tr("ketoan.err.pay." + code); }
  function errTransfer(code) { return tr("ketoan.err.tr." + code); }
  function errContact(code) { return tr("ketoan.err.contact." + code); }

  function docPayload() {
    return { type: M.vals.type, number: M.vals.number, date: M.vals.date, due: M.vals.due,
      contactId: M.vals.contactId, note: M.vals.note, lines: cleanDocLines(M.lines) };
  }

  function openVoucher(id) {
    if (id) {
      var v = findIn(vouchers(), id);
      if (!v || v.src) return draw();
      M = { kind: "voucher", id: v.id, tried: false, lines: v.lines.map(function (l) { return { account: l.account, debit: l.debit, credit: l.credit }; }),
        vals: { prefix: String(v.number).split("-")[0] || "KT", number: v.number, date: v.date, description: v.description } };
    } else {
      M = { kind: "voucher", id: null, tried: false, lines: [{ account: "", debit: 0, credit: 0 }, { account: "", debit: 0, credit: 0 }],
        vals: { prefix: "KT", number: nextNumber(vouchers(), "KT"), date: isoToday(), description: "" } };
    }
    drawModal();
  }
  function openDoc(id, type) {
    var d = id ? findIn(store().docs, id) : null;
    if (id && !d) return draw();
    var t = d ? d.type : type;
    M = { kind: "doc", id: d ? d.id : null, type: t, tried: false, readonly: !!d && d.state === "approved",
      vals: d ? { type: t, number: d.number, date: d.date, due: d.due, contactId: d.contactId, note: d.note || "" }
        : { type: t, number: "", date: isoToday(), due: isoToday(), contactId: "", note: "" },
      lines: d ? d.lines.map(function (l) { return { description: l.description, account: l.account, qty: l.qty, price: l.price, taxRate: l.taxRate }; })
        : [{ description: "", account: "", qty: 1, price: 0, taxRate: 0 }] };
    drawModal();
  }
  function openPayment(id) {
    var d = findIn(store().docs, id);
    if (!d || d.state !== "approved" || D.openOf(d) <= 0) return draw();
    M = { kind: "payment", id: id, tried: false, vals: { date: isoToday(), account: "112", amount: String(D.openOf(d)) } };
    drawModal();
  }
  function openTransfer() {
    M = { kind: "transfer", id: null, tried: false, vals: { date: isoToday(), from: "111", to: "112", amount: "", note: "" } };
    drawModal();
  }
  function openContact(id) {
    var c = id ? findIn(contacts(), id) : null;
    if (id && !c) return draw();
    M = { kind: "contact", id: c ? c.id : null, tried: false, locked: !!c && docsUsing(c.id),
      vals: c ? { kind: c.kind, name: c.name, phone: c.phone || "", email: c.email || "", address: c.address || "" }
        : { kind: "customer", name: "", phone: "", email: "", address: "" } };
    drawModal();
  }
  function closeModal() { M = null; draw(); }

  function accountSelect(name, selected, extra) {
    return '<select class="kt-in" data-line="' + name + '"' + (extra || "") + '><option value="">' + esc(tr("ketoan.field.pick_account")) + "</option>" +
      ACCOUNTS.map(function (a) {
        return '<option value="' + a.code + '"' + (String(selected) === a.code ? " selected" : "") + ">" +
          a.code + " - " + esc(accName(a.code)) + "</option>";
      }).join("") + "</select>";
  }
  function docAccountSelect(selected, i, ro, isSale) {
    var codes = isSale ? D.SALE_ACCOUNTS : D.BILL_ACCOUNTS;
    return '<select class="kt-in" data-line="account" data-i="' + i + '"' + (ro ? " disabled" : "") + '><option value="">' +
      esc(tr("ketoan.field.pick_account")) + "</option>" + codes.map(function (c) {
        return '<option value="' + c + '"' + (String(selected) === c ? " selected" : "") + ">" + c + " - " + esc(accName(c)) + "</option>";
      }).join("") + "</select>";
  }
  function taxSelect(rate, i, ro) {
    return '<select class="kt-in" data-line="taxRate" data-i="' + i + '"' + (ro ? " disabled" : "") + ">" + D.TAX_RATES.map(function (r) {
      return '<option value="' + r + '"' + (num(rate) === r ? " selected" : "") + ">" + r + "%</option>";
    }).join("") + "</select>";
  }

  function bodyVoucher() {
    var prefixOpts = PREFIX.map(function (p) {
      return '<option value="' + p.code + '"' + (p.code === M.vals.prefix ? " selected" : "") + ">" + esc(tr(p.label)) + "</option>";
    }).join("");
    var lines = M.lines.map(function (l, i) {
      return '<tr><td class="kt-idx">' + (i + 1) + "</td><td>" + accountSelect("account", l.account, ' data-i="' + i + '"') + "</td>" +
        '<td><input class="kt-in kt-num-in" inputmode="numeric" data-line="debit" data-i="' + i + '" value="' + (l.debit || "") + '"></td>' +
        '<td><input class="kt-in kt-num-in" inputmode="numeric" data-line="credit" data-i="' + i + '" value="' + (l.credit || "") + '"></td>' +
        '<td><button class="kt-link" data-act="line-del" data-i="' + i + '"' + (M.lines.length <= 2 ? " disabled" : "") + ">" +
        esc(tr("ketoan.act.remove")) + "</button></td></tr>";
    }).join("");
    return '<div class="kt-form">' +
      '<label>' + esc(tr("ketoan.field.type")) + '<select class="kt-in" data-f="prefix"' + (M.id ? " disabled" : "") + ">" + prefixOpts + "</select></label>" +
      '<label>' + esc(tr("ketoan.col.number")) + '<input class="kt-in" data-f="number" value="' + esc(M.vals.number) + '"></label>' +
      '<label>' + esc(tr("ketoan.col.date")) + '<input class="kt-in" type="date" data-f="date" value="' + esc(M.vals.date) + '"></label>' +
      '<label class="kt-wide">' + esc(tr("ketoan.col.desc")) + '<input class="kt-in" data-f="description" maxlength="240" value="' + esc(M.vals.description) + '"></label>' +
      "</div>" +
      '<div class="kt-tbl-wrap kt-lines"><table class="kt-tbl"><thead><tr><th>#</th><th>' + esc(tr("ketoan.col.accounts")) + "</th><th>" +
      esc(tr("ketoan.col.debit")) + "</th><th>" + esc(tr("ketoan.col.credit")) + "</th><th></th></tr></thead><tbody>" +
      lines + "</tbody></table></div>" +
      '<div class="kt-foot"><button class="kt-btn ghost" data-act="line-add">' + esc(tr("ketoan.act.add_line")) + "</button>" +
      '<div class="kt-sums">' + esc(tr("ketoan.sum.debit")) + ' <b data-sum="dr">' + money(sumM("debit")) + '</b> · ' + esc(tr("ketoan.sum.credit")) +
      ' <b data-sum="cr">' + money(sumM("credit")) + "</b></div>" +
      '<span class="kt-status" data-status></span></div>' +
      '<div class="kt-errs" data-errs>' + modalErrors() + "</div>";
  }

  function bodyDoc() {
    var ro = M.readonly, isSale = M.type === "sale", dis = ro ? " disabled" : "";
    var cs = contacts().filter(function (c) { return c.kind === (isSale ? "customer" : "vendor"); });
    var copts = '<option value="">' + esc(tr("ketoan.field.pick_contact")) + "</option>" + cs.map(function (c) {
      return '<option value="' + esc(c.id) + '"' + (M.vals.contactId === c.id ? " selected" : "") + ">" + esc(c.name) + "</option>";
    }).join("");
    var head = '<div class="kt-form">' +
      '<label>' + esc(tr("ketoan.col.number")) + '<input class="kt-in" data-f="number" value="' + esc(M.vals.number) + '"' + dis + "></label>" +
      '<label>' + esc(tr("ketoan.col.date")) + '<input class="kt-in" type="date" data-f="date" value="' + esc(M.vals.date) + '"' + dis + "></label>" +
      '<label>' + esc(tr("ketoan.col.due")) + '<input class="kt-in" type="date" data-f="due" value="' + esc(M.vals.due) + '"' + dis + "></label>" +
      '<label>' + esc(tr(isSale ? "ketoan.field.customer" : "ketoan.field.vendor")) + '<select class="kt-in" data-f="contactId"' + dis + ">" + copts + "</select></label>" +
      '<label class="kt-wide">' + esc(tr("ketoan.col.note")) + '<input class="kt-in" data-f="note" maxlength="240" value="' + esc(M.vals.note) + '"' + dis + "></label>" +
      "</div>";
    var rows = M.lines.map(function (l, i) {
      var amt = D.lineAmounts({ qty: num(l.qty), price: num(l.price), taxRate: num(l.taxRate) }).total;
      return '<tr><td class="kt-idx">' + (i + 1) + '</td><td><input class="kt-in" data-line="description" data-i="' + i + '" maxlength="200" value="' +
        esc(l.description) + '"' + dis + "></td><td>" + docAccountSelect(l.account, i, ro, isSale) + "</td>" +
        '<td><input class="kt-in kt-num-in" inputmode="numeric" data-line="qty" data-i="' + i + '" value="' + (l.qty || "") + '"' + dis + "></td>" +
        '<td><input class="kt-in kt-num-in" inputmode="numeric" data-line="price" data-i="' + i + '" value="' + (l.price || "") + '"' + dis + "></td>" +
        "<td>" + taxSelect(l.taxRate, i, ro) + '</td><td class="kt-num" data-amt="' + i + '">' + money(amt) + "</td><td>" +
        (ro ? "" : '<button class="kt-link" data-act="line-del" data-i="' + i + '"' + (M.lines.length <= 1 ? " disabled" : "") + ">" +
        esc(tr("ketoan.act.remove")) + "</button>") + "</td></tr>";
    }).join("");
    var totals = D.docTotals({ lines: cleanDocLines(M.lines) });
    var table = '<div class="kt-tbl-wrap kt-lines"><table class="kt-tbl"><thead><tr><th>#</th><th>' + esc(tr("ketoan.col.desc")) + "</th><th>" +
      esc(tr("ketoan.col.accounts")) + "</th><th>" + esc(tr("ketoan.col.qty")) + "</th><th>" + esc(tr("ketoan.col.price")) + "</th><th>" +
      esc(tr("ketoan.col.tax")) + '</th><th class="kt-num">' + esc(tr("ketoan.col.amount")) + "</th><th></th></tr></thead><tbody>" +
      rows + "</tbody></table></div>";
    var foot = '<div class="kt-foot">' + (ro ? "" : '<button class="kt-btn ghost" data-act="line-add">' + esc(tr("ketoan.act.add_line")) + "</button>") +
      '<div class="kt-sums">' + esc(tr("ketoan.sum.net")) + ' <b data-sum="net">' + money(totals.net) + "</b> · " + esc(tr("ketoan.sum.tax")) +
      ' <b data-sum="tax">' + money(totals.tax) + "</b> · " + esc(tr("ketoan.sum.total")) + ' <b data-sum="total">' + money(totals.total) + "</b></div></div>";
    var pays = "";
    if (ro && (M.payments || []).length) {
      pays = '<div class="kt-sec"><h3>' + esc(tr("ketoan.pay.list")) + '</h3><div class="kt-tbl-wrap"><table class="kt-tbl"><thead><tr><th>' +
        esc(tr("ketoan.col.date")) + "</th><th>" + esc(tr("ketoan.field.account")) + '</th><th class="kt-num">' + esc(tr("ketoan.col.amount")) +
        "</th><th></th></tr></thead><tbody>" + M.payments.map(function (p) {
          return "<tr><td>" + esc(p.date) + "</td><td>" + esc(accName(p.account)) + '</td><td class="kt-num">' + money(p.amount) +
            '</td><td class="kt-act"><button class="kt-link" data-act="pay-del" data-id="' + esc(p.id) + '" data-doc="' + esc(M.id) + '">' +
            esc(tr("ketoan.act.delete")) + "</button></td></tr>";
        }).join("") + "</tbody></table></div></div>";
    }
    return head + table + foot + '<div class="kt-errs" data-errs>' + modalErrors() + "</div>" + pays;
  }

  function bodyPayment() {
    var d = findIn(store().docs, M.id), open = d ? D.openOf(d) : 0;
    var cash = D.CASH_ACCOUNTS.map(function (c) {
      return '<option value="' + c + '"' + (M.vals.account === c ? " selected" : "") + ">" + c + " - " + esc(accName(c)) + "</option>";
    }).join("");
    return '<div class="kt-form">' +
      '<label class="kt-wide">' + esc(tr("ketoan.field.doc")) + '<input class="kt-in" value="' + esc(d ? d.number + " - " + contactName(d.contactId) : "") + '" disabled></label>' +
      '<label>' + esc(tr("ketoan.col.date")) + '<input class="kt-in" type="date" data-f="date" value="' + esc(M.vals.date) + '"></label>' +
      '<label>' + esc(tr("ketoan.field.account")) + '<select class="kt-in" data-f="account">' + cash + "</select></label>" +
      '<label>' + esc(tr("ketoan.col.amount")) + '<input class="kt-in kt-num-in" inputmode="numeric" data-f="amount" value="' + esc(M.vals.amount) + '"></label>' +
      "</div>" +
      '<p class="kt-count">' + esc(tr("ketoan.pay.open", { n: money(open) })) + "</p>" +
      '<div class="kt-errs" data-errs>' + modalErrors() + "</div>";
  }

  function bodyTransfer() {
    var cash = function (name) {
      return '<select class="kt-in" data-f="' + name + '">' + D.CASH_ACCOUNTS.map(function (c) {
        return '<option value="' + c + '"' + (M.vals[name] === c ? " selected" : "") + ">" + c + " - " + esc(accName(c)) + "</option>";
      }).join("") + "</select>";
    };
    return '<div class="kt-form">' +
      '<label>' + esc(tr("ketoan.col.date")) + '<input class="kt-in" type="date" data-f="date" value="' + esc(M.vals.date) + '"></label>' +
      '<label>' + esc(tr("ketoan.field.from")) + cash("from") + "</label>" +
      '<label>' + esc(tr("ketoan.field.to")) + cash("to") + "</label>" +
      '<label>' + esc(tr("ketoan.col.amount")) + '<input class="kt-in kt-num-in" inputmode="numeric" data-f="amount" value="' + esc(M.vals.amount) + '"></label>' +
      '<label class="kt-wide">' + esc(tr("ketoan.col.note")) + '<input class="kt-in" data-f="note" maxlength="240" value="' + esc(M.vals.note) + '"></label>' +
      "</div>" + '<div class="kt-errs" data-errs>' + modalErrors() + "</div>";
  }

  function bodyContact() {
    var kinds = ["customer", "vendor"].map(function (k) {
      return '<option value="' + k + '"' + (M.vals.kind === k ? " selected" : "") + ">" + esc(tr("ketoan.contact." + k)) + "</option>";
    }).join("");
    return '<div class="kt-form">' +
      '<label>' + esc(tr("ketoan.field.contact_kind")) + '<select class="kt-in" data-f="kind"' + (M.locked ? " disabled" : "") + ">" + kinds + "</select></label>" +
      '<label>' + esc(tr("ketoan.col.name")) + '<input class="kt-in" data-f="name" maxlength="160" value="' + esc(M.vals.name) + '"></label>' +
      '<label>' + esc(tr("ketoan.field.phone")) + '<input class="kt-in" data-f="phone" maxlength="40" value="' + esc(M.vals.phone) + '"></label>' +
      '<label>' + esc(tr("ketoan.field.email")) + '<input class="kt-in" data-f="email" maxlength="160" value="' + esc(M.vals.email) + '"></label>' +
      '<label class="kt-wide">' + esc(tr("ketoan.field.address")) + '<input class="kt-in" data-f="address" maxlength="240" value="' + esc(M.vals.address) + '"></label>' +
      "</div>" + '<div class="kt-errs" data-errs>' + modalErrors() + "</div>";
  }

  function modalTitle() {
    if (M.kind === "voucher") return M.id ? tr("ketoan.modal.edit", { n: M.vals.number }) : tr("ketoan.modal.new");
    if (M.kind === "doc") {
      var k = M.type === "sale" ? "sale" : "bill";
      if (M.readonly) return tr("ketoan.modal.view_" + k, { n: M.vals.number });
      return M.id ? tr("ketoan.modal.edit_" + k, { n: M.vals.number }) : tr("ketoan.modal.new_" + k);
    }
    if (M.kind === "payment") return tr("ketoan.modal.pay");
    if (M.kind === "transfer") return tr("ketoan.modal.transfer");
    return M.id ? tr("ketoan.modal.edit_contact") : tr("ketoan.modal.new_contact");
  }
  function modalBody() {
    switch (M.kind) {
      case "voucher": return bodyVoucher();
      case "doc": return bodyDoc();
      case "payment": return bodyPayment();
      case "transfer": return bodyTransfer();
      default: return bodyContact();
    }
  }
  function modalFooter() {
    var cancel = '<button class="kt-btn ghost" data-act="close">' + esc(tr("ketoan.act.cancel")) + "</button>";
    var save = '<button class="kt-btn" data-act="save">' + esc(tr("ketoan.act.save")) + "</button>";
    if (M.kind === "doc" && M.readonly) {
      var d = findIn(store().docs, M.id), extra = "";
      if (d && D.openOf(d) > 0) extra += '<button class="kt-btn ghost" data-act="pay" data-id="' + esc(M.id) + '">' + esc(tr("ketoan.act.pay")) + "</button>";
      if (d && !(d.payments || []).length) extra += '<button class="kt-btn ghost" data-act="revert" data-id="' + esc(M.id) + '">' + esc(tr("ketoan.act.revert")) + "</button>";
      return extra + '<button class="kt-btn ghost" data-act="close">' + esc(tr("ketoan.act.close_doc")) + "</button>";
    }
    if (M.kind === "doc") {
      return cancel + '<button class="kt-btn ghost" data-act="save">' + esc(tr("ketoan.act.save_draft")) + '</button><button class="kt-btn" data-act="save-approve">' +
        esc(tr("ketoan.act.save_approve")) + "</button>";
    }
    return cancel + save;
  }

  function drawModal() {
    if (!root) return;
    var ex = root.querySelector(".kt-modal-bg");
    if (ex) ex.remove();
    if (!M) return;
    var title = modalTitle();
    var html = '<div class="kt-modal-bg" data-act="close-bg"><div class="kt-modal" role="dialog" aria-modal="true" aria-label="' + esc(title) + '">' +
      '<div class="kt-modal-h"><h3>' + esc(title) + '</h3><button class="kt-x" data-act="close" aria-label="' + esc(tr("ketoan.act.close")) + '">×</button></div>' +
      modalBody() + '<div class="kt-modal-f">' + modalFooter() + "</div></div></div>";
    root.insertAdjacentHTML("beforeend", html);
    refreshStatus();
  }

  function sumM(k) { return M.lines.reduce(function (a, l) { return a + num(l[k]); }, 0); }

  // Errors are shown only after a save attempt (M.tried).
  function modalErrors() {
    if (!M || !M.tried) return "";
    var list = [];
    if (M.kind === "voucher") {
      list = validateVoucher({ date: M.vals.date, description: M.vals.description, lines: cleanLines(M.lines) }).errors.map(errVoucher);
    } else if (M.kind === "doc") {
      list = D.validateDoc(docPayload(), contacts()).errors.map(errDoc);
    } else if (M.kind === "payment") {
      var d = findIn(store().docs, M.id);
      if (d) list = D.validatePayment(d, { date: M.vals.date, account: M.vals.account, amount: intOf(M.vals.amount) }, D.openOf(d)).errors.map(errPay);
    } else if (M.kind === "transfer") {
      list = D.validateTransfer({ date: M.vals.date, from: M.vals.from, to: M.vals.to, amount: intOf(M.vals.amount) }).errors.map(errTransfer);
    } else {
      list = D.validateContact({ kind: M.vals.kind, name: M.vals.name, email: M.vals.email }).errors.map(errContact);
    }
    if (!list.length) return "";
    return "<ul>" + list.map(function (e) { return "<li>" + esc(e) + "</li>"; }).join("") + "</ul>";
  }

  function refreshStatus() {
    if (!root || !M) return;
    if (M.kind === "doc") {
      var t = D.docTotals({ lines: cleanDocLines(M.lines) });
      var set = function (k, v) { var el = root.querySelector('[data-sum="' + k + '"]'); if (el) el.textContent = money(v); };
      set("net", t.net); set("tax", t.tax); set("total", t.total);
      return;
    }
    if (M.kind !== "voucher") return;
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

  // ---------- save (one per modal kind) ----------
  function saveModal(approveAfter) {
    M.tried = true;
    if (M.kind === "voucher") return saveVoucher();
    if (M.kind === "doc") return saveDoc(approveAfter);
    if (M.kind === "payment") return savePayment();
    if (M.kind === "transfer") return saveTransfer();
    return saveContact();
  }
  function saveVoucher() {
    var clean = cleanLines(M.lines);
    var header = { date: M.vals.date, description: M.vals.description, lines: clean };
    if (!validateVoucher(header).ok) return drawModal();
    var s = store(), number = String(M.vals.number || "").trim() || nextNumber(s.vouchers, M.vals.prefix);
    var v = { id: M.id || uid(), number: number, date: M.vals.date, description: String(M.vals.description).trim(), lines: clean };
    if (M.id) s.vouchers = s.vouchers.map(function (x) { return x.id === M.id ? v : x; });
    else s.vouchers.push(v);
    M = null;
    saveOrFail(tr("ketoan.notice.saved", { n: number }));
    draw();
  }
  function saveDoc(approveAfter) {
    var check = D.validateDoc(docPayload(), contacts());
    if (!check.ok) return drawModal();
    var s = store(), d = M.id ? findIn(s.docs, M.id) : null;
    if (!d) {
      d = { id: uid(), type: M.type, number: "", state: "draft", payments: [] };
      s.docs.push(d);
    }
    d.number = String(M.vals.number || "").trim() || D.nextDocNumber(docsOf(M.type), docPrefix(M.type));
    d.date = M.vals.date;
    d.due = M.vals.due;
    d.contactId = M.vals.contactId;
    d.note = String(M.vals.note || "").trim();
    d.lines = cleanDocLines(M.lines);
    M = null;
    if (approveAfter) return approveDoc(d.id);
    saveOrFail(tr("ketoan.notice.doc_saved", { n: d.number }));
    draw();
  }
  function savePayment() {
    var d = findIn(store().docs, M.id);
    if (!d) return closeModal();
    var pay = { date: M.vals.date, account: M.vals.account, amount: intOf(M.vals.amount) };
    if (!D.validatePayment(d, pay, D.openOf(d)).ok) return drawModal();
    var v = postVoucher(pay.date, tr("ketoan.post.pay", { n: d.number, c: contactName(d.contactId) }), D.paymentLines(d, pay), { kind: "payment", id: d.id });
    if (!v) return drawModal();
    d.payments = (d.payments || []).concat([{ id: uid(), date: pay.date, account: pay.account, amount: pay.amount, voucherId: v.id }]);
    M = null;
    saveOrFail(tr("ketoan.notice.paid", { n: d.number }));
    draw();
  }
  function saveTransfer() {
    var t = { date: M.vals.date, from: M.vals.from, to: M.vals.to, amount: intOf(M.vals.amount) };
    if (!D.validateTransfer(t).ok) return drawModal();
    var tx = { id: uid(), date: t.date, from: t.from, to: t.to, amount: t.amount, note: String(M.vals.note || "").trim() };
    var text = tx.note || tr("ketoan.post.transfer", { from: accName(t.from), to: accName(t.to) });
    var v = postVoucher(t.date, text, D.transferLines(t), { kind: "transfer", id: tx.id });
    if (!v) return drawModal();
    tx.voucherId = v.id;
    store().transfers.push(tx);
    M = null;
    saveOrFail(tr("ketoan.notice.transferred"));
    draw();
  }
  function saveContact() {
    var v = M.vals;
    if (!D.validateContact({ kind: v.kind, name: v.name, email: v.email }).ok) return drawModal();
    var s = store(), c = M.id ? findIn(s.contacts, M.id) : null;
    if (!c) { c = { id: uid() }; s.contacts.push(c); }
    if (!docsUsing(c.id)) c.kind = v.kind;
    c.name = String(v.name).trim();
    c.phone = String(v.phone || "").trim();
    c.email = String(v.email || "").trim();
    c.address = String(v.address || "").trim();
    M = null;
    saveOrFail(tr("ketoan.notice.contact_saved", { n: c.name }));
    draw();
  }

  // ---------- input inside the modal ----------
  function voucherLineInput(el, i, k, line) {
    if (k === "account") { line.account = el.value; return refreshStatus(); }
    var n = intOf(el.value);
    line[k] = n;
    el.value = n ? String(n) : "";
    var other = k === "debit" ? "credit" : "debit";
    if (n) {
      line[other] = 0;
      var twin = root.querySelector('[data-line="' + other + '"][data-i="' + i + '"]');
      if (twin) twin.value = "";
    }
    refreshStatus();
  }
  function docLineInput(el, i, k, line) {
    if (k === "qty" || k === "price") { line[k] = intOf(el.value); el.value = line[k] ? String(line[k]) : ""; }
    else if (k === "taxRate") line.taxRate = num(el.value);
    else line[k] = el.value;
    var amt = root.querySelector('[data-amt="' + i + '"]');
    if (amt) amt.textContent = money(D.lineAmounts({ qty: num(line.qty), price: num(line.price), taxRate: num(line.taxRate) }).total);
    refreshStatus();
  }

  function removeDocPayment(el) { return removePayment(el.getAttribute("data-doc"), el.getAttribute("data-id")); }

  function openTasks() {
    try { localStorage.setItem("javis.nv.acc.pending", "acc:all"); } catch (e) {}
    if (window.JavisNav && window.JavisNav.go) window.JavisNav.go("tasks");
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
    var s = store();
    var text = JSON.stringify({ app: "namanh-ketoan", version: 2, exported: new Date().toISOString(),
      vouchers: s.vouchers, contacts: s.contacts, docs: s.docs, transfers: s.transfers }, null, 2);
    download("ketoan-sao-luu-" + isoToday() + ".json", "application/json", text);
  }
  function mergeById(current, incoming) {
    var byId = {};
    current.forEach(function (x) { byId[x.id] = x; });
    (Array.isArray(incoming) ? incoming : []).forEach(function (x) { if (x && x.id) byId[x.id] = x; });
    return Object.keys(byId).map(function (k) { return byId[k]; });
  }
  function importText(text) {
    var r = mergeImport(vouchers(), text);
    if (r.error) return r;
    var data = JSON.parse(text), s = store();
    s.vouchers = r.vouchers;
    s.contacts = mergeById(s.contacts, data.contacts);
    s.docs = mergeById(s.docs, data.docs);
    s.transfers = mergeById(s.transfers, data.transfers);
    return r;
  }
  function importPick() {
    var input = document.createElement("input");
    input.type = "file"; input.accept = "application/json,.json";
    input.onchange = function () {
      var f = input.files && input.files[0];
      if (!f) return;
      f.text().then(function (text) {
        var r = importText(text);
        if (r.error) { note(tr("ketoan.notice.badfile"), "bad"); return draw(); }
        if (!persist()) note(tr("ketoan.notice.savefail"), "bad");
        else if (r.skipped) note(tr("ketoan.notice.imported_skipped", { n: r.added, s: r.skipped }));
        else note(tr("ketoan.notice.imported", { n: r.added }));
        draw();
      });
    };
    input.click();
  }

  function removeVoucher(id) {
    var v = findIn(vouchers(), id);
    if (!v) return;
    if (v.src) { note(tr("ketoan.notice.locked"), "bad"); return draw(); }
    if (!window.confirm(tr("ketoan.confirm.delete", { n: v.number }))) return;
    dropVoucher(id);
    saveOrFail(tr("ketoan.notice.deleted", { n: v.number }));
    draw();
  }

  // ---------- frame ----------
  function layout() {
    var nav = NAV.map(function (id, i) {
      return (i === 6 ? '<span class="kt-sep"></span>' : "") + '<button class="kt-nav' + (S.view === id ? " on" : "") + '" data-nav="' + id + '">' +
        esc(tr("ketoan.nav." + id)) + "</button>";
    }).join("");
    var head = S.view in VIEW_FN ? S.view : "overview";
    var nb = NEW_ACT[head];
    return '<div class="kt-app">' +
      '<aside class="kt-side"><div class="kt-brand"><span class="kt-mark" aria-hidden="true">K</span>' +
      '<div><b>' + esc(tr("ketoan.brand.name")) + "</b><small>" + esc(tr("ketoan.brand.sub")) + "</small></div></div>" +
      '<nav class="kt-navs">' + nav + '<span class="kt-sep"></span>' +
      '<button class="kt-nav" data-act="tasks">' + esc(tr("ketoan.act.tasks")) + "</button></nav></aside>" +
      '<section class="kt-main">' +
      '<header class="kt-head"><div><h2>' + esc(tr("ketoan.nav." + head)) + "</h2><p>" + esc(tr("ketoan.sub." + head)) + "</p></div>" +
      '<div class="kt-actions">' +
      (nb ? '<button class="kt-btn" data-act="' + nb[0] + '">' + esc(tr(nb[1])) + "</button>" : "") +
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
    drawModal();
  }
  function redrawBody() {
    if (!root) return;
    var body = root.querySelector(".kt-body");
    if (body) body.innerHTML = (VIEW_FN[S.view] || viewOverview)();
  }

  function newAction(act) {
    switch (act) {
      case "new": return openVoucher(null);
      case "new-sale": return openDoc(null, "sale");
      case "new-bill": return openDoc(null, "bill");
      case "new-contact": return openContact(null);
      case "new-transfer": return openTransfer();
    }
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
    var id = b.dataset.id;
    switch (act) {
      case "new": case "new-sale": case "new-bill": case "new-contact": case "new-transfer":
        return newAction(act);
      case "edit": return openVoucher(id);
      case "delete": return removeVoucher(id);
      case "open-doc": return openDoc(id, null);
      case "approve": return approveDoc(id);
      case "revert": return revertDoc(id);
      case "delete-doc": return deleteDoc(id);
      case "pay": return openPayment(id);
      case "pay-del": return removeDocPayment(b);
      case "edit-contact": return openContact(id);
      case "delete-contact": return removeContact(id);
      case "delete-transfer": return removeTransfer(id);
      case "close": return closeModal();
      case "save": return saveModal(false);
      case "save-approve": return saveModal(true);
      case "line-add":
        if (M.kind === "doc") M.lines.push({ description: "", account: "", qty: 1, price: 0, taxRate: 0 });
        else M.lines.push({ account: "", debit: 0, credit: 0 });
        return drawModal();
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
    if (el.hasAttribute("data-rep")) { S[el.getAttribute("data-rep")] = el.value; return redrawBody(); }
    if (!M) return;
    if (el.hasAttribute("data-line")) {
      var i = Number(el.getAttribute("data-i")), k = el.getAttribute("data-line"), line = M.lines[i];
      if (!line) return;
      if (M.kind === "voucher") return voucherLineInput(el, i, k, line);
      if (M.kind === "doc") return docLineInput(el, i, k, line);
      return;
    }
    if (el.hasAttribute("data-f")) {
      var f = el.getAttribute("data-f");
      M.vals[f] = el.value;
      if (M.kind === "voucher" && f === "prefix") {
        if (!M.id) M.vals.number = nextNumber(vouchers(), M.vals.prefix);
        return drawModal();
      }
      if (M.kind === "doc") refreshStatus();
    }
  }

  function onKey(e) {
    if (e.key === "Escape" && M) closeModal();
  }

  var CLEANUP = null;
  function mount(el) {
    unmount();
    if (!el) return;
    D = window.JavisKetoanDocs || D;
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
    M = null;
  }

  window.JavisKetoan = { mount: mount, unmount: unmount, _model: MODEL };
})();
