// Kế toán tổng hợp (ketoan.js): the pure model - chart, voucher checks, sổ cái, bảng cân đối, tổng hợp, import.
// Run: node tests/js/test_ketoan_model.js
"use strict";
const path = require("path");
const M = require(path.join(__dirname, "..", "..", "dashboard", "ketoan.js"));

let fails = 0;
function check(name, cond) { console.log((cond ? "ok   " : "FAIL ") + name); if (!cond) fails++; }

const L = (account, debit, credit) => ({ account, debit, credit });
const V = (id, date, number, description, lines) => ({ id, date, number, description, lines });

// ---- chart of accounts
const codes = M.ACCOUNTS.map(a => a.code);
check("chart has the core accounts (111, 131, 331, 511, 632, 911)",
  ["111", "131", "331", "511", "632", "911"].every(c => codes.includes(c)));
check("chart codes are unique", new Set(codes).size === codes.length);
check("every account has a known kind", M.ACCOUNTS.every(a => M.KIND_LABEL[a.kind]));

// ---- voucher validation
const good = { date: "2026-12-01", description: "Bán hàng", lines: [L("131", 300, 0), L("511", 0, 300)] };
check("a balanced two-line voucher is valid", M.validateVoucher(good).ok === true);
check("valid voucher reports its totals", M.validateVoucher(good).debit === 300 && M.validateVoucher(good).credit === 300);

const unbalanced = { ...good, lines: [L("131", 300, 0), L("511", 0, 250)] };
check("unbalanced voucher is refused with 'balance'", M.validateVoucher(unbalanced).errors.includes("balance"));

const bothSides = { ...good, lines: [L("131", 300, 300), L("511", 0, 0)] };
check("a line with both debit and credit is refused", M.validateVoucher(bothSides).errors.includes("side:0"));

const zeroLine = { ...good, lines: [L("131", 0, 0), L("511", 300, 0), L("331", 0, 300)] };
check("a line with no amount is refused", M.validateVoucher(zeroLine).errors.includes("side:0"));

const unknownAcc = { ...good, lines: [L("999", 300, 0), L("511", 0, 300)] };
check("an unknown account is refused", M.validateVoucher(unknownAcc).errors.includes("account:0"));

const fraction = { ...good, lines: [L("131", 300.5, 0), L("511", 0, 300.5)] };
check("a fractional amount is refused", M.validateVoucher(fraction).errors.includes("amount:0"));

const negative = { ...good, lines: [L("131", -5, 0), L("511", 0, -5)] };
check("a negative amount is refused", M.validateVoucher(negative).errors.some(e => e.startsWith("amount:")));

check("one line only is refused", M.validateVoucher({ ...good, lines: [L("131", 300, 0)] }).errors.includes("lines"));
check("a bad date is refused", M.validateVoucher({ ...good, date: "01/12/2026" }).errors.includes("date"));
check("an empty description is refused", M.validateVoucher({ ...good, description: "   " }).errors.includes("description"));

// ---- voucher numbers
check("first number is KT-0001", M.nextNumber([], "KT") === "KT-0001");
check("next number follows the highest KT number", M.nextNumber([{ number: "KT-0007" }, { number: "KT-0003" }], "KT") === "KT-0008");
check("numbers of other prefixes are ignored", M.nextNumber([{ number: "PT-0042" }], "PC") === "PC-0001");

// ---- a small book used by the next checks
const book = [
  V("v1", "2026-12-01", "KT-0001", "Góp vốn", [L("112", 500, 0), L("411", 0, 500)]),
  V("v2", "2026-12-02", "KT-0002", "Mua hàng nhập kho", [L("156", 200, 0), L("112", 0, 200)]),
  V("v3", "2026-12-05", "KT-0003", "Bán hàng cho khách A", [L("131", 300, 0), L("511", 0, 300)]),
  V("v4", "2026-12-05", "KT-0004", "Giá vốn hàng đã bán", [L("632", 120, 0), L("156", 0, 120)]),
  V("v5", "2026-12-09", "KT-0005", "Chi phí quản lý tháng 12", [L("642", 50, 0), L("112", 0, 50)]),
];

// ---- sổ cái
const g131 = M.ledger(book, "131");
check("ledger of 131 has one line and closes at 300 debit", g131.rows.length === 1 && g131.closing === 300);
const g112 = M.ledger(book, "112");
check("ledger of 112 keeps a running balance in date order", g112.rows.map(r => r.balance).join() === "500,300,250");
check("ledger of an untouched account is empty", M.ledger(book, "411").rows.length === 1 && M.ledger(book, "111").rows.length === 0);

// ---- bảng cân đối phát sinh
const tb = M.trialBalance(book);
check("trial balance is balanced", tb.balanced === true);
check("trial balance totals match on both sides", tb.totals.debit === tb.totals.credit && tb.totals.closeDebit === tb.totals.closeCredit);
const row131 = tb.rows.find(r => r.code === "131");
check("131 closes on the debit side", row131.closeDebit === 300 && row131.closeCredit === 0);
const row411 = tb.rows.find(r => r.code === "411");
check("411 closes on the credit side", row411.closeCredit === 500 && row411.closeDebit === 0);

// ---- tổng hợp
const s = M.summary(book);
check("revenue is 300", s.revenue === 300);
check("expense is 170 (cost 120 + admin 50)", s.expense === 170);
check("profit is 130", s.profit === 130);
check("cash is 250 (500 - 200 - 50)", s.cash === 250);
check("receivable is 300", s.receivable === 300);
check("inventory is 80 (200 - 120)", s.inventory === 80);
check("payable is 0 with no 331 activity", s.payable === 0);
check("count is 5 and the book is balanced", s.count === 5 && s.balanced === true);
check("an empty book gives zeros", M.summary([]).profit === 0 && M.summary([]).count === 0);

// ---- helpers
check("cleanLines drops a blank line and keeps amounts as numbers",
  M.cleanLines([L("131", "300", ""), { account: "", debit: 0, credit: 0 }]).length === 1 &&
  M.cleanLines([L("131", "300", "")])[0].debit === 300);

// ---- import
check("import refuses text that is not JSON", M.mergeImport([], "{nope").error === "bad-json");
check("import refuses a file without vouchers", M.mergeImport([], "{\"x\":1}").error === "no-vouchers");
const bundle = JSON.stringify({ vouchers: [
  book[0],
  { id: "bad", date: "2026-12-01", description: "x", lines: [L("131", 10, 0), L("511", 0, 5)] },
] });
const r1 = M.mergeImport([book[0]], bundle);
check("import keeps valid vouchers and counts the invalid one as skipped", r1.skipped === 1 && r1.added === 0 && r1.vouchers.length === 1);
const updated = { ...book[0], description: "Góp vốn (sửa)" };
const r2 = M.mergeImport([book[0]], JSON.stringify({ vouchers: [updated, book[1]] }));
check("import merges by id, the file's copy wins", r2.vouchers.find(v => v.id === "v1").description === "Góp vốn (sửa)");
check("import adds the new voucher", r2.added === 1 && r2.vouchers.length === 2);

console.log(fails ? "\n" + fails + " check(s) failed" : "\nall checks passed");
process.exit(fails ? 1 : 0);
