SỔ QUỸ LỚP 9B — BẢN v10.4 (GitHub Pages Modular — Tối ưu hiệu năng, bảo mật & UX)
Ngày cập nhật: 30/12/2026

THAY ĐỔI SO VỚI v10.3:
1. Hiệu năng:
   - Tách ảnh nền Trống đồng base64 (127,7 KB) ra khỏi css/theme.css thành assets/trong-dong-bg.webp (145,636 bytes) -> css/theme.css giảm từ 138,7 KB xuống ~11 KB, tải nhanh & cache tốt trên 4G.
   - Gom cập nhật trạng thái liên kết trong bulkDeleteTransactions() thành 1 lệnh setValues() duy nhất cho EVENTS và BILL_SPLITS thay vì gọi setValue() từng dòng trong vòng lặp.
2. Bảo mật:
   - Bọc esc() cho t.Loai và t.ID trong onclick của nút Sửa/Xóa giao dịch.
3. Thiết kế & Trải nghiệm:
   - Thêm nút Sửa (bút chì) nhanh dành cho Thủ quỹ ngay trên từng dòng của Danh sách Thành viên Ủng hộ / Tài trợ.
   - Đổi tiêu đề mục Chi trong Lịch sử cá nhân thành "Khoản chi liên quan" (phù hợp cả người ứng tiền lẫn người nhận thăm hỏi/phúng viếng).
   - Nâng các nhãn chữ nhỏ 9px lên 10px cho dễ đọc trên điện thoại.
4. Nâng đồng bộ nhãn phiên bản lên v10.4 (?v=10.4, APP_VERSION, ping).
