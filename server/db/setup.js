/**
 * npm run db:setup — tạo bảng + tài khoản Admin đầu tiên trên CSDL production (Neon).
 * Chạy 1 lần sau khi tạo database, chạy lại cũng an toàn (không tạo trùng).
 *
 *   DATABASE_URL=... ADMIN_USERNAME=admin ADMIN_PASSWORD=... npm run db:setup
 */
import 'dotenv/config';
import { db, migrate } from './index.js';
import { ensureInitialAdmin } from '../modules/users/users.service.js';

if (!process.env.DATABASE_URL) {
  console.error('Thiếu DATABASE_URL.');
  process.exit(1);
}

try {
  await migrate();
  console.log('Đã tạo/cập nhật bảng.');
  const result = await ensureInitialAdmin({
    username: process.env.ADMIN_USERNAME,
    password: process.env.ADMIN_PASSWORD,
  });
  if (result.created) console.log(`Đã tạo Admin: ${result.user.username}`);
  else if (result.missingEnv) console.warn('Chưa có Admin — cần đặt ADMIN_USERNAME và ADMIN_PASSWORD.');
  else console.log('Đã có Admin, bỏ qua bước tạo Admin.');
} finally {
  await db.close();
}
