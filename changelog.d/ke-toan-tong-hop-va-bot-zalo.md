---
bump: minor
title: General accounting tool in the main menu, and a shortcut to the second Zalo bot
---
## vi
### Thêm mới
- **Kế toán tổng hợp là một công cụ riêng, nằm ngay dưới Nhiệm vụ trên thanh menu.** Trang gồm thanh mục bên trái (Tổng quan, Chứng từ và bút toán, Sổ cái tài khoản, Bảng cân đối phát sinh, Hệ thống tài khoản) và thanh công cụ với Thêm chứng từ, Xuất CSV, Sao lưu, Khôi phục, In. Tổng quan có tám thẻ số liệu (doanh thu, chi phí, lợi nhuận tạm tính, tiền, công nợ, tồn kho, số chứng từ) và danh sách chứng từ gần đây.
- **Chứng từ theo kiểu bút toán kép.** Mỗi chứng từ có nhiều dòng Nợ/Có; lưu bị chặn khi tổng Nợ khác tổng Có, số tiền âm hoặc không phải số nguyên, hoặc một dòng vừa có Nợ vừa có Có.
- **Dữ liệu lưu trong trình duyệt** (localStorage của trình duyệt đang dùng). Sao lưu và khôi phục bằng file JSON để chuyển sang máy khác.
- **Đường tắt sang bot Zalo thứ hai.** Thẻ bot Zalo ở Kênh Admin có dòng dẫn tới tab Bot của Hội thoại, nơi thêm bot riêng cho khách.

- Giao diện theo cách bố trí chung của phần mềm kế toán, dùng màu và logo của NAMANH. Không sao chép giao diện hay nhãn của phần mềm nào khác.
- Nhãn trang có cả tiếng Việt và tiếng Anh, theo ngôn ngữ đang chọn của NAMANH.

## en
### Added
- **General accounting is its own tool, right under Tasks in the main menu.** The page has a module list on the left (Overview, Vouchers and journal entries, General ledger, Trial balance, Chart of accounts) and a toolbar with Add voucher, Export CSV, Backup, Restore and Print. The overview shows eight figure cards (revenue, expenses, provisional profit, cash, receivables and payables, inventory, voucher count) and the most recent vouchers.
- **Double-entry vouchers.** Each voucher has several debit/credit lines. Saving is blocked when total debit differs from total credit, an amount is negative or not an integer, or a line has both debit and credit.
- **Data is stored in the browser** (localStorage of the browser in use). Backup and restore use a JSON file to move data to another machine.
- **Shortcut to a second Zalo bot.** The Zalo bot card in Admin Channels links to the Bot tab of Conversations, where dedicated bots for customers are added.

- The layout follows the common structure of accounting software, in NAMANH's own colours and logo. It does not copy any other product's interface or labels.
- Page labels are available in Vietnamese and English, following NAMANH's language setting.
