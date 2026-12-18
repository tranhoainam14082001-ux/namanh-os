# NAMANH.OS

Trợ lý AI chạy 24/24 trên máy hoặc VPS của bạn: nhiều "nhân viên AI", bộ nhớ riêng, chatbot trả lời khách trên Zalo và Messenger, việc định kỳ, kết nối Claude, ChatGPT, Gemini, DeepSeek…

![NAMANH.OS](namanh/namanh-dashboard.png)

## Cài đặt (một lệnh)

| Máy | Lệnh |
|---|---|
| **Windows** (PowerShell) | `cd ~; git clone -c core.longpaths=true https://github.com/tranhoainam14082001-ux/namanh-os.git namanh; cd namanh; powershell -ExecutionPolicy Bypass -File install.ps1` |
| **Linux / macOS / VPS** | `cd ~ && git clone https://github.com/tranhoainam14082001-ux/namanh-os.git namanh && cd namanh && chmod +x install.sh && ./install.sh` |

Máy chưa có Git thì cài trước tại https://git-scm.com.

- **Windows:** lệnh trên cài vào thư mục cá nhân (`C:\Users\<tên bạn>\namanh`). Kho có nhiều file tên dài, nên đừng cài vào thư mục lồng sâu, nếu không Windows báo lỗi "Filename too long".
- **macOS:** lần đầu gõ `git`, máy hỏi cài *Command Line Tools* thì bấm Install. Nên cài vào thư mục nhà (`~/namanh`) như lệnh trên, đừng cài vào Documents, Desktop hay Downloads, vì macOS có thể chặn việc tự cập nhật chạy nền ở đó.

Cài xong, mở trình duyệt vào **http://localhost:7777** rồi làm theo 4 bước đầu tiên.

## Kết nối model AI (mỗi người tự kết nối, tự trả phí)

Vào **Models → ＋ Kết nối thêm nhà cung cấp**:

- **Đăng nhập bằng tài khoản:** Claude Code, ChatGPT/Codex, Gemini, Grok.
- **Dán API key:** Anthropic, OpenAI, Gemini, DeepSeek, Groq, OpenRouter, Ollama Cloud.
- **Nhà cung cấp mới chưa có trong danh sách:** dùng **OpenAI Compatible** hoặc **Anthropic Compatible**, dán địa chỉ API và key của họ.

Key và tài khoản của bạn chỉ nằm trên máy bạn. Bạn dùng bao nhiêu thì trả tiền trực tiếp cho nhà cung cấp AI bấy nhiêu.

## Tự cập nhật

Trình cài bật sẵn **tự cập nhật lúc 3:30 sáng mỗi ngày** từ kho này. Có bản mới thì app tự tải về và khởi động lại sau vài phút. Dữ liệu của bạn (brain, tài khoản, cài đặt, kết nối) **không bị mất**.

- **Cập nhật ngay:** bấm **Update** trong app, hoặc chạy `namanh\tu-cap-nhat.ps1` (Windows) / `bash namanh/tu-cap-nhat.sh` (Linux).
- **Tắt tự cập nhật:**
  - Windows: mở Task Scheduler và tắt task "NAMANH.OS - tu cap nhat".
  - Linux: chạy `crontab -e` rồi xóa dòng có chữ `namanh tu-cap-nhat`.

> Đừng tự sửa code trong thư mục cài. Lần cập nhật sau sẽ ghi đè lên.

## Bản quyền

NAMANH.OS được xây dựng trên **[Javis OS](https://github.com/blogminhquy/javis-os)**, mã nguồn mở của Nguyễn Minh Quý theo giấy phép MIT (xem file `LICENSE`). Phần đổi tên, giao diện và hệ thống cập nhật nằm trong thư mục `namanh/`.

---

### Dành cho chủ kho (người phát hành NAMANH.OS)

- **Tự động hằng ngày:** GitHub Action `namanh-sync` chạy lúc 01:17. Nó lấy Javis OS mới nhất, phủ lớp áo trong `namanh/`, rồi đẩy lên nhánh `main`. Máy người dùng nhận bản mới vào đêm đó.
- **Muốn đổi gì** (tên, màu, logo, bản vá): sửa file trong `namanh/` (chủ yếu là `namanh_rebrand.py`) rồi commit. Action tự chạy, số phiên bản tăng (ví dụ `0.758.0-3` lên `0.758.0-4`), và mọi máy tự cập nhật theo.
- **Xem kết quả:** tab **Actions** trên GitHub. Action báo lỗi (thường do tác giả đổi code) thì nhánh `main` giữ nguyên bản cũ, người dùng không bị ảnh hưởng.
