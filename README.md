# FVN Landing Page và CMS

Bản chính dùng Cloudflare Workers, D1 và KV. Xem [hướng dẫn triển khai](cloudflare/README.md). Thông tin Vercel chỉ dành cho hệ thống cũ.

Giao diện website phiên bản 23. Gồm landing page, trang chi tiết Tomato và Economy, công trình, tin tức, CMS quản trị và trình soạn thảo Tiptap. Ảnh và phông Be Vietnam Pro đã nằm trong gói.

Xem [BAN-GIAO-FVN.md](BAN-GIAO-FVN.md) để biết link online, quyền biên tập, cấu hình triển khai, sao lưu và các dữ liệu cần xác nhận.

## Chạy trên máy tính

1. Cài Node.js 24 nếu máy chưa có.
2. Giải nén ZIP và mở Terminal hoặc PowerShell trong thư mục `FVN-Landing-CMS`.
3. Chạy lệnh sau và giữ cửa sổ Terminal đang mở.

```sh
node chay-fvn.mjs
```

| Trang | Địa chỉ trên máy của bạn |
| --- | --- |
| Landing page | http://127.0.0.1:4173/ |
| CMS có quyền chỉnh sửa | http://127.0.0.1:4173/admin |
| CMS ở chế độ chỉ đọc | http://127.0.0.1:4173/admin/preview |

Bản chạy trên máy dùng quyền quản trị cục bộ để bạn chỉnh sửa, lưu nháp và xuất bản lên landing page cục bộ. Nội dung và ảnh thêm trên máy được lưu trong `.fvn-local/cms.sqlite` sau khi đóng ứng dụng. Bản cục bộ và website đang online dùng dữ liệu riêng. Khi mở lần đầu, ứng dụng hiển thị nội dung đang công khai của FVN tại thời điểm đóng gói.

Nếu cổng mặc định đang được dùng, chạy `node chay-fvn.mjs 4180` rồi thay `4173` bằng `4180` trong các địa chỉ trên.

## Sửa mã nguồn

- `public/` chứa landing page, các trang chi tiết, giao diện CMS và tài nguyên.
- `src/` chứa trình soạn thảo Tiptap.
- `worker/` chứa xử lý nội dung, phân quyền, kết xuất bài viết và SEO.
- `drizzle/` chứa cấu trúc cơ sở dữ liệu.

Gói ZIP có sẵn bản build nên có thể khởi động ngay sau khi giải nén. Sau khi sửa mã nguồn, chạy hai lệnh dưới đây để tạo lại bản build, rồi khởi động lại bằng `node chay-fvn.mjs`.

```sh
npm ci
npm run build
```

Trình chạy `chay-fvn.mjs` chỉ dùng trên máy tính. Khi triển khai online, dùng bản build Worker với cơ sở dữ liệu D1, kho ảnh R2 và cấu hình xác thực của môi trường hosting.

## Quản lý tài khoản trên bản Vercel

Áp dụng migration Postgres bằng `node scripts/migrate.mjs` với `DATABASE_URL` của môi trường triển khai. Migration `0005_cms_accounts.sql` tạo bảng tài khoản trong schema riêng của CMS.

Đăng nhập tại `/admin` bằng tài khoản chủ sở hữu đã cấu hình qua `CMS_ADMIN_USER` và `CMS_ADMIN_PASSWORD`. Mục **Tài khoản CMS** cho phép chủ sở hữu thêm quản trị viên, đặt lại mật khẩu, vô hiệu hóa hoặc kích hoạt lại tài khoản. Quản trị viên đăng nhập bằng tài khoản riêng để chỉnh sửa và xuất bản nội dung. Khi đặt lại mật khẩu hoặc vô hiệu hóa tài khoản, các phiên đăng nhập cũ của tài khoản đó hết hiệu lực.

## Chỉnh mục Đăng ký đại lý

Trong CMS, mở **Trang chủ → Chính sách và quyền lợi đại lý** để chỉnh tiêu đề và từng mục. Nhóm **Đăng ký đại lý** quản lý phần giới thiệu và hướng dẫn khi gọi. Nhóm **Hotline** quản lý số điện thoại. Nhãn trong menu nằm ở **Toàn website → Điều hướng và nút đại lý**.
