# Bàn giao website FVN

Ngày 08/12/2026 · Website phiên bản 19 · Mã nguồn `0a61347377468f9feb9182d6e942063065eb03dc`

## 1. Link và phạm vi gói bàn giao

| Mục | Link hoặc vị trí |
| --- | --- |
| Landing page đang chạy | [Trang chủ FVN](https://fvn-tomato-economy.onecus-crm-9497.chatgpt.site/) |
| CMS để chỉnh sửa | [Quản trị FVN](https://fvn-tomato-economy.onecus-crm-9497.chatgpt.site/admin) |
| CMS xem thử công khai | [Preview chỉ đọc](https://fvn-tomato-economy.onecus-crm-9497.chatgpt.site/admin/preview) |
| Hướng dẫn mở trên máy tính | [README.md](README.md) |
| Dữ liệu ban đầu | `worker/cms-seed.json` |
| Bản build đi kèm | `dist/server/index.js` |

Ảnh, phông Be Vietnam Pro, landing page, trình soạn thảo Tiptap và cấu trúc cơ sở dữ liệu đều có trong ZIP. Bản chạy trên máy được đối chiếu với dữ liệu công khai, gồm hai dòng sản phẩm, ba công trình và ba bài viết tại ngày bàn giao.

## 2. Quyền truy cập và quy trình biên tập

| Vai trò | Có thể làm gì |
| --- | --- |
| Chủ sở hữu CMS | Tạo và sửa nội dung, xuất bản, ẩn mục đã đăng, mời và thu hồi quyền biên tập. |
| Biên tập viên | Chỉnh sửa, lưu nháp và xem bản nháp. Chủ sở hữu duyệt và xuất bản. |
| Khách xem preview công khai | Xem giao diện CMS và nội dung đã xuất bản ở chế độ chỉ đọc. |

- **Mời biên tập viên.** Chủ sở hữu đăng nhập tại `/admin`, chọn **Mời biên tập viên**, tạo link mời và gửi riêng cho người nhận. Người nhận đăng nhập ChatGPT để nhận quyền. Link dành cho một tài khoản và có hiệu lực 7 ngày để nhận lời mời. Chủ sở hữu có thể chọn **Thu hồi** trong cùng hộp thoại.
- **Chỉnh trang chủ.** Vào **Trang chủ → Bố cục trang chủ**. Kéo tay nắm hoặc dùng nút **Lên / Xuống** để đổi thứ tự. Bật các khối cần hiển thị rồi lưu nháp để xem trước. Phần liên hệ lấy số hotline và có thể gắn ảnh dẫn đến trang chi tiết công trình.
- **Sản phẩm và công trình.** Trong **Sản phẩm**, dùng **Thêm sản phẩm**. Trong **Công trình**, dùng **Tạo mới**. Điền nội dung, ảnh, mô tả ảnh và liên kết ứng dụng. Với Tomato và Economy, nhập bảng màu và quy cách riêng theo catalogue đã duyệt. Chủ sở hữu có thể dùng **Ẩn khỏi website** rồi xuất bản lại khi cần.
- **Bài viết.** Chọn **Tạo bài viết**, nhập tiêu đề, ảnh bìa, đoạn giới thiệu và các mục nội dung. Tiptap hỗ trợ soạn thảo, dán định dạng cơ bản từ Word, chèn ảnh, bảng và xem mã HTML. Ảnh tải qua CMS dùng JPG, PNG hoặc WebP, tối đa 2 MB.
- **Duyệt nội dung.** Dùng **Lưu bản nháp → Xem bản nháp** để kiểm tra. Sau khi chủ sở hữu chọn **Xuất bản**, mở **Xem trang đã đăng** để đối chiếu nội dung công khai. Nếu CMS báo có phiên bản mới hơn, sao chép phần đang soạn trước khi tải lại bản hiện tại.

## 3. Triển khai và dữ liệu

- **Build.** Dùng Node.js 24. Sau khi sửa mã nguồn, chạy `npm ci` rồi `npm run build`. Chạy `node chay-fvn.mjs` để kiểm tra landing page và CMS trên máy. Trình chạy cục bộ chỉ lắng nghe trên `127.0.0.1` và dùng tài khoản quản trị mô phỏng.
- **Website online.** Worker dùng cấu hình `.openai/hosting.json`, cơ sở dữ liệu D1 với binding `DB`, kho ảnh R2 với binding `CMS_MEDIA`, và các migration SQL trong `drizzle/`. Khi cập nhật Site hiện tại, dùng kho mã nguồn gắn với dự án và quy trình phát hành của Sites. Giữ các binding hiện có để giữ dữ liệu. Mỗi thay đổi schema cần migration mới theo thứ tự.
- **Xác thực online.** Site dùng cơ chế đăng nhập và định danh người dùng của Sites. Đặt email chủ sở hữu CMS qua cấu hình máy chủ `CMS_ADMIN_EMAIL`. Mã nguồn cũng nhận `CMS_INITIAL_EDITOR_INVITE` cho luồng khởi tạo tùy chọn. Các giá trị môi trường, tài khoản và link mời được quản lý ngoài ZIP. Nếu chuyển sang nền tảng khác, đội kỹ thuật cần tích hợp xác thực tin cậy của nền tảng đó trước khi mở CMS.
- **Tên miền và SEO.** Nếu đổi tên miền, cập nhật `seoOrigin` trong `worker/seo.js`, rà soát các liên kết tuyệt đối và kiểm tra lại canonical, Open Graph, `robots.txt` và `sitemap.xml` trên tên miền mới. Sau khi phát hành, kiểm tra landing page, trang chi tiết, hotline, đăng nhập CMS và quyền lưu nháp/xuất bản.
- **Sao lưu trên máy.** Dừng ứng dụng rồi sao chép `.fvn-local/cms.sqlite`. File này chứa cả nội dung cục bộ và ảnh tải lên. Để khôi phục, dừng ứng dụng, giữ một bản của file hiện tại, đặt bản sao lưu vào cùng vị trí rồi mở lại ứng dụng.
- **Sao lưu hoặc chuyển website online.** Bản sao cần đúng phiên bản mã nguồn, dữ liệu D1 và ảnh tải lên trong R2. Khi chỉ chuyển nội dung, giữ khóa ảnh để các đường dẫn `/media/…` tiếp tục hoạt động. Thiết lập quyền người dùng trên nền tảng đích và thử khôi phục ở môi trường kiểm thử trước khi chuyển tên miền. ZIP bàn giao có nội dung đã công khai và tài nguyên đi kèm. Bản nháp online, dữ liệu phân quyền, hồ sơ đại lý và dữ liệu kho ảnh riêng cần được xử lý riêng bởi người có quyền.

## 4. Nội dung FVN cần xác nhận

| Hạng mục | Tình trạng tại ngày bàn giao |
| --- | --- |
| Quy cách Tomato và Economy | CMS có hai bảng riêng. Mã mẫu, kích thước và độ dày đang chờ catalogue chính thức. |
| Bảng màu | Mỗi dòng có năm ảnh mẫu tham khảo. Mã màu và danh sách mẫu áp dụng cho từng dòng đang chờ đối chiếu. |
| Công trình | Có ba trang ảnh ứng dụng. Địa điểm và dòng lam đã lắp đang chờ xác nhận. |
| Liên hệ đại lý | Website hiển thị hotline **+84 96 933 6011** theo yêu cầu liên hệ qua điện thoại. |

Gói ZIP đã được chạy thử từ bản giải nén. Landing page, các trang chi tiết, CMS, trình soạn thảo và preview đều tải được. Đã kiểm tra bản nháp và ảnh mới vẫn còn sau khi dừng rồi mở lại ứng dụng.
