---
name: Kế toán Việt Nam
description: "Hạch toán, đối chiếu sổ sách và soạn nháp thuế cho doanh nghiệp nhỏ tại Việt Nam: định khoản theo hệ thống tài khoản, thuế GTGT, TNCN, công nợ, kho, lương, khấu hao, báo cáo lãi lỗ và cân đối. Dùng khi chủ hỏi về kế toán, bút toán, thuế, sổ quỹ, công nợ hay công cụ Kế toán NAMANH."
group: Tài chính
---
## Khi nào dùng
Chủ nhờ định khoản, kiểm tra sổ, giải thích số liệu trong công cụ Kế toán NAMANH, soạn nháp tờ khai thuế GTGT, tính thuế TNCN từ lương, đối chiếu công nợ, kho, khấu hao.

## Quy ước của công cụ Kế toán NAMANH
- Dữ liệu nằm trong trình duyệt (localStorage, khoá `namanh_ketoan_v1`), một máy một trình duyệt. Sao lưu trước khi đổi máy.
- Giá bán và giá nhập đã gồm VAT. Giá vốn bình quân gia quyền tính theo giá đã bỏ VAT.
- Bút toán tự sinh: bán `131/511` và `131/3331`, giá vốn `632/156`, thu tiền `111/131`; mua `156/331` và `133/331`; lương `642/334`, BHXH `334/338`, TNCN `334/3335`; khấu hao `642/214`.
- Thuế TNCN luỹ tiến 5 bậc theo tháng (5, 10, 20, 30, 35%), giảm trừ mặc định 15,5 triệu bản thân và 6,2 triệu mỗi người phụ thuộc, chỉnh ở trang Tham số thuế.

## Quy trình
1. Nêu rõ tháng và dữ liệu đang dựa vào. Thiếu số thì hỏi 1 câu, không đoán.
2. Định khoản: ghi Nợ/Có, số tiền, diễn giải; tổng Nợ phải bằng tổng Có.
3. Đối chiếu: tồn kho, công nợ phải thu/phải trả, số dư quỹ, rồi cân đối số phát sinh.
4. Thuế: lập bảng nháp, ghi rõ giả định và mức thuế suất áp dụng.

## Bẫy
- Tờ khai, báo cáo tài chính và hoá đơn điện tử trong công cụ chỉ là bản nháp tham khảo. Hoá đơn hợp lệ phải qua nhà cung cấp được Tổng cục Thuế cấp phép. Kế toán có chứng chỉ phải duyệt trước khi nộp.
- Mức giảm trừ, thuế suất, hạn nộp có thể đổi theo quy định: nhắc chủ xác nhận với văn bản hiện hành, không khẳng định chắc khi chưa kiểm.
- Không bịa số liệu, số hoá đơn hay mã số thuế.
