# Nhịp Ngày — Web Quản Lý Thời Gian 365 Ngày

Ứng dụng web quản lý thời gian từng ngày trực quan (lịch khung 24 giờ, kéo thả đổi giờ, Pomodoro, nhật ký cuối ngày, thống kê tuần), hỗ trợ **lưu trữ toàn bộ 365 ngày** và **đề xuất áp dụng thay đổi cho tất cả các ngày tiếp theo**.

## Kiến trúc lưu trữ 365 ngày (tối ưu cho GitHub + Vercel)

1. **Lưu cục bộ tốc độ cao bằng IndexedDB (`NhipNgay365DB`):**
   - Không bị giới hạn 5 MB như `localStorage`, lưu mượt mà 365 ngày (thậm chí nhiều năm) với dữ liệu tổ chức theo từng ngày (`tasksByDate`) và mã chuỗi (`seriesId`).
   - Hoạt động ngay cả khi offline hoặc mở trực tiếp file `index.html`.
2. **Đồng bộ Cloud miễn phí giữa máy tính & điện thoại trên Vercel (`/api/sync`):**
   - Serverless Function không cần thư viện ngoài, kết nối trực tiếp **Upstash Redis / Vercel KV** qua biến môi trường.
   - Bảo vệ dữ liệu riêng tư bằng **Mã đồng bộ cá nhân (Sync Key)** do chính bạn đặt.
3. **Sao lưu thủ công:** Xuất / Nhập toàn bộ 365 ngày thành file `.json` bất cứ lúc nào.

## Tính năng chỉnh 1 ngày & đề xuất cho các ngày tiếp theo

- **Khi thêm, sửa, kéo đổi giờ, kéo đổi thời lượng hoặc xóa 1 việc:** Thanh đề xuất nổi xuất hiện ngay lập tức với các lựa chọn 1 chạm:
  - *Áp dụng cho tất cả các ngày tiếp theo* (đến hết chu kỳ 365 ngày)
  - *Chỉ các ngày cùng thứ* (ví dụ: tất cả các Thứ Ba tiếp theo)
  - *Đồng bộ cả ngày này sang các ngày tiếp theo* (chế độ **Ghi đè** hoặc **Cập nhật thông minh giữ lại việc riêng của từng ngày**)
  - *Chỉ ngày này* (không ảnh hưởng ngày khác)
- **Hoàn tác (Undo):** Mọi thao tác cập nhật hàng loạt đều có nút **Hoàn tác** ngay trong thông báo.
- **Bản đồ 365 ngày (12 tháng):** Xem nhanh toàn bộ chu kỳ 365 ngày và nhấp vào bất kỳ ô ngày nào để chỉnh riêng ngày đó.

## Hướng dẫn đưa lên GitHub và Deploy bằng Vercel

### Bước 1: Đẩy mã nguồn lên GitHub
```bash
git init
git add .
git commit -m "Initial commit: Nhip Ngay 365-day time manager"
git branch -M main
git remote add origin https://github.com/<ten-tai-khoan>/<ten-repo>.git
git push -u origin main
```

### Bước 2: Deploy trên Vercel
1. Truy cập [vercel.com](https://vercel.com) → chọn **Add New… → Project**.
2. Chọn repository GitHub bạn vừa tạo → bấm **Deploy** (không cần điền lệnh build vì ứng dụng chạy thuần HTML/CSS/JS + Serverless API).

### Bước 3 (Khuyên dùng): Bật Đồng bộ Cloud 365 ngày miễn phí giữa máy tính & điện thoại
1. Trong trang dự án trên Vercel, mở tab **Storage** → **Create Database** → chọn **Upstash Redis** (gói Free 256 MB).
2. Chọn **Connect Project** để Vercel tự động gắn biến môi trường (`KV_REST_API_URL` / `UPSTASH_REDIS_REST_URL` và token).
3. Vào tab **Deployments** → **Redeploy**.
4. Mở trang web đã deploy → bấm vào trạng thái **Lưu 365 ngày** ở góc dưới bên trái → nhập **Mã đồng bộ cá nhân** (tối thiểu 6 ký tự) dùng chung trên mọi thiết bị.
