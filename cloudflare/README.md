# FVN trên Cloudflare Workers

Website và CMS chính tại https://thegioilamsong.vn và https://thegioilamsong.vn/admin. Tệp native.js chạy trực tiếp trên Workers và không chuyển tiếp đến Vercel. Bản legacy-proxy.js chỉ lưu để tham khảo cấu hình trước chuyển đổi.

## Triển khai

Dùng Node 24, npm ci, rồi chạy các lệnh sau từ thư mục dự án.

```sh
node scripts/build-edge.mjs
node scripts/check-edge.mjs
node scripts/check-presentation.mjs
npx wrangler deploy
```

Git push không tự triển khai lên Cloudflare. Giữ nguyên secret SESSION_KEY, binding DB (D1) và MEDIA (KV) của Worker. Thay SESSION_KEY sẽ kết thúc các phiên đăng nhập. Không ghi khóa vào Git.

## Dữ liệu

D1 chứa nội dung, bản nháp, tài khoản, lời mời và hồ sơ đại lý. Ảnh CMS dùng KV, khóa là UUID. Ảnh mới có thể cần thời gian đồng bộ giữa các khu vực. Mỗi ảnh tối đa 2 MB. Không xóa ảnh đang được dùng. schema.sql dùng để tạo cơ sở dữ liệu trống cho kiểm thử. Không chạy lại trên production. Bảng snapshot_* giữ bản sao ở thời điểm chuyển đổi và media_manifest giữ mã kiểm tra ảnh. Sao lưu D1 và KV riêng, giữ kín vì có dữ liệu quản trị. Khi cần khôi phục mã, dùng lịch sử phiên bản Worker đã chạy D1. Vercel cũ không đồng bộ các thay đổi sau khi chuyển đổi.

## Banner

Trong CMS mở Trang chủ → Banner. Mỗi slide có ảnh máy tính 1920 × 800 và ảnh điện thoại 1080 × 1350. Nếu thiếu ảnh điện thoại, trình duyệt cắt hai bên ảnh máy tính. Nội dung bên dưới banner mặc định tắt và có thể bật lại.
