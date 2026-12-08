# SRS — Đặc tả yêu cầu phần mềm FVN Landing + CMS

Tài liệu nội bộ cho đội phát triển. Khác với [BAN-GIAO-FVN.md](../BAN-GIAO-FVN.md) (bàn giao cho khách hàng), tài liệu này mô tả kỹ thuật để A/B phối hợp code tiếp.

## 1. Mục đích và phạm vi

Website giới thiệu sản phẩm lam sóng vân gỗ FVN (2 dòng Tomato, Economy), kèm CMS nội bộ để chủ sở hữu/biên tập viên tự cập nhật nội dung (trang chủ, sản phẩm, công trình, bài viết) mà không cần sửa code.

Phạm vi repo này: toàn bộ source trong `FVN-Landing-CMS/` — không gồm thư viện asset/hiệu ứng dùng chung ở thư mục `FVH/assets` (đó là kho design asset riêng, không phải dependency bắt buộc của site này).

## 2. Kiến trúc hệ thống

Một Worker/app duy nhất, định tuyến theo path, build bằng esbuild thành 1 file bundle:

```
worker/index.js        → router chính (public page, /media, /api/cms, /api/contact)
worker/cms.js           → API CMS: entries CRUD, publish/hide, dealer-requests, upload ảnh
worker/cms-access.js    → xác thực & phân quyền owner/editor, hệ thống mời biên tập viên
worker/cms-public.js    → ghép nội dung đã publish vào template HTML (public/*.html)
worker/cms-rich-text.js → hỗ trợ render rich text (Tiptap) ra HTML
worker/seo.js           → robots.txt, sitemap.xml, canonical

scripts/build.mjs  → đóng gói public/ (base64 inline) + worker/*.js → dist/server/index.js
chay-fvn.mjs        → chạy thử trên máy (Node http + node:sqlite + local_media table)
scripts/dev.mjs     → chạy dev, DB in-memory, build lại khi có thay đổi
```

Dữ liệu gốc:
- **D1** (Cloudflare SQL, binding `DB`) — bản online gốc. Local dùng `node:sqlite` (`DatabaseSync`) tương đương.
- **R2** (Cloudflare object storage, binding `CMS_MEDIA`) — ảnh upload qua CMS. Local dùng bảng `local_media` lưu BLOB trong SQLite.
- 4 migration SQL trong `drizzle/`: `dealer_requests`, `cms_entries`, `dealer_request_workflow`, `cms_editor_invites`.

## 3. Yêu cầu chức năng

### 3.1 Landing & trang chi tiết (public)
- Trang chủ `/`: hero, giới thiệu 2 dòng sản phẩm, thư viện bề mặt (chọn tông gỗ), công trình nổi bật (filter theo hạng mục), bài viết, liên hệ (hotline).
- Trang sản phẩm `/san-pham/{tomato,economy}.html`: bảng màu, quy cách, ảnh mẫu.
- Trang công trình `/cong-trinh/*.html`: ảnh ứng dụng thực tế.
- Trang tin tức `/tin-tuc/*.html`: bài viết soạn từ Tiptap.
- Nội dung các trang này **không tĩnh hoàn toàn** — `public/*.html` chứa marker `<!--cms:key-->nội_dung<!--/cms:key-->`; lúc request, `worker/cms-public.js` thay phần nằm giữa 2 marker bằng nội dung đã publish trong DB (nếu có), fallback về nội dung mẫu có sẵn trong file nếu DB rỗng.

### 3.2 CMS (`/admin`, `/cms/*`, `/api/cms/*`)
- Owner: tạo/sửa/xuất bản/ẩn nội dung, mời & thu hồi biên tập viên, xem inbox yêu cầu đại lý.
- Editor: sửa & lưu nháp, không tự xuất bản.
- Preview công khai chỉ đọc tại `/admin/preview` (không cần đăng nhập).
- Soạn bài viết dùng Tiptap (`src/cms-article-editor.js`), hỗ trợ dán từ Word, chèn ảnh/bảng, xem HTML thô.
- Upload ảnh: JPG/PNG/WebP, tối đa 2MB.

