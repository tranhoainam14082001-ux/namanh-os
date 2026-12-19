# NAMANH.OS

Trợ lý AI chạy 24/24 trên máy hoặc VPS của bạn: nhiều "nhân viên AI", bộ nhớ riêng, chatbot trả lời khách trên Zalo và Messenger, việc định kỳ, kết nối Claude, ChatGPT, Gemini, DeepSeek…

🌐 **Trang chủ:** https://tranhoainam14082001-ux.github.io/namanh-os/

![NAMANH.OS](namanh/namanh-dashboard.png)

## Cài đặt

### Windows: tải một file, bấm đúp là cài

## [⬇️ Tải NAMANH.OS cho Windows](https://github.com/tranhoainam14082001-ux/namanh-os/releases/latest/download/NAMANH.OS-Setup.exe)

1. Bấm link trên để tải **NAMANH.OS-Setup.exe**. Nếu trình duyệt hỏi, chọn **Giữ lại / Keep**.
2. Bấm đúp vào file vừa tải. Nếu hiện bảng xanh *"Windows protected your PC"*, bấm **More info** rồi **Run anyway** (file chưa có chữ ký số nên Windows hỏi lại một lần).
3. Đợi khoảng 5–10 phút. Windows hỏi quyền thì bấm **Yes**. Xong, NAMANH.OS tự mở và trên Desktop có biểu tượng **NAMANH.OS**.

File này luôn cài bản mới nhất, và cài xong có thể xóa nó.

### Windows: hoặc dán một dòng vào PowerShell

1. Bấm phím **Windows**, gõ **PowerShell**, bấm Enter để mở cửa sổ PowerShell.
2. Dán dòng dưới đây vào cửa sổ đó (chuột phải là dán), rồi bấm **Enter**:

```powershell
irm https://raw.githubusercontent.com/tranhoainam14082001-ux/namanh-os/main/namanh/cai-namanh.ps1 | iex
```

3. Đợi khoảng 5–10 phút. Windows hỏi quyền thì bấm **Yes**. Xong, NAMANH.OS tự mở và trên Desktop có biểu tượng **NAMANH.OS**.

Lệnh tự cài Git nếu máy chưa có, tải NAMANH.OS về `C:\Users\<tên bạn>\namanh`, cài Python và thư viện, tạo biểu tượng, bật tự khởi động và tự cập nhật mỗi đêm. Máy đang có Javis OS thì NAMANH.OS dùng thư mục và cổng riêng, không đụng vào Javis.

**Đã tải file ZIP (Code → Download ZIP)?** Giải nén, mở thư mục vừa giải nén, rồi **bấm đúp `CAI-DAT-NAMANH.bat`**. Nếu Windows hiện bảng xanh "Windows protected your PC", bấm **More info** rồi **Run anyway**. File này chạy đúng lệnh cài ở trên: tải bản đầy đủ (tự cập nhật được) về `C:\Users\<tên bạn>\namanh` rồi cài. Cài xong, có thể xóa file ZIP và thư mục giải nén.

### macOS: tải một file, bấm đúp là cài

## [⬇️ Tải NAMANH.OS cho Mac](https://github.com/tranhoainam14082001-ux/namanh-os/releases/latest/download/NAMANH.OS-Mac.zip)

1. Bấm link trên. Safari tự giải nén thành ứng dụng **NAMANH.OS** trong thư mục Tải về.
2. Bấm đúp **NAMANH.OS**. Nếu Mac báo *"không thể mở"*: vào **Cài đặt hệ thống → Quyền riêng tư & Bảo mật**, bấm **Vẫn mở (Open Anyway)** rồi bấm đúp lại. Hỏi cho phép điều khiển Terminal thì bấm **OK**.
3. Terminal tự mở và cài. Mac hỏi cài *Command Line Tools* thì bấm **Cài đặt**. Xong, NAMANH.OS tự mở và có trong Launchpad.

Hoặc mở **Terminal**, dán dòng này rồi bấm Enter (cách này Mac không chặn):

```bash
bash <(curl -fsSL https://raw.githubusercontent.com/tranhoainam14082001-ux/namanh-os/main/packaging/macos/bootstrap.sh)
```

### Linux / VPS (hoặc Mac, cài bằng tay)

Mở **Terminal** và dán:

```bash
cd ~ && git clone https://github.com/tranhoainam14082001-ux/namanh-os.git namanh && cd namanh && chmod +x install.sh && ./install.sh
```

- **macOS:** lần đầu gõ `git`, máy hỏi cài *Command Line Tools* thì bấm Install rồi dán lại lệnh. Nên cài vào thư mục nhà (`~/namanh`) như lệnh trên, đừng cài vào Documents, Desktop hay Downloads, vì macOS có thể chặn việc tự cập nhật chạy nền ở đó. Cài xong, mở NAMANH.OS trong **Launchpad**.

### Windows: cài bằng tay (cho người đã có Git)

```powershell
cd ~; git clone -c core.longpaths=true https://github.com/tranhoainam14082001-ux/namanh-os.git namanh; cd namanh; powershell -ExecutionPolicy Bypass -File install.ps1
```

Cài xong, mở NAMANH.OS bằng biểu tượng trên Desktop rồi làm theo các bước đầu tiên để tạo tài khoản. Nếu không có biểu tượng, mở trình duyệt vào **http://localhost:7777** (máy đang chạy Javis OS thì là **http://localhost:7778**).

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

## Thông tin app gửi về NAMANH.OS

Khi đang chạy, khoảng 15 phút một lần app gửi về máy chủ NAMANH.OS: mã máy đã băm, phiên bản, hệ điều hành và trạng thái bản quyền. Máy chủ ước lượng tỉnh/thành và quốc gia từ kết nối mạng. App **không gửi** tin nhắn, file, tài khoản hay API key của bạn.

Muốn tắt: đặt biến môi trường `NAMANH_NO_HEARTBEAT=1` rồi mở lại app. Khi đang dùng thử hoặc hết hạn, app vẫn liên hệ máy chủ để kiểm tra bản quyền.

## Bản quyền

NAMANH.OS được xây dựng trên **[Javis OS](https://github.com/blogminhquy/javis-os)**, mã nguồn mở của Nguyễn Minh Quý theo giấy phép MIT (xem file `LICENSE`). Phần đổi tên, giao diện và hệ thống cập nhật nằm trong thư mục `namanh/`.

---

### Dành cho chủ kho (người phát hành NAMANH.OS)

- **Tự động hằng ngày:** GitHub Action `namanh-sync` chạy lúc 01:17. Nó lấy Javis OS mới nhất, phủ lớp áo trong `namanh/`, rồi đẩy lên nhánh `main`. Máy người dùng nhận bản mới vào đêm đó.
- **Muốn đổi gì** (tên, màu, logo, bản vá): sửa file trong `namanh/` (chủ yếu là `namanh_rebrand.py`) rồi commit. Action tự chạy, số phiên bản tăng (ví dụ `0.758.0-3` lên `0.758.0-4`), và mọi máy tự cập nhật theo.
- **Xem kết quả:** tab **Actions** trên GitHub. Action báo lỗi (thường do tác giả đổi code) thì nhánh `main` giữ nguyên bản cũ, người dùng không bị ảnh hưởng.
