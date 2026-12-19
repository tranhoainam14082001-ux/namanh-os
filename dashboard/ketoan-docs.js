/* ketoan-docs.js - contacts, sales and purchase documents, payments, transfers and reports of "General accounting".
 *
 * Pure model (no DOM), loaded before ketoan.js. Tested under node: tests/js/test_ketoan_docs_model.js.
 * A document that is approved posts vouchers into the same double-entry ledger that ketoan.js keeps, so the
 * posting rules for each document type live here, next to the amounts they use.
 *   sale (hoa don ban):     Dr 131 total / Cr revenue accounts (net) / Cr 333 tax
 *   bill (hoa don mua):     Dr cost or expense accounts (net) / Dr 133 tax / Cr 331 total
 *   receipt (thu tien):     Dr 111 or 112 / Cr 131
 *   payment (chi tien):     Dr 331 / Cr 111 or 112
 *   transfer (chuyen tien): Dr to-account / Cr from-account (111 or 112)
 */
(function () {
  "use strict";

  var TAX_RATES = [0, 5, 8, 10];
  var SALE_ACCOUNTS = ["511", "515", "711"];
  var BILL_ACCOUNTS = ["152", "153", "156", "641", "642"];
  var CASH_ACCOUNTS = ["111", "112"];
  var DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
  var EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

  function num(x) { var n = Number(x); return isFinite(n) ? n : 0; }
  function isDate(s) { return DATE_RE.test(String(s || "")); }
  function dayOf(s) { var p = String(s).split("-"); return Date.UTC(+p[0], +p[1] - 1, +p[2]) / 86400000; }
  function daysBetween(from, to) { return Math.round(dayOf(to) - dayOf(from)); }
  function isWhole(x) { return num(x) === Math.floor(num(x)); }

  function validateContact(c) {
    var errs = [];
    if (!String((c && c.name) || "").trim()) errs.push("name");
    if (!c || (c.kind !== "customer" && c.kind !== "vendor")) errs.push("kind");
    if (c && c.email && !EMAIL_RE.test(String(c.email))) errs.push("email");
    return { ok: errs.length === 0, errors: errs };
  }

  // One line of a document: quantity x unit price, then the tax rate on that net amount (rounded to whole dong).
  function lineAmounts(l) {
    var net = Math.round(num(l.qty) * num(l.price));
    var tax = Math.round(net * num(l.taxRate) / 100);
    return { net: net, tax: tax, total: net + tax };
  }
  function docTotals(doc) {
    var t = { net: 0, tax: 0, total: 0 };
    (doc.lines || []).forEach(function (l) {
      var a = lineAmounts(l);
      t.net += a.net; t.tax += a.tax; t.total += a.total;
    });
    return t;
  }

  function validateDoc(doc, contacts) {
    var errs = [], sale = doc && doc.type === "sale";
    if (!sale && (!doc || doc.type !== "bill")) errs.push("type");
    if (!isDate(doc && doc.date)) errs.push("date");
    if (!isDate(doc && doc.due) || (isDate(doc && doc.date) && doc.due < doc.date)) errs.push("due");
    var c = (contacts || []).filter(function (x) { return doc && x.id === doc.contactId; })[0];
    if (!c || c.kind !== (sale ? "customer" : "vendor")) errs.push("contact");
    var lines = doc && Array.isArray(doc.lines) ? doc.lines : [];
    if (!lines.length) errs.push("lines");
    var allowed = sale ? SALE_ACCOUNTS : BILL_ACCOUNTS;
    lines.forEach(function (l, i) {
      if (!String(l.description || "").trim()) errs.push("line:" + i + ":description");
      if (allowed.indexOf(String(l.account)) === -1) errs.push("line:" + i + ":account");
      if (!(num(l.qty) > 0) || !isWhole(l.qty)) errs.push("line:" + i + ":qty");
      if (num(l.price) < 0 || !isWhole(l.price)) errs.push("line:" + i + ":price");
      if (TAX_RATES.indexOf(num(l.taxRate)) === -1) errs.push("line:" + i + ":rate");
    });
    if (lines.length && docTotals({ lines: lines }).total <= 0) errs.push("total");
    return { ok: errs.length === 0, errors: errs };
  }

  // Voucher lines a document posts when it is approved. Zero lines are dropped; the result always balances.
  function postingLines(doc) {
    var t = docTotals(doc), byAcc = {}, out = [];
    (doc.lines || []).forEach(function (l) {
      var k = String(l.account);
      byAcc[k] = (byAcc[k] || 0) + lineAmounts(l).net;
    });
    var keys = Object.keys(byAcc);
    if (doc.type === "sale") {
      out.push({ account: "131", debit: t.total, credit: 0 });
      keys.forEach(function (k) { out.push({ account: k, debit: 0, credit: byAcc[k] }); });
      out.push({ account: "333", debit: 0, credit: t.tax });
    } else {
      keys.forEach(function (k) { out.push({ account: k, debit: byAcc[k], credit: 0 }); });
      out.push({ account: "133", debit: t.tax, credit: 0 });
      out.push({ account: "331", debit: 0, credit: t.total });
    }
    return out.filter(function (l) { return l.debit || l.credit; });
  }

  function paidOf(doc) {
    return (doc.payments || []).reduce(function (s, p) { return s + num(p.amount); }, 0);
  }
  function openOf(doc) { return Math.max(docTotals(doc).total - paidOf(doc), 0); }

  // draft = not approved yet; paid / partial / overdue / open follow the payments and the due date.
  function docStatus(doc, today) {
    if (doc.state !== "approved") return "draft";
    if (openOf(doc) <= 0) return "paid";
    if (doc.due < today) return "overdue";
    return paidOf(doc) > 0 ? "partial" : "open";
  }

  function validatePayment(doc, pay, openAmount) {
    var errs = [];
    if (!isDate(pay && pay.date)) errs.push("date");
    if (CASH_ACCOUNTS.indexOf(String(pay && pay.account)) === -1) errs.push("account");
    var a = num(pay && pay.amount);
    if (!(a > 0) || !isWhole(a) || a > openAmount) errs.push("amount");
    return { ok: errs.length === 0, errors: errs };
  }
  function paymentLines(doc, pay) {
    var a = num(pay.amount);
    if (doc.type === "sale") {
      return [{ account: String(pay.account), debit: a, credit: 0 }, { account: "131", debit: 0, credit: a }];
    }
    return [{ account: "331", debit: a, credit: 0 }, { account: String(pay.account), debit: 0, credit: a }];
  }

  function validateTransfer(t) {
    var errs = [], a = num(t && t.amount);
    if (!isDate(t && t.date)) errs.push("date");
    if (CASH_ACCOUNTS.indexOf(String(t && t.from)) === -1 || CASH_ACCOUNTS.indexOf(String(t && t.to)) === -1) errs.push("account");
    else if (t.from === t.to) errs.push("same");
    if (!(a > 0) || !isWhole(a)) errs.push("amount");
    return { ok: errs.length === 0, errors: errs };
  }
  function transferLines(t) {
    var a = num(t.amount);
    return [{ account: String(t.to), debit: a, credit: 0 }, { account: String(t.from), debit: 0, credit: a }];
  }

  function nextDocNumber(docs, prefix) {
    var max = 0, re = new RegExp("^" + prefix + "-(\\d+)$");
    docs.forEach(function (d) {
      var m = re.exec(String(d.number || ""));
      if (m) max = Math.max(max, parseInt(m[1], 10));
    });
    return prefix + "-" + String(max + 1).padStart(4, "0");
  }
  function contactName(contacts, id) {
    var c = (contacts || []).filter(function (x) { return x.id === id; })[0];
    return c ? c.name : "";
  }

  // Receivables (sale) or payables (bill) by contact, split by how late each open amount is.
  var BUCKETS = ["current", "d1_30", "d31_60", "d61_plus"];
  function bucketOf(due, today) {
    var late = daysBetween(due, today);
    if (late <= 0) return "current";
    if (late <= 30) return "d1_30";
    if (late <= 60) return "d31_60";
    return "d61_plus";
  }
  function aging(docs, contacts, type, today) {
    var rows = {}, totals = { current: 0, d1_30: 0, d31_60: 0, d61_plus: 0, total: 0 };
    docs.forEach(function (d) {
      if (d.type !== type || d.state !== "approved") return;
      var open = openOf(d);
      if (!open) return;
      var row = rows[d.contactId] || (rows[d.contactId] = { contactId: d.contactId, name: contactName(contacts, d.contactId),
        current: 0, d1_30: 0, d31_60: 0, d61_plus: 0, total: 0 });
      var b = bucketOf(d.due, today);
      row[b] += open; row.total += open;
      totals[b] += open; totals.total += open;
    });
    var list = Object.keys(rows).map(function (k) { return rows[k]; })
      .sort(function (a, b) { return b.total - a.total; });
    return { rows: list, totals: totals };
  }

  // Profit and loss for a date window (both ends inclusive). Revenue = 511, 515, 711 less the 521 deductions.
  var PL_REVENUE = ["511", "515", "711"], PL_DEDUCTION = ["521"], PL_EXPENSE = ["632", "635", "641", "642", "811", "821"];
  function profitLoss(vouchers, from, to) {
    var net = {};
    vouchers.forEach(function (v) {
      if (from && v.date < from) return;
      if (to && v.date > to) return;
      (v.lines || []).forEach(function (l) {
        var k = String(l.account);
        net[k] = (net[k] || 0) + num(l.debit) - num(l.credit);
      });
    });
    var rows = [], sum = function (codes, fn) {
      return codes.reduce(function (s, c) { return s + fn(c); }, 0);
    };
    PL_REVENUE.forEach(function (c) { rows.push({ code: c, group: "revenue", amount: 0 - (net[c] || 0) }); });
    PL_DEDUCTION.forEach(function (c) { rows.push({ code: c, group: "deduction", amount: net[c] || 0 }); });
    PL_EXPENSE.forEach(function (c) { rows.push({ code: c, group: "expense", amount: net[c] || 0 }); });
    var revenue = sum(PL_REVENUE, function (c) { return 0 - (net[c] || 0); }) - sum(PL_DEDUCTION, function (c) { return net[c] || 0; });
    var expense = sum(PL_EXPENSE, function (c) { return net[c] || 0; });
    return { rows: rows, revenue: revenue, expense: expense, profit: revenue - expense };
  }

  var MODEL = {
    TAX_RATES: TAX_RATES, SALE_ACCOUNTS: SALE_ACCOUNTS, BILL_ACCOUNTS: BILL_ACCOUNTS, CASH_ACCOUNTS: CASH_ACCOUNTS,
    BUCKETS: BUCKETS, validateContact: validateContact, lineAmounts: lineAmounts, docTotals: docTotals,
    validateDoc: validateDoc, postingLines: postingLines, paidOf: paidOf, openOf: openOf, docStatus: docStatus,
    validatePayment: validatePayment, paymentLines: paymentLines, validateTransfer: validateTransfer,
    transferLines: transferLines, nextDocNumber: nextDocNumber, contactName: contactName,
    aging: aging, bucketOf: bucketOf, profitLoss: profitLoss,
  };
  if (typeof module !== "undefined" && module.exports) { module.exports = MODEL; return; }
  window.JavisKetoanDocs = MODEL;
})();
