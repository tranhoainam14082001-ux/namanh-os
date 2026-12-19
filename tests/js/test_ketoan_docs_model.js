// Checks for dashboard/ketoan-docs.js (contacts, sales/bill documents, payments, transfers, aging, P&L).
// Run: node tests/js/test_ketoan_docs_model.js
"use strict";
var path = require("path");
var M = require(path.join(__dirname, "..", "..", "dashboard", "ketoan-docs.js"));

var failed = 0, passed = 0;
function check(name, cond) {
  if (cond) { passed++; return; }
  failed++;
  console.log("FAIL: " + name);
}
function sum(list, key) {
  return list.reduce(function (s, x) { return s + (Number(x[key]) || 0); }, 0);
}
function balanced(lines) {
  return sum(lines, "debit") === sum(lines, "credit");
}

var contacts = [
  { id: "c1", kind: "customer", name: "Khach A" },
  { id: "v1", kind: "vendor", name: "NCC B" },
];

// --- contacts
check("contact needs a name", !M.validateContact({ kind: "customer", name: " " }).ok);
check("contact needs a kind", !M.validateContact({ name: "X" }).ok);
check("contact email format", !M.validateContact({ kind: "vendor", name: "X", email: "bad" }).ok);
check("valid contact", M.validateContact({ kind: "vendor", name: "X", email: "a@b.co" }).ok);

// --- line amounts and totals
var line = { qty: 2, price: 100000, taxRate: 10 };
var a = M.lineAmounts(line);
check("net = qty x price", a.net === 200000);
check("tax = net x rate", a.tax === 20000);
check("total = net + tax", a.total === 220000);
var sale = {
  id: "s1", type: "sale", contactId: "c1", number: "HD-0001", date: "2026-12-01", due: "2026-12-31",
  lines: [
    { description: "Ban hang", account: "511", qty: 2, price: 100000, taxRate: 10 },
    { description: "Dich vu", account: "515", qty: 1, price: 50000, taxRate: 0 },
  ],
  state: "draft", payments: [],
};
var t = M.docTotals(sale);
check("sale net", t.net === 250000);
check("sale tax", t.tax === 20000);
check("sale total", t.total === 270000);

// --- validation
check("valid sale", M.validateDoc(sale, contacts).ok);
check("sale to a vendor is rejected", !M.validateDoc(Object.assign({}, sale, { contactId: "v1" }), contacts).ok);
check("sale with a purchase account is rejected",
  !M.validateDoc(Object.assign({}, sale, { lines: [{ description: "x", account: "156", qty: 1, price: 1000, taxRate: 0 }] }), contacts).ok);
check("bad tax rate is rejected",
  !M.validateDoc(Object.assign({}, sale, { lines: [{ description: "x", account: "511", qty: 1, price: 1000, taxRate: 7 }] }), contacts).ok);
check("zero quantity is rejected",
  !M.validateDoc(Object.assign({}, sale, { lines: [{ description: "x", account: "511", qty: 0, price: 1000, taxRate: 0 }] }), contacts).ok);
check("due before date is rejected", !M.validateDoc(Object.assign({}, sale, { due: "2026-11-30" }), contacts).ok);
check("document without lines is rejected", !M.validateDoc(Object.assign({}, sale, { lines: [] }), contacts).ok);

// --- posting
var postSale = M.postingLines(sale);
check("sale posting balances", balanced(postSale));
check("sale debits receivable with the gross total",
  postSale.filter(function (l) { return l.account === "131"; })[0].debit === 270000);
check("sale credits tax 333", postSale.filter(function (l) { return l.account === "333"; })[0].credit === 20000);
check("sale credits revenue 511 net", postSale.filter(function (l) { return l.account === "511"; })[0].credit === 200000);

var bill = {
  id: "b1", type: "bill", contactId: "v1", number: "MH-0001", date: "2026-12-02", due: "2026-12-20",
  lines: [{ description: "Nguyen lieu", account: "156", qty: 10, price: 30000, taxRate: 8 }],
  state: "draft", payments: [],
};
var postBill = M.postingLines(bill);
check("bill posting balances", balanced(postBill));
check("bill debits inventory 156", postBill.filter(function (l) { return l.account === "156"; })[0].debit === 300000);
check("bill debits input VAT 133", postBill.filter(function (l) { return l.account === "133"; })[0].debit === 24000);
check("bill credits payable 331 with total", postBill.filter(function (l) { return l.account === "331"; })[0].credit === 324000);

