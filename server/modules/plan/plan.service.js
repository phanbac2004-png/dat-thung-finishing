/**
 * Plan sản xuất — nguồn danh sách Line và JO hợp lệ cho form đặt thùng.
 *
 * Quy tắc lấy y hệt hệ thống Tẩy Bẩn (PlanSync.gs):
 *  - LINE  = phần số đầu của cột "Resource Name" trong sheet "Plan" (vd "04AB" -> "4").
 *            Mã không có số đầu (BACKUP, ODL, Sample Line, Onhold...) bị bỏ qua.
 *  - JO    = cột "JO No" (đầy đủ, vd "26M02246AE79"); jo_short = bỏ 4 ký tự cuối
 *            ("26M02246"). Công nhân nhập JO đầy đủ hoặc JO rút gọn đều được chấp nhận.
 *
 * Trình duyệt của Admin chỉ đọc 2 cột thô (Resource Name, JO No) từ file Excel rồi gửi
 * lên; việc suy ra Line/JO và loại trùng do server làm, để quy tắc chỉ nằm ở 1 chỗ.
 * (File Plan ~5 MB vượt giới hạn body 4.5 MB của Vercel nên không upload nguyên file.)
 */
import { db } from '../../db/index.js';
import { badRequest } from '../../utils/errors.js';
import { normalizeJo, requiredString } from '../../utils/validation.js';

const MAX_ROWS = 100_000;

export function deriveLineFromResource(resourceName) {
  const match = String(resourceName ?? '').trim().match(/^(\d+)/);
  return match ? String(parseInt(match[1], 10)) : null;
}

export function deriveJoShort(joFull) {
  const s = normalizeJo(joFull);
  return s.length > 4 ? s.slice(0, -4) : s;
}

/** Sắp xếp Line theo số (1, 2, ..., 10), Line chữ (nếu có) xếp sau. */
export function compareLines(a, b) {
  const an = Number(a);
  const bn = Number(b);
  const aNum = /^\d+$/.test(a);
  const bNum = /^\d+$/.test(b);
  if (aNum && bNum) return an - bn;
  if (aNum) return -1;
  if (bNum) return 1;
  return a.localeCompare(b);
}

export async function importPlan(actor, input) {
  const fileName = requiredString(input?.fileName, 'Tên file', { max: 255 });
  const rows = input?.rows;
  if (!Array.isArray(rows) || rows.length === 0) throw badRequest('File Plan không có dòng dữ liệu nào.');
  if (rows.length > MAX_ROWS) throw badRequest(`File Plan quá lớn (tối đa ${MAX_ROWS} dòng).`);

  const seen = new Set();
  const lines = [];
  const jos = [];
  const shorts = [];
  let skipped = 0;

  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const joFull = normalizeJo(row.jo);
    if (!String(row.resource ?? '').trim() || !joFull) continue; // dòng trống — bỏ qua im lặng như Tẩy Bẩn
    const line = deriveLineFromResource(row.resource);
    // Resource không có số đầu (BACKUP, ODL, Sample Line...) hoặc JO dài bất thường.
    if (!line || joFull.length > 50) { skipped++; continue; }
    const key = `${line}|${joFull}`;
    if (seen.has(key)) continue; // cùng 1 JO có nhiều dòng trong Plan — không tính là bỏ qua
    seen.add(key);
    lines.push(line);
    jos.push(joFull);
    shorts.push(deriveJoShort(joFull));
  }

  if (lines.length === 0) {
    throw badRequest('Không đọc được Line/JO hợp lệ nào. Kiểm tra lại cột "Resource Name" và "JO No" trong sheet "Plan".');
  }
  const lineCount = new Set(lines).size;

  await db.transaction(async (tx) => {
    await tx.query('DELETE FROM plan_items');
    await tx.query(
      `INSERT INTO plan_items (line, jo_full, jo_short)
       SELECT * FROM unnest($1::text[], $2::text[], $3::text[])`,
      [lines, jos, shorts],
    );
    await tx.query(
      `INSERT INTO plan_imports (file_name, jo_count, line_count, skipped_count, imported_by)
       VALUES ($1, $2, $3, $4, $5)`,
      [fileName, lines.length, lineCount, skipped, actor.id],
    );
  });

  return { joCount: lines.length, lineCount, skipped };
}

export async function getPlanStatus() {
  const [last, perLine] = await Promise.all([
    db.query(
      `SELECT pi.file_name, pi.jo_count, pi.line_count, pi.skipped_count, pi.imported_at, u.full_name
       FROM plan_imports pi JOIN users u ON u.id = pi.imported_by
       ORDER BY pi.imported_at DESC, pi.id DESC LIMIT 1`,
    ),
    db.query('SELECT line, count(*)::int AS jo_count FROM plan_items GROUP BY line'),
  ]);
  const row = last.rows[0];
  return {
    lastImport: row
      ? {
        fileName: row.file_name,
        joCount: row.jo_count,
        lineCount: row.line_count,
        skipped: row.skipped_count,
        importedAt: row.imported_at,
        importedBy: row.full_name,
      }
      : null,
    lines: perLine.rows
      .map((r) => ({ line: r.line, joCount: r.jo_count }))
      .sort((a, b) => compareLines(a.line, b.line)),
  };
}

export async function listPlanLines() {
  const { rows } = await db.query('SELECT DISTINCT line FROM plan_items');
  return rows.map((r) => r.line).sort(compareLines);
}

export async function listJosForLine(line) {
  const { rows } = await db.query('SELECT jo_full FROM plan_items WHERE line = $1 ORDER BY jo_full', [line]);
  return rows.map((r) => r.jo_full);
}

export async function lineExistsInPlan(line) {
  const { rows } = await db.query('SELECT 1 FROM plan_items WHERE line = $1 LIMIT 1', [line]);
  return rows.length > 0;
}

/**
 * Tìm JO đầy đủ trong Plan của đúng Line, từ JO đầy đủ hoặc JO rút gọn công nhân nhập.
 * Trả về mảng các JO đầy đủ khớp:
 *  - khớp đúng JO đầy đủ  -> [jo] (ưu tiên, kể cả khi nó cũng là JO rút gọn của JO khác)
 *  - rút gọn khớp 1 JO     -> [JO đầy đủ đó]
 *  - rút gọn khớp nhiều JO -> nhiều phần tử (người gọi phải bắt chọn JO đầy đủ)
 *  - không khớp            -> []
 */
export async function matchJosInLine(line, jo) {
  const { rows } = await db.query(
    'SELECT jo_full FROM plan_items WHERE line = $1 AND (jo_full = $2 OR jo_short = $2) ORDER BY jo_full',
    [line, jo],
  );
  const fulls = rows.map((r) => r.jo_full);
  return fulls.includes(jo) ? [jo] : fulls;
}
