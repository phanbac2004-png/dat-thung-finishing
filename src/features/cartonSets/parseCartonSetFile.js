/**
 * Đọc file "GhepBoThung.xlsx" NGAY TRÊN TRÌNH DUYỆT của Admin.
 *
 * File có vài dòng tiêu đề ở trên (tên bảng, ngày cập nhật), dòng tên cột nằm ở khoảng
 * dòng 4: JO · Khách · Subcode thùng · Kích thước thùng · Số thùng · Loại tấm · Subcode tấm ·
 * Kích thước tấm · Tấm / thùng · Tổng tấm · JO nhiều cỡ thùng · Ghi chú.
 * Tự dò dòng tên cột và nhận tên cột không phân biệt hoa thường / dấu / khoảng trắng,
 * nên file đổi thứ tự cột hoặc thêm cột vẫn đọc được.
 */
import * as XLSX from 'xlsx';

export const PREFERRED_SHEET = 'GhepBo';
const HEADER_SCAN_ROWS = 30;

/** "Tấm / thùng" -> "tam/thung": bỏ dấu, chữ thường, bỏ khoảng trắng. */
export function headerKey(value) {
  return String(value ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/đ/gi, 'd')
    .toLowerCase()
    .replace(/\s+/g, '');
}

// field -> hàm nhận diện tên cột (đã qua headerKey). Thứ tự quan trọng: "subcodethung"
// phải được nhận trước khi xét các cột bắt đầu bằng "thung"...
const COLUMNS = [
  ['jo', (k) => k === 'jo' || k === 'jono'],
  ['customer', (k) => k.startsWith('khach')],
  ['cartonCode', (k) => k.startsWith('subcodethung') || k.startsWith('codethung') || k.startsWith('mathung')],
  ['cartonSize', (k) => k.startsWith('kichthuocthung')],
  ['cartonQty', (k) => k.startsWith('sothung')],
  ['sheetType', (k) => k.startsWith('loaitam')],
  ['sheetCode', (k) => k.startsWith('subcodetam') || k.startsWith('codetam')],
  ['sheetSize', (k) => k.startsWith('kichthuoctam')],
  ['sheetsPerCarton', (k) => k.startsWith('tam/thung') || k.startsWith('tamthung')],
  ['totalSheets', (k) => k.startsWith('tongtam')],
  ['note', (k) => k.startsWith('ghichu')],
];
const REQUIRED = { jo: 'JO', cartonCode: 'Subcode thùng' };

function mapHeader(cells) {
  const idx = {};
  cells.forEach((cell, i) => {
    const key = headerKey(cell);
    if (!key) return;
    const hit = COLUMNS.find(([field, test]) => idx[field] === undefined && test(key));
    if (hit) idx[hit[0]] = i;
  });
  return idx;
}

function findTable(sheet) {
  const table = XLSX.utils.sheet_to_json(sheet, { header: 1, raw: true, defval: '', blankrows: false });
  for (let r = 0; r < Math.min(table.length, HEADER_SCAN_ROWS); r++) {
    const idx = mapHeader(table[r]);
    if (idx.jo !== undefined && idx.cartonCode !== undefined) return { table, headerRow: r, idx };
  }
  return null;
}

const cellText = (v) => (v === undefined || v === null ? '' : String(v).trim());

export function parseCartonSetWorkbook(arrayBuffer) {
  const workbook = XLSX.read(arrayBuffer, { type: 'array', dense: true });
  const names = [PREFERRED_SHEET, ...workbook.SheetNames.filter((n) => n !== PREFERRED_SHEET)]
    .filter((n) => workbook.Sheets[n]);

  let found = null;
  let sheetName = '';
  for (const name of names) {
    found = findTable(workbook.Sheets[name]);
    if (found) { sheetName = name; break; }
  }
  if (!found) {
    throw new Error(`Không tìm thấy bảng có cột "${REQUIRED.jo}" và "${REQUIRED.cartonCode}" trong file.`);
  }

  const { table, headerRow, idx } = found;
  const rows = [];
  for (let r = headerRow + 1; r < table.length; r++) {
    const cells = table[r];
    const row = {};
    for (const [field] of COLUMNS) {
      if (idx[field] === undefined) continue;
      const v = cells[idx[field]];
      // Cột số giữ nguyên kiểu số; cột chữ đổi sang chuỗi.
      row[field] = typeof v === 'number' && ['cartonQty', 'sheetsPerCarton', 'totalSheets'].includes(field) ? v : cellText(v);
    }
    if (!row.jo || !row.cartonCode) continue; // dòng trống / dòng tổng cuối bảng
    rows.push(row);
  }
  if (!rows.length) throw new Error('Bảng không có dòng nào có đủ JO và Subcode thùng.');
  return { rows, sheetName, joCount: new Set(rows.map((r) => r.jo.toUpperCase())).size };
}

export async function parseCartonSetFile(file) {
  return parseCartonSetWorkbook(await file.arrayBuffer());
}