// --- status and payments
var approved = Object.assign({}, sale, { state: "approved" });
check("draft status", M.docStatus(sale, "2026-12-20") === "draft");
check("approved open status", M.docStatus(approved, "2026-12-20") === "open");
check("overdue status", M.docStatus(approved, "2027-01-05") === "overdue");
var part = Object.assign({}, approved, { payments: [{ amount: 100000 }] });
check("partial status", M.docStatus(part, "2026-12-20") === "partial");
check("open amount after payment", M.openOf(part) === 170000);
var paid = Object.assign({}, approved, { payments: [{ amount: 270000 }] });
check("paid status", M.docStatus(paid, "2027-01-05") === "paid");

check("payment cannot exceed the open amount", !M.validatePayment(part, { date: "2026-12-20", account: "112", amount: 200000 }, M.openOf(part)).ok);
check("payment needs a cash or bank account", !M.validatePayment(part, { date: "2026-12-20", account: "511", amount: 1000 }, M.openOf(part)).ok);
var rcpt = M.paymentLines(approved, { date: "2026-12-20", account: "112", amount: 270000 });
check("receipt debits bank and credits 131", balanced(rcpt) && rcpt[0].account === "112" && rcpt[1].account === "131");
var pay = M.paymentLines(bill, { date: "2026-12-20", account: "111", amount: 324000 });
check("payment debits 331 and credits cash", balanced(pay) && pay[0].account === "331" && pay[1].account === "111");

// --- transfers
check("transfer needs two different cash accounts", !M.validateTransfer({ date: "2026-12-20", from: "111", to: "111", amount: 5 }).ok);
check("transfer needs a positive amount", !M.validateTransfer({ date: "2026-12-20", from: "111", to: "112", amount: 0 }).ok);
var tr = M.transferLines({ from: "111", to: "112", amount: 500000 });
check("transfer posting balances", balanced(tr) && tr[0].account === "112" && tr[0].debit === 500000);

// --- numbering
check("first number", M.nextDocNumber([], "HD") === "HD-0001");
check("next number follows the highest", M.nextDocNumber([{ number: "HD-0007" }, { number: "HD-0003" }], "HD") === "HD-0008");
check("numbering ignores other prefixes", M.nextDocNumber([{ number: "MH-0009" }], "HD") === "HD-0001");

// --- aging
var docs = [
  Object.assign({}, approved, { id: "x1", contactId: "c1", due: "2026-12-31" }),
  Object.assign({}, approved, { id: "x2", contactId: "c1", due: "2026-11-01", payments: [{ amount: 70000 }] }),
  Object.assign({}, approved, { id: "x3", contactId: "c1", due: "2026-09-01" }),
  Object.assign({}, bill, { id: "x4", state: "draft" }),
];
var ag = M.aging(docs, contacts, "sale", "2026-12-20");
check("aging skips drafts and paid", ag.rows.length === 1);
check("aging current bucket", ag.totals.current === 270000);
check("aging 31-60 bucket (49 days late, open after payment)", ag.totals.d31_60 === 200000);
check("aging 1-30 bucket is empty", ag.totals.d1_30 === 0);
check("aging 61+ bucket", ag.totals.d61_plus === 270000);
check("aging total", ag.totals.total === 270000 + 200000 + 270000);
check("aging row name", ag.rows[0].name === "Khach A");

// --- profit and loss
var vouchers = [
  { date: "2026-12-01", lines: [{ account: "131", debit: 270000, credit: 0 }, { account: "511", debit: 0, credit: 250000 }, { account: "333", debit: 0, credit: 20000 }] },
  { date: "2026-12-05", lines: [{ account: "632", debit: 100000, credit: 0 }, { account: "111", debit: 0, credit: 100000 }] },
  { date: "2026-11-05", lines: [{ account: "641", debit: 999, credit: 0 }, { account: "111", debit: 0, credit: 999 }] },
];
var pl = M.profitLoss(vouchers, "2026-12-01", "2026-12-31");
check("P&L revenue", pl.revenue === 250000);
check("P&L expense", pl.expense === 100000);
check("P&L profit", pl.profit === 150000);
check("P&L excludes out-of-window vouchers", pl.expense === 100000);
var plAll = M.profitLoss(vouchers, null, null);
check("P&L without a window includes all", plAll.expense === 100999);

console.log("passed " + passed + ", failed " + failed);
if (failed) process.exit(1);
console.log("all checks passed");
