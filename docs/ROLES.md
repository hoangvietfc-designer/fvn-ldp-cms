# Vai trò & phân công

## A — Backend / hạ tầng / CMS
Phụ trách những phần đụng tới server, dữ liệu, bảo mật và triển khai:
- `worker/*.js` (routing, CMS API, xác thực, SEO).
- `drizzle/*.sql` (schema database) và toàn bộ việc đổi schema.
- Thiết kế lại lớp đăng nhập CMS khi rời nền tảng Sites (xem [SRS.md §5](SRS.md#5-xác-thực--rủi-ro-quan-trọng--đọc-trước-khi-public)).
- Build pipeline (`scripts/build.mjs`, `chay-fvn.mjs`), git, CI, deploy (Vercel tạm thời, VPS sau này).
- Theo dõi và cập nhật `docs/SRS.md`, `TASKS.md`.

**Không tự ý đổi** mà không báo B: cấu trúc marker `<!--cms:key-->` trong `public/*.html` (B cần biết để không xoá/đổi tên khi sửa giao diện), tên route API (`/api/cms/*`, `/api/contact`).

## B — Front-end
Phụ trách giao diện, trải nghiệm và nội dung trình bày trong `public/`:
- `public/index.html`, `public/style.css`, `public/nav.js`, `public/site.js`.
- Các trang chi tiết: `public/san-pham/*.html`, `public/cong-trinh/*.html`, `public/tin-tuc/*.html`.
- Responsive, hiệu ứng, chỉnh layout, tối ưu ảnh hiển thị (ảnh gốc nằm ở `public/assets/`).
- Giao diện CMS (`public/cms/admin.css`) nếu cần chỉnh style — **không sửa logic** trong `public/cms/admin.js`/`invite.js` nếu không chắc, vì chúng gọi thẳng `/api/cms/*`.

**Quy tắc bắt buộc khi sửa HTML có marker CMS:**
```html
<!--cms:hero_title-->Lam sóng vân gỗ.<!--/cms:hero_title-->
```
- Không xoá cặp marker, không đổi tên `key` ở giữa — nếu đổi, phải báo A để cập nhật field tương ứng trong `worker/cms-public.js`/`worker/cms.js`, nếu không nội dung CMS publish sẽ không chèn vào đúng chỗ nữa.
- Phần nằm GIỮA 2 marker là nội dung fallback hiển thị khi CMS chưa publish gì — sửa thoải mái miễn giữ đúng cấu trúc thẻ HTML bên trong (vì CMS có thể thay thế bằng HTML khác cùng dạng).
- Có thể thêm/sửa class, style, cấu trúc layout bao quanh marker tự do — chỉ marker + key là cố định.

## Ranh giới chung
- Mọi thay đổi route API, schema DB, hoặc cách xác thực: A quyết định, B không tự thêm fetch tới endpoint mới mà chưa có trong `worker/`.
- Mọi thay đổi asset/layout/nội dung tĩnh: B chủ động, không cần chờ A duyệt trừ khi đụng tới marker CMS.
- Trước khi đẩy code: chạy thử local bằng `node chay-fvn.mjs` để chắc cả landing lẫn `/admin` vẫn tải được, rồi mới commit.
