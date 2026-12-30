/**
 * Driver PGlite (PostgreSQL chạy nhúng trong Node) — CHỈ dùng khi chạy trên máy cá nhân
 * hoặc khi kiểm thử, để không phải cài PostgreSQL. Trên Vercel luôn dùng DATABASE_URL.
 * dataDir = undefined -> CSDL trong bộ nhớ (dùng cho test, tắt là mất).
 */
import { mkdirSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';

export async function createPgliteDriver(dataDir) {
  // PGlite không tự tạo thư mục cha (vd .data/ chưa có ở lần chạy đầu tiên trên máy mới).
  if (dataDir) mkdirSync(dataDir, { recursive: true });
  const pglite = dataDir ? new PGlite(dataDir) : new PGlite();
  await pglite.waitReady;
  return {
    query: (text, params) => pglite.query(text, params),
    exec: (sql) => pglite.exec(sql),
    transaction: (fn) => pglite.transaction((tx) => fn({ query: (text, params) => tx.query(text, params) })),
    close: () => pglite.close(),
  };
}
