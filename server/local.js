/**
 * Chạy API trên máy cá nhân (npm run dev). Trên Vercel KHÔNG dùng file này — Vercel gọi
 * thẳng api/index.js.
 * - Có DATABASE_URL trong .env  -> dùng PostgreSQL đó (vd Neon dev branch).
 * - Không có                    -> dùng PGlite lưu tại .data/pglite (Postgres nhúng).
 */
import 'dotenv/config';
import { migrate, setDriver } from './db/index.js';
import { ensureInitialAdmin } from './modules/users/users.service.js';

const port = Number(process.env.API_PORT || 5190);

if (!process.env.DATABASE_URL) {
  const { createPgliteDriver } = await import('./db/pglite-driver.js');
  const dataDir = process.env.PGLITE_DIR || '.data/pglite';
  setDriver(await createPgliteDriver(dataDir));
  console.log(`[DB] Dùng PGlite (Postgres nhúng) tại ${dataDir}`);
} else {
  console.log('[DB] Dùng PostgreSQL từ DATABASE_URL');
}

await migrate();
const admin = await ensureInitialAdmin({
  username: process.env.ADMIN_USERNAME,
  password: process.env.ADMIN_PASSWORD,
});
if (admin.created) console.log(`[DB] Đã tạo tài khoản Admin đầu tiên: ${admin.user.username}`);
if (admin.missingEnv) console.warn('[DB] Chưa có Admin nào — đặt ADMIN_USERNAME/ADMIN_PASSWORD trong .env rồi chạy lại.');

const { default: app } = await import('./app.js');
app.listen(port, () => console.log(`[API] http://localhost:${port}/api`));
