# Project Rules — Obsidian Antigravity

## Ngôn ngữ phản hồi (Response Language)
- Luôn giao tiếp, giải thích, lập kế hoạch và viết báo cáo/artifact cho người dùng bằng **Tiếng Việt** trong dự án này (ghi đè quy tắc tiếng Anh mặc định ở cấp toàn cục).
- Giữ nguyên tiếng Anh cho mã nguồn, tên biến/hàm/class, commit message theo chuẩn Conventional Commits, và các chuỗi giao diện tiếng Anh (`src/i18n/locales/en.ts`) theo chuẩn `eslint-plugin-obsidianmd`.

## Quy trình sau mỗi lần chỉnh sửa (Post-Edit Build, Vault Sync & Git Push)
- Sau mỗi lần chỉnh sửa mã nguồn hoặc cấu hình plugin trong dự án này, luôn tự động thực hiện đầy đủ các bước sau trước khi báo hoàn thành:
  1. **Kiểm chứng chất lượng:** Chạy `npm run typecheck`, `npm test`, và `npx eslint src/ --max-warnings=0`.
  2. **Build & đồng bộ toàn bộ Obsidian vault trên máy:** Chạy `npm run build:sync` (tương đương `npm run build && npm run sync:vaults`) để đóng gói `main.js` mới nhất và tự động đồng bộ `main.js`, `manifest.json`, `styles.css` tới tất cả các Obsidian vault đã đăng ký trên máy (giữ nguyên `data.json`).
  3. **Commit & Push lên `origin`:** Commit các thay đổi bằng Conventional Commits và đẩy lên remote `origin` (`git push origin main`).

