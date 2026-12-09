# Task list — FVN Landing + CMS

Phân công theo vai trò xem [docs/ROLES.md](docs/ROLES.md). Bối cảnh kỹ thuật xem [docs/SRS.md](docs/SRS.md).

## Đã xong (A)

- [x] Giải nén và rà soát mã nguồn `FVN-Landing-CMS.zip`
- [x] Build + chạy test local (`npm ci`, `npm run build`, `node chay-fvn.mjs`) — landing & `/admin` OK
- [x] Khởi tạo git, push lên `github.com/hoangvietfc-designer/fvn-ldp-cms`
- [x] Deploy bản tĩnh (public/ only) lên Vercel tạm thời
- [x] Viết SRS, phân vai trò A/B, tài liệu bàn giao nội bộ
- [x] Nối CMS vào Supabase Postgres thật (thay D1/R2), gate `/admin` bằng Basic Auth tạm, đã test đọc/ghi thật trên Supabase

## Đã xong (B — Front-end)

- [x] Rà soát giao diện landing page trên các breakpoint (mobile/tablet/desktop)

- [x] Rà soát nội dung và ảnh trên 8 trang chi tiết (2 sản phẩm, 3 công trình, 3 bài viết)

## Đang chờ (B — Front-end)

**→ Giao cho B làm tiếp từ đây.** Backend đã lên thật (Supabase + Vercel), có thể test UI trực tiếp trên domain thật thay vì chỉ chạy local:
- Landing page: https://fvn-ldp-cms.vercel.app/
- CMS admin (để xem nội dung CMS ảnh hưởng UI thế nào): https://fvn-ldp-cms.vercel.app/admin — hỏi A xin tài khoản đăng nhập tạm.

- [ ] Kiểm tra và tinh chỉnh các marker `<!--cms:key-->` theo quy tắc trong `docs/ROLES.md` nếu cần đổi layout quanh nội dung CMS
- [ ] Test lại giao diện trên domain thật (link ở trên) sau khi CMS publish nội dung thật, không chỉ fallback tĩnh
- [ ] Báo A nếu cần route API mới hoặc đổi field dữ liệu nào đó cho giao diện

## Cập nhật nội dung và ảnh khi FVN cung cấp dữ liệu chính thức

### Sản phẩm

- [ ] Điền bảng quy cách riêng cho Tomato và Economy theo catalogue đã duyệt, gồm mã mẫu, kích thước và độ dày.
- [ ] Thay ảnh toàn mẫu và ảnh cận vân ở đầu trang Tomato (`mau-go-am.webp`, `van-go-nau-do.webp`) và Economy (`mau-go-sang.webp`, `van-go-sang.webp`) bằng ảnh đúng dòng và mã màu.
- [ ] Cập nhật bảng màu riêng cho từng dòng. Bộ ảnh tham khảo hiện dùng chung gồm Trắc, Hương, Sồi nâu, Lim và Sồi vàng. Điền mã chính thức và thay ảnh theo danh sách FVN duyệt.
- [ ] Cập nhật khối **Công trình ứng dụng** trên hai trang theo dòng và mã lam thực tế của từng công trình.

### Công trình

- [ ] **Nhà phố hiện đại** — điền địa điểm, dòng và mã lam. Cập nhật ảnh toàn cảnh `nha-pho-ban-cong.webp` và ảnh cận `chi-tiet-nha-pho.webp` bằng ảnh đã duyệt.
- [ ] **Nhà mái Nhật** — điền địa điểm, dòng và mã lam. Cập nhật ảnh toàn cảnh `nha-mai-nhat.webp` và ảnh cận `chi-tiet-tran-hien.webp` bằng ảnh đã duyệt.
- [ ] **Nhà một tầng có hiên rộng** — điền địa điểm, dòng và mã lam. Cập nhật ảnh toàn cảnh `nha-hien-rong.webp` và ảnh cận `chi-tiet-hien-rong.webp` bằng ảnh đã duyệt.

### Bài viết

- [ ] **Cách chọn tông vân gỗ cho trần hiên** — thay ảnh bìa bảng màu tham khảo `bang-mau.webp` và cập nhật chú thích theo bộ màu chính thức.
- [ ] **Xem gì khi quan sát lam trên công trình?** — cập nhật ảnh bìa `chi-tiet-nha-pho.webp` và ảnh toàn cảnh trong bài `nha-pho-ban-cong.webp` theo bộ ảnh Nhà phố hiện đại đã duyệt. Cập nhật chú thích theo dữ liệu đã xác nhận.
- [ ] **Tomato và Economy khác nhau ở đâu?** — thay ảnh bìa bộ mẫu `mau-vat-lieu.webp` và cập nhật thông tin đối chiếu quy cách theo catalogue đã duyệt.
- [ ] Đối chiếu ảnh đại diện và chú thích tại các thẻ trên trang chủ, mục **Công trình khác** và mục **Bài viết liên quan** sau khi cập nhật ảnh.

## Đang chờ (A — Backend/Infra)

- [ ] Thay Basic Auth tạm bằng xác thực CMS thật (nhiều người dùng, đổi mật khẩu được, không hard-code trong env) trước khi public rộng rãi
- [ ] Chọn & dựng VPS: Nginx + TLS, systemd/pm2, domain thật
- [ ] Đổi `seoOrigin` trong `worker/seo.js` sang domain thật, rà soát lại sitemap/canonical/OG
- [ ] Quyết định có claim lại deployment Vercel tạm hay bỏ (hết hạn nếu không claim)

## Chờ xác nhận nội dung (không phải code — theo `BAN-GIAO-FVN.md` mục 4)

- [ ] Quy cách Tomato/Economy chính thức (mã mẫu, kích thước, độ dày)
- [ ] Mã màu chính thức cho các ảnh mẫu từng dòng
- [ ] Địa điểm + dòng lam đã lắp của 3 công trình hiện có