### 3.3 Form liên hệ / đại lý
- `/api/contact` (GET): trả số hotline.
- `/api/contact/requests`: đã tắt (410 Gone) — site hiện chỉ định hướng liên hệ qua hotline, không nhận form online.
- Bảng `dealer_requests` + inbox trong CMS vẫn còn trong schema (dự phòng nếu bật lại form sau).

## 4. Yêu cầu phi chức năng

- **SEO**: sitemap.xml/robots.txt động theo nội dung publish; canonical/OG dựa vào `seoOrigin` hard-code trong `worker/seo.js` — **phải đổi khi có domain thật**.
- **Hiệu năng**: ảnh/font tĩnh được inline base64 ngay trong bundle lúc build → không cần CDN asset riêng cho bản demo, nhưng khiến bundle nặng (~3.4MB) và không cache tốt bằng asset tách riêng — cân nhắc tách lại khi lên production thật.
- **Bảo mật** (xem thêm mục 5): giới hạn request body CMS 8KB, kiểm tra Content-Length, không log nội dung nhạy cảm.
- **Khả năng vận hành độc lập platform**: đây là điểm yếu nhất hiện tại — xem mục 5.

## 5. Xác thực & rủi ro (quan trọng — đọc trước khi public)

Toàn bộ phân quyền CMS dựa vào 2 header `oai-authenticated-user-id` / `oai-authenticated-user-email`, do nền tảng **Sites (OpenAI/ChatGPT, chạy trên Cloudflare)** gắn vào request sau khi "Sign in with ChatGPT". Route `/signin-with-chatgpt` cũng chỉ tồn tại ở nền tảng đó — code trong repo này không tự xử lý đăng nhập.

Hệ quả khi rời khỏi nền tảng Sites (VPS, Vercel...):
- Nếu không thay thế lớp xác thực: `/admin` sẽ không đăng nhập được (redirect vào route không tồn tại).
- Nếu bắt chước cách `chay-fvn.mjs` làm cho local (hard-code owner cho mọi request) mà lỡ public ra ngoài: **ai cũng chiếm được quyền owner CMS ngay lập tức.** Không được làm vậy ở môi trường có người ngoài truy cập được.

→ Việc bắt buộc trước khi CMS public thật: thiết kế lớp đăng nhập riêng (password, email OTP, OAuth khác...) thay cho `cms-access.js` hiện tại.

## 6. Mô hình dữ liệu (tóm tắt)

| Bảng | Vai trò |
| --- | --- |
| `cms_entries` | id, draft (JSON), published (JSON), hidden, revision, published_at, updated_at — toàn bộ nội dung trang/sản phẩm/công trình/bài viết |
| `dealer_requests` | yêu cầu đại lý: name, phone, region, message, status, internal_note |
| `cms_editor_invites` | lời mời biên tập viên: token_hash, expires_at, accepted_user_id, revoked_at |

## 7. Môi trường triển khai

| Môi trường | Trạng thái | Giới hạn |
| --- | --- | --- |
| Local (`node chay-fvn.mjs`) | Hoạt động đầy đủ (landing + CMS) | Chỉ bind 127.0.0.1, admin hard-code owner |
| Vercel (hiện tại) | Chỉ static `public/` (xem `vercel.json`) | Không có `/admin`, không CMS, không database |
| VPS (kế hoạch) | Chưa triển khai | Cần: lớp auth riêng, DB thật có backup, Nginx + TLS + systemd, đổi `seoOrigin` |

## 8. Việc còn chờ xác nhận (nội dung, không phải kỹ thuật)

Theo `BAN-GIAO-FVN.md` mục 4: quy cách Tomato/Economy (mã mẫu, kích thước, độ dày), mã màu chính thức cho 5 ảnh mẫu mỗi dòng, địa điểm + dòng lam đã lắp ở 3 công trình hiện có.
