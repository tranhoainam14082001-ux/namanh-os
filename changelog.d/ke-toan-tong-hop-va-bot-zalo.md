---
bump: minor
title: General accounting with customers, invoices, payments, transfers and reports, plus a shortcut to the second Zalo bot
---
## vi
### Thêm mới
- **Kế toán tổng hợp là một công cụ riêng, nằm ngay dưới Nhiệm vụ trên thanh menu.** Thanh mục bên trái gồm Tổng quan, Khách hàng và NCC, Hóa đơn bán, Hóa đơn mua, Chuyển tiền, Báo cáo, Chứng từ và bút toán, Sổ cái tài khoản, Bảng cân đối phát sinh và Hệ thống tài khoản. Thanh công cụ có Thêm chứng từ, Xuất CSV, Sao lưu, Khôi phục và In.
- **Khách hàng và nhà cung cấp.** Danh sách đối tác có loại, điện thoại, email và địa chỉ. Đối tác đang có chứng từ thì không xoá được.
- **Hóa đơn bán và hóa đơn mua.** Mỗi chứng từ có dòng hàng với số lượng, đơn giá và thuế suất 0, 5, 8 hoặc 10%. Khi ghi sổ, hóa đơn bán ghi Nợ phải thu, Có doanh thu và thuế GTGT đầu ra; hóa đơn mua ghi Nợ chi phí và thuế GTGT đầu vào, Có phải trả.
- **Thanh toán và chuyển tiền.** Ghi thu tiền hoặc trả tiền cho chứng từ, không được vượt số còn nợ. Chuyển tiền giữa tiền mặt và ngân hàng. Mỗi khoản đều thành bút toán trong sổ cái.
- **Báo cáo.** Báo cáo lãi lỗ theo kỳ và bảng tuổi nợ phải thu, phải trả: chưa đến hạn, quá hạn 1-30, 31-60 và trên 60 ngày.
- **Chứng từ theo kiểu bút toán kép.** Mỗi chứng từ có nhiều dòng Nợ/Có; lưu bị chặn khi tổng Nợ khác tổng Có, số tiền âm hoặc không phải số nguyên, hoặc một dòng vừa có Nợ vừa có Có.
- **Dữ liệu lưu trong trình duyệt** (localStorage của trình duyệt đang dùng). Sao lưu và khôi phục bằng file JSON để chuyển sang máy khác, gồm cả đối tác, chứng từ và chuyển tiền.
- **Đường tắt sang bot Zalo thứ hai.** Thẻ bot Zalo ở Kênh Admin có dòng dẫn tới tab Bot của Hội thoại, nơi thêm bot riêng cho khách.

- Giao diện theo cách bố trí chung của phần mềm kế toán, dùng màu và logo của NAMANH. Không sao chép giao diện hay nhãn của phần mềm nào khác.
- Nhãn trang có cả tiếng Việt và tiếng Anh, theo ngôn ngữ đang chọn của NAMANH. Tiếng Việt là mặc định.

## en
### Added
- **General accounting is its own tool, right under Tasks in the main menu.** The module list on the left has Overview, Contacts, Sales invoices, Purchase bills, Transfers, Reports, Vouchers and journal entries, General ledger, Trial balance and Chart of accounts. The toolbar has Add voucher, Export CSV, Backup, Restore and Print.
- **Customers and suppliers.** The contact list keeps the type, phone, email and address. A contact that has documents cannot be deleted.
- **Sales invoices and purchase bills.** Each document has lines with quantity, unit price and a tax rate of 0, 5, 8 or 10%. When posted, a sales invoice debits receivables and credits revenue and output VAT; a purchase bill debits expense and input VAT and credits payables.
- **Payments and transfers.** Record money received or paid against a document; the amount cannot exceed the outstanding balance. Transfer money between cash and bank accounts. Every payment and transfer becomes a journal entry in the ledger.
- **Reports.** Profit and loss for a chosen period, and receivables and payables aging: not yet due, overdue 1-30, 31-60 and over 60 days.
- **Double-entry vouchers.** Each voucher has several debit/credit lines. Saving is blocked when total debit differs from total credit, an amount is negative or not an integer, or a line has both debit and credit.
- **Data is stored in the browser** (localStorage of the browser in use). Backup and restore use a JSON file to move data to another machine, including contacts, documents and transfers.
- **Shortcut to a second Zalo bot.** The Zalo bot card in Admin Channels links to the Bot tab of Conversations, where dedicated bots for customers are added.

- The layout follows the common structure of accounting software, in NAMANH's own colours and logo. It does not copy any other product's interface or labels.
- Page labels are available in Vietnamese and English, following NAMANH's language setting. Vietnamese is the default.
