# Bàn giao nội bộ — FVN Landing + CMS

Tài liệu này dành cho người tiếp nhận code trong đội (khác `BAN-GIAO-FVN.md`, vốn viết cho khách hàng không đọc code). Đọc theo thứ tự: tài liệu này → [docs/ROLES.md](ROLES.md) → [docs/SRS.md](SRS.md) → [TASKS.md](../TASKS.md).

## Đã làm (tính đến 2026-12-09)

- Đã giải nén, build (`npm ci && npm run build`) và chạy thử local (`node chay-fvn.mjs`) — landing page và `/admin` đều tải và hoạt động đúng trên Node v22.
- Đã khởi tạo git repo, push lên https://github.com/hoangvietfc-designer/fvn-ldp-cms (nhánh `main`).
- Đã deploy bản **tĩnh** (chỉ `public/`, không CMS/database) lên Vercel dạng tạm thời (`vercel deploy --temporary`, ẩn danh, hết hạn sau 60 phút trừ khi claim). Cấu hình trong `vercel.json`.

## Chưa làm / cố ý bỏ qua cho giai đoạn này

- **Không có CMS trên Vercel.** `/admin`, `/api/cms/*` trả 404 trên bản Vercel vì đó chỉ là static site. Đây là quyết định có chủ đích (ưu tiên xem landing page trước, CMS thật sẽ đợi VPS) — không phải lỗi.
- **Chưa có lớp xác thực CMS độc lập.** Bản gốc phụ thuộc hoàn toàn vào nền tảng Sites để xác thực `/admin` (xem SRS §5). Việc này phải làm trước khi mở CMS cho người ngoài dùng ở VPS.
- **Chưa có database thật cho production.** Local dùng SQLite qua `node:sqlite` (đủ cho test/demo), chưa có kế hoạch backup/scale cho VPS.
- Domain thật chưa có — `worker/seo.js` vẫn trỏ `seoOrigin` về domain cũ của bản bàn giao gốc.

## Cách chạy local

```sh
npm ci
npm run build
node chay-fvn.mjs 4173
```
Mở `http://127.0.0.1:4173/` (landing) và `http://127.0.0.1:4173/admin` (CMS, tự động là owner trên local).

## Liên kết

- Repo: https://github.com/hoangvietfc-designer/fvn-ldp-cms
- Vercel (tạm, có thể đã hết hạn): https://fleet-iodine-j8nr3ew.tmp.now — claim tại https://vercel.com/claim-deployment?code=690ac772-548c-4915-ac2c-b53ef1ed0df3
- Vercel (nếu đã liên kết project thật): https://fvn-ldp-cms.vercel.app (hiện chỉ có trang chủ, chưa có `/admin`)
