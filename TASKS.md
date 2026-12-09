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

## Đang chờ (B — Front-end)

**→ Giao cho B làm tiếp từ đây.** Backend đã lên thật (Supabase + Vercel), có thể test UI trực tiếp trên domain thật thay vì chỉ chạy local:
- Landing page: https://fvn-ldp-cms.vercel.app/
- CMS admin (để xem nội dung CMS ảnh hưởng UI thế nào): https://fvn-ldp-cms.vercel.app/admin — hỏi A xin tài khoản đăng nhập tạm.

- [ ] Rà soát 3 trang công trình, 2 trang sản phẩm, 3 bài viết — nội dung/ảnh hiện tại là placeholder, chờ thay bằng nội dung chính thức khi có
- [ ] Kiểm tra và tinh chỉnh các marker `<!--cms:key-->` theo quy tắc trong `docs/ROLES.md` nếu cần đổi layout quanh nội dung CMS
- [ ] Test lại giao diện trên domain thật (link ở trên) sau khi CMS publish nội dung thật, không chỉ fallback tĩnh
- [ ] Báo A nếu cần route API mới hoặc đổi field dữ liệu nào đó cho giao diện

## Đang chờ (A — Backend/Infra)

- [ ] Thay Basic Auth tạm bằng xác thực CMS thật (nhiều người dùng, đổi mật khẩu được, không hard-code trong env) trước khi public rộng rãi
- [ ] Chọn & dựng VPS: Nginx + TLS, systemd/pm2, domain thật
- [ ] Đổi `seoOrigin` trong `worker/seo.js` sang domain thật, rà soát lại sitemap/canonical/OG
- [ ] Quyết định có claim lại deployment Vercel tạm hay bỏ (hết hạn nếu không claim)

## Chờ xác nhận nội dung (không phải code — theo `BAN-GIAO-FVN.md` mục 4)

- [ ] Quy cách Tomato/Economy chính thức (mã mẫu, kích thước, độ dày)
- [ ] Mã màu chính thức cho các ảnh mẫu từng dòng
- [ ] Địa điểm + dòng lam đã lắp của 3 công trình hiện có
