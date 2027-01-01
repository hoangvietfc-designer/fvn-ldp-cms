# Website công khai trên Cloudflare

Worker `fvn-ldp-cms` chạy `index.js` dưới dạng ES module với compatibility date `2025-09-01`. Binding `SITE` trỏ tới Workers KV `fvn-public-site`. Địa chỉ thử nghiệm là https://fvn-ldp-cms.fvn-lamsong.workers.dev/ và có tiêu đề HTTP X-Robots-Tag noindex để tránh lập chỉ mục trùng.

Vercel tiếp tục chạy CMS, đăng nhập và PostgreSQL. Giữ dự án Vercel hoạt động. Thay đổi đã xuất bản được lấy từ Vercel khi bộ nhớ đệm hết hạn và có truy cập. HTML, CSS và JS được lưu tại biên 120 giây. Ảnh tải lên dùng đường dẫn UUID và được đọc từ KV sau lần lưu đầu tiên. Nếu cần thu hồi ảnh, xóa cả bản gốc, khóa KV tương ứng và bộ nhớ đệm. KV chỉ lưu dữ liệu công khai, không chứa tài khoản hay bản nháp.

Các thay đổi mã Worker cần được triển khai riêng qua Cloudflare Workers. GitHub main hiện triển khai ứng dụng gốc lên Vercel. Khi thêm đường dẫn công khai mới, kiểm tra quy tắc publicPath. Tên miền chính là https://thegioilamsong.vn. Worker chuyển hướng www về tên miền chính và chỉ đặt noindex trên các địa chỉ phụ.

CMS tại https://thegioilamsong.vn/admin và /cms sử dụng phiên riêng trên tên miền chính. Worker chỉ chuyển cookie fvn_cms_session đến ứng dụng gốc cho các đường dẫn CMS, bản nháp và ảnh có phiên. Các yêu cầu này bỏ qua KV và bộ nhớ đệm. POST phải có Origin trùng tên miền chính trước khi chuyển tiếp đến Vercel. Kiểm tra bằng node --test cloudflare/index.test.js.
