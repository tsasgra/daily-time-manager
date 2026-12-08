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

---

## Cài app lên iPhone (PWA) & Thông báo đẩy thật (Web Push + QStash)

Từ **iOS 16.4 trở lên**, Nhịp Ngày có thể cài thẳng ra Màn hình chính như một ứng dụng độc lập (toàn màn hình, không thanh địa chỉ) và gửi **thông báo đẩy thật của iOS** trực tiếp qua **Web Push** ngay trên màn hình khóa trước mỗi việc trong lịch (cơ chế thông báo duy nhất của ứng dụng).

### 1. Các biến môi trường cần thêm trên Vercel

Vào dự án trên Vercel → **Settings → Environment Variables**, đảm bảo có đủ các nhóm biến sau (chọn áp dụng cho cả *Production*, *Preview*, *Development*):

#### A. Upstash Redis (đã tự gắn nếu làm Bước 3)
- `KV_REST_API_URL` (hoặc `UPSTASH_REDIS_REST_URL`)
- `KV_REST_API_TOKEN` (hoặc `UPSTASH_REDIS_REST_TOKEN`)

#### B. Khóa VAPID cho Web Push
Chạy lệnh sau trên máy tính để tạo cặp khóa VAPID miễn phí:
```bash
npx web-push generate-vapid-keys
```
Lệnh sẽ in ra **Public Key** và **Private Key**. Thêm 3 biến sau lên Vercel:
- `VAPID_PUBLIC_KEY` — chuỗi Public Key vừa tạo.
- `VAPID_PRIVATE_KEY` — chuỗi Private Key vừa tạo (giữ bí mật).
- `VAPID_SUBJECT` — địa chỉ liên hệ dạng `mailto:email-cua-ban@gmail.com`.

#### C. Upstash QStash (hẹn giờ bắn thông báo chính xác từng phút)
1. Trong Vercel → tab **Storage** (hoặc truy cập trực tiếp [console.upstash.com/qstash](https://console.upstash.com/qstash) cùng tài khoản Upstash đang dùng cho Redis).
2. Mở tab **QStash** → copy 3 thông số trong mục **REST API / Signing Keys** và thêm vào Vercel Environment Variables (hoặc dùng nút Connect Project trên Vercel Marketplace để gắn tự động):
   - `QSTASH_TOKEN`
   - `QSTASH_CURRENT_SIGNING_KEY`
   - `QSTASH_NEXT_SIGNING_KEY`
3. Sau khi lưu đủ biến môi trường, vào tab **Deployments → Redeploy** để áp dụng.

### 2. Cách cài app và bật thông báo trên iPhone

1. Mở trang web Nhịp Ngày bằng trình duyệt **Safari** trên iPhone (iOS 16.4+).
2. Bấm nút **Chia sẻ ⎋** ở thanh công cụ dưới cùng của Safari → chọn **Thêm vào MH chính (Add to Home Screen)** → bấm **Thêm**.
3. Quay ra màn hình chính iPhone, **mở Nhịp Ngày từ icon màu cam** vừa thêm.
4. Vào mục **Lưu 365 ngày** ở thanh bên → đặt **Mã đồng bộ cá nhân** (tối thiểu 6 ký tự) và bấm **Lưu mã & Kiểm tra** (hoặc **Đẩy 365 ngày lên Cloud**).
5. Mở mục **Thông báo về iPhone** → tại khối **Thông báo trực tiếp trên iPhone (khuyên dùng)** trên cùng, chọn thời gian nhắc trước (mặc định 5 phút) → bấm **Bật thông báo** → chọn **Cho phép (Allow)** khi iOS hỏi quyền.
6. Bấm **Gửi thử** rồi khóa màn hình để kiểm tra thông báo hiện ngay trên màn hình khóa iPhone.
