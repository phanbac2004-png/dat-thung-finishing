/**
 * Bộ thùng theo JO — lấy từ file "GhepBoThung.xlsx" (sheet GhepBo) trên SharePoint.
 *
 * Mỗi dòng của file: JO -> code thùng (Subcode thùng) + kích thước + số thùng, kèm tấm
 * lót/vách đi theo (Loại tấm, Subcode tấm, Kích thước tấm, Tấm/thùng, Tổng tấm).
 * Một JO thường có nhiều dòng: nhiều code thùng, mỗi code có thể có cả Lót và Vách.
 *
 * Trình duyệt của Admin đọc file rồi gửi các dòng lên; server kiểm tra lại và GHI ĐÈ
 * toàn bộ dữ liệu cũ (file trên SharePoint luôn là bản đầy đủ mới nhất).
 */
import { db } from '../../db/index.js';
import { badRequest } from '../../utils/errors.js';
import { normalizeJo, requiredString } from '../../utils/validation.js';

export const MAX_ROWS = 20_000;

/** Chữ không bắt buộc: số/chuỗi -> chuỗi đã cắt khoảng trắng, cắt bớt nếu quá dài. */
function text(value, max) {
  if (value === undefined || value === null) return '';
  return String(value).trim().slice(0, max);
}

/** Số không bắt buộc (ô trống / chữ -> null). */
function num(value) {
  if (value === undefined || value === null || value === '') return null;
  const n = typeof value === 'number' ? value : Number(String(value).replace(/,/g, '').trim());
  return Number.isFinite(n) && n >= 0 && n < 1e9 ? n : null;
}

const numOrNull = (v) => (v === null || v === undefined ? null : Number(v));

export async function importCartonSets(actor, input) {
  const fileName = requiredString(input?.fileName, 'Tên file', { max: 255 });
  const rows = input?.rows;
  if (!Array.isArray(rows) || rows.length === 0) throw badRequest('File bộ thùng không có dòng dữ liệu nào.');
  if (rows.length > MAX_ROWS) throw badRequest(`File bộ thùng quá lớn (tối đa ${MAX_ROWS.toLocaleString('vi-VN')} dòng).`);

  const cols = {
    jo: [], customer: [], cartonCode: [], cartonSize: [], cartonQty: [], sheetType: [], sheetCode: [],
    sheetSize: [], sheetsPerCarton: [], totalSheets: [], note: [],
  };
  let skipped = 0;
  for (const row of rows) {
    if (!row || typeof row !== 'object') { skipped++; continue; }
    const jo = normalizeJo(row.jo);
    const cartonCode = text(row.cartonCode, 100);
    if (!jo || !cartonCode || jo.length > 50) { skipped++; continue; }
    cols.jo.push(jo);
    cols.customer.push(text(row.customer, 100));
    cols.cartonCode.push(cartonCode);
    cols.cartonSize.push(text(row.cartonSize, 100));
    cols.cartonQty.push(num(row.cartonQty));
    cols.sheetType.push(text(row.sheetType, 50));
    cols.sheetCode.push(text(row.sheetCode, 100));
    cols.sheetSize.push(text(row.sheetSize, 100));
    cols.sheetsPerCarton.push(num(row.sheetsPerCarton));
    cols.totalSheets.push(num(row.totalSheets));
    cols.note.push(text(row.note, 500));
  }
  if (cols.jo.length === 0) {
    throw badRequest('Không có dòng nào có đủ JO và Subcode thùng. Kiểm tra lại file GhepBoThung.');
  }
  const joCount = new Set(cols.jo).size;

  await db.transaction(async (tx) => {
    await tx.query('DELETE FROM carton_set_items');
    await tx.query(
      `INSERT INTO carton_set_items (jo, customer, carton_code, carton_size, carton_qty, sheet_type, sheet_code,
                                     sheet_size, sheets_per_carton, total_sheets, note)
       SELECT * FROM unnest($1::text[], $2::text[], $3::text[], $4::text[], $5::numeric[], $6::text[], $7::text[],
                            $8::text[], $9::numeric[], $10::numeric[], $11::text[])`,
      [cols.jo, cols.customer, cols.cartonCode, cols.cartonSize, cols.cartonQty, cols.sheetType, cols.sheetCode,
        cols.sheetSize, cols.sheetsPerCarton, cols.totalSheets, cols.note],
    );
    await tx.query(
      'INSERT INTO carton_set_imports (file_name, row_count, jo_count, imported_by) VALUES ($1, $2, $3, $4)',
      [fileName, cols.jo.length, joCount, actor.id],
    );
  });

  return { rowCount: cols.jo.length, joCount, skipped };
}

export async function getCartonSetStatus() {
  const { rows } = await db.query(
    `SELECT ci.file_name, ci.row_count, ci.jo_count, ci.imported_at, u.full_name
     FROM carton_set_imports ci JOIN users u ON u.id = ci.imported_by
     ORDER BY ci.imported_at DESC, ci.id DESC LIMIT 1`,
  );
  const r = rows[0];
  return {
    lastImport: r
      ? { fileName: r.file_name, rowCount: r.row_count, joCount: r.jo_count, importedAt: r.imported_at, importedBy: r.full_name }
      : null,
  };
}

/** Các dòng bộ thùng của 1 JO đầy đủ, đúng thứ tự trong file. */
export async function findCartonSetsByJo(joInput) {
  const jo = normalizeJo(joInput);
  if (!jo || jo.length > 50) throw badRequest('JO không hợp lệ.');
  const { rows } = await db.query(
    `SELECT customer, carton_code, carton_size, carton_qty, sheet_type, sheet_code, sheet_size,
            sheets_per_carton, total_sheets, note
     FROM carton_set_items WHERE jo = $1 ORDER BY id`,
    [jo],
  );
  return {
    jo,
    items: rows.map((r) => ({
      customer: r.customer,
      cartonCode: r.carton_code,
      cartonSize: r.carton_size,
      cartonQty: numOrNull(r.carton_qty),
      sheetType: r.sheet_type,
      sheetCode: r.sheet_code,
      sheetSize: r.sheet_size,
      sheetsPerCarton: numOrNull(r.sheets_per_carton),
      totalSheets: numOrNull(r.total_sheets),
      note: r.note,
    })),
  };
}
