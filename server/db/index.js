/**
 * Lớp truy cập CSDL dùng chung cho toàn backend.
 *
 * Mặc định dùng PostgreSQL thật qua `pg` (DATABASE_URL — trên Vercel là Neon Postgres).
 * Khi chạy trên máy cá nhân mà chưa có DATABASE_URL, server/local.js gắn driver PGlite
 * (Postgres nhúng, lưu ở thư mục .data/) qua setDriver() — cùng SQL, cùng hành vi.
 *
 * Driver = { query(text, params) -> { rows }, exec(sql), transaction(fn), close() }.
 */
import pg from 'pg';
import { SCHEMA_SQL } from './schema.js';

let driver = null;

export function setDriver(customDriver) {
  driver = customDriver;
}

function createPgDriver() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('Chưa cấu hình biến môi trường DATABASE_URL.');
  }
  // Serverless: mỗi instance chỉ giữ vài kết nối, Neon pooler lo phần còn lại.
  const pool = new pg.Pool({ connectionString, max: 3, idleTimeoutMillis: 10_000 });
  return {
    query: (text, params) => pool.query(text, params),
    exec: (sql) => pool.query(sql),
    async transaction(fn) {
      const client = await pool.connect();
      try {
        await client.query('BEGIN');
        const result = await fn({ query: (text, params) => client.query(text, params) });
        await client.query('COMMIT');
        return result;
      } catch (err) {
        await client.query('ROLLBACK').catch(() => {});
        throw err;
      } finally {
        client.release();
      }
    },
    close: () => pool.end(),
  };
}

function getDriver() {
  if (!driver) driver = createPgDriver();
  return driver;
}

export const db = {
  query: (text, params) => getDriver().query(text, params),
  exec: (sql) => getDriver().exec(sql),
  /** fn nhận `tx` có tx.query(...) — mọi câu lệnh trong fn chạy chung 1 transaction. */
  transaction: (fn) => getDriver().transaction(fn),
  close: () => (driver ? driver.close() : Promise.resolve()),
};

export async function migrate() {
  await db.exec(SCHEMA_SQL);
}
