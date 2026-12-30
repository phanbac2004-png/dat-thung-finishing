/**
 * Đọc file "THV PRODUCTION PLAN" (.xlsm/.xlsx) NGAY TRÊN TRÌNH DUYỆT của Admin, chỉ lấy
 * 2 cột thô "Resource Name" và "JO No" của sheet "Plan". Việc suy ra Line/JO theo quy
 * tắc Tẩy Bẩn do server làm (server/modules/plan/plan.service.js).
 */
import * as XLSX from 'xlsx';

export const PLAN_SHEET = 'Plan';
const COL_RESOURCE = 'Resource Name';
const COL_JO = 'JO No';

export function parsePlanWorkbook(arrayBuffer) {
  // Chỉ parse sheet Plan — file thật có nhiều sheet nặng, bỏ qua giúp đọc nhanh hơn nhiều.
  const workbook = XLSX.read(arrayBuffer, { type: 'array', dense: true, sheets: PLAN_SHEET });
  const sheet = workbook.Sheets[PLAN_SHEET];
  if (!sheet) throw new Error(`Không tìm thấy sheet "${PLAN_SHEET}" trong file.`);

  const table = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: false, defval: '', blankrows: false });
  if (table.length < 2) throw new Error(`Sheet "${PLAN_SHEET}" không có dữ liệu.`);

  const headers = table[0].map((h) => String(h).trim());
  const resourceIdx = headers.indexOf(COL_RESOURCE);
  const joIdx = headers.indexOf(COL_JO);
  const missing = [resourceIdx < 0 && COL_RESOURCE, joIdx < 0 && COL_JO].filter(Boolean);
  if (missing.length) throw new Error(`Thiếu cột trong sheet "${PLAN_SHEET}": ${missing.join(', ')}`);

  const seen = new Set();
  const rows = [];
  for (let i = 1; i < table.length; i++) {
    const resource = String(table[i][resourceIdx] ?? '').trim();
    const jo = String(table[i][joIdx] ?? '').trim();
    if (!resource || !jo) continue;
    const key = `${resource}|${jo}`;
    if (seen.has(key)) continue; // gửi lên ít dữ liệu hơn; server vẫn tự loại trùng lần nữa
    seen.add(key);
    rows.push({ resource, jo });
  }
  if (!rows.length) throw new Error('Không có dòng nào có đủ "Resource Name" và "JO No".');
  return { rows, totalRows: table.length - 1 };
}

export async function parsePlanFile(file) {
  return parsePlanWorkbook(await file.arrayBuffer());
}
