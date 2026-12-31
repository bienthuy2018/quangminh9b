SỔ QUẢN LÝ QUỸ LỚP 9B (1999 - 2023) — PHIÊN BẢN v10.0 (MODULAR GITHUB PAGES)
================================================================================
Ngày phát hành: 20/12/2026

CẤU TRÚC THƯ MỤC v10.0
--------------------------------------------------------------------------------
- Code_API.gs      : Backend Google Apps Script thuần API (52 hàm allowlist) + SePay Webhook
- index.html       : Trang HTML nhẹ cho GitHub Pages (đã tách CSS & JS riêng)
- css/theme.css    : Toàn bộ CSS giao diện Hoàng Kim Trống Đồng & Responsive
- js/config.js     : Nơi duy nhất dán link /exec của Apps Script
- js/api-bridge.js : Cầu nối REST API giả lập google.script.run qua fetch() POST
- js/app.js        : Toàn bộ logic nghiệp vụ v9.9.2 (đầy đủ 100% tính năng)

HƯỚNG DẪN TRIỂN KHAI v10.0 (3 BƯỚC)
--------------------------------------------------------------------------------
Bước 1 — Cập nhật Google Apps Script (Backend API):
  1. Mở dự án Apps Script hiện tại của bạn.
  2. Dán đè nội dung file Code_API.gs vào Code.gs (NHỚ GIỮ NGUYÊN SPREADSHEET_ID của bạn).
  3. Bấm Lưu -> Triển khai -> Quản lý triển khai -> Chỉnh sửa -> Phiên bản mới (v10.0) -> Triển khai.
  4. Sao chép link Web App (/exec). Kiểm tra nhanh bằng cách mở:
     <link_exec>?action=ping  -> thấy {"ok":true,"app":"SoQuyLop9B","version":"v10.0",...} là OK.

Bước 2 — Cấu hình js/config.js:
  1. Mở file js/config.js, dán link /exec vào trường GAS_API_URL.

Bước 3 — Đẩy lên GitHub Pages (bienthuy2018/quangminh9b):
  1. Tải lên (upload/commit) index.html và 2 thư mục css/, js/ vào repo quangminh9b
     (giữ nguyên logo-9b.png và huong-dan.html đang có).
  2. Chờ khoảng 30–60 giây để GitHub Pages cập nhật rồi mở:
     https://bienthuy2018.github.io/quangminh9b/

GHI CHÚ:
- Giữ nguyên 100% dữ liệu Google Sheets, PIN Thủ quỹ, 2FA, SePay Webhook & Sao lưu Drive.
- Mở trực tiếp link /exec trong Apps Script vẫn chạy song song bình thường.
