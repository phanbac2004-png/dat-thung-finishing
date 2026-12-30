/**
 * Yêu cầu đặt thùng carton.
 *  - Công nhân: tạo yêu cầu, xem yêu cầu của CHÍNH MÌNH.
 *  - Stock thùng: xem toàn bộ, lọc/tìm kiếm, đổi trạng thái, ghi chú xử lý; báo "Hết hàng"
 *    (bắt buộc ghi lý do) -> yêu cầu hiện đỏ bên công nhân.
 *  - Xóa: Công nhân xóa yêu cầu của mình khi CHƯA hoàn thành; Stock/Admin xóa được mọi yêu cầu.
 *    Xóa mềm (deleted_at) — yêu cầu đã xóa bị ẩn khỏi mọi truy vấn bên dưới.
 * Người gửi và thời điểm gửi luôn lấy từ phiên đăng nhập/CSDL, không nhận từ client.
 */
import {
  ALL_ITEM_TYPES, ALL_REQUEST_STATUSES, DEFAULT_ITEM_TYPE, ITEM_TYPES, REQUEST_STATUS, ROLES, TIME_ZONE,
} from '../../config.js';
import { db } from '../../db/index.js';
import { badRequest, forbidden, notFound } from '../../utils/errors.js';
import {
  normalizeJo, oneOf, optionalDate, optionalString, positiveInt, requiredString,
} from '../../utils/validation.js';
import { compareLines, lineExistsInPlan, matchJosInLine } from '../plan/plan.service.js';

const MAX_QUANTITY = 100_000;
/** JO tự gõ (không có trong Plan): đã in hoa; chỉ chữ, số, gạch ngang. */
const JO_RE = /^[A-Z0-9][A-Z0-9-]{3,49}$/;
const PAGE_SIZES = [10, 25, 50, 100];

const SELECT_REQUEST = `
  SELECT r.id, r.jo, r.jo_in_plan, r.line, r.item_type, r.carton_spec, r.quantity, r.unit, r.status, r.stock_note, r.created_by,
         r.created_at, r.status_updated_at, r.completed_at, r.updated_at,
         cu.full_name AS created_by_name, cu.username AS created_by_username,
         su.full_name AS status_updated_by_name,
         uu.full_name AS updated_by_name
  FROM carton_requests r
  JOIN users cu ON cu.id = r.created_by
  LEFT JOIN users su ON su.id = r.status_updated_by
  LEFT JOIN users uu ON uu.id = r.updated_by`;

function toDto(row) {
  return {
    id: row.id,
    jo: row.jo,
    joInPlan: row.jo_in_plan,
    line: row.line,
    itemType: row.item_type,
    cartonSpec: row.carton_spec,
    quantity: row.quantity,
    unit: row.unit,
    status: row.status,
    stockNote: row.stock_note,
    createdAt: row.created_at,
    createdBy: { name: row.created_by_name, username: row.created_by_username },
    statusUpdatedAt: row.status_updated_at,
    statusUpdatedBy: row.status_updated_by_name,
    completedAt: row.completed_at,
    updatedAt: row.updated_at,
    updatedBy: row.updated_by_name,
  };
}

async function getRow(id) {
  const { rows } = await db.query(`${SELECT_REQUEST} WHERE r.id = $1 AND r.deleted_at IS NULL`, [id]);
  return rows[0] || null;
}

export async function createRequest(worker, input) {
  const jo = normalizeJo(requiredString(input?.jo, 'Tên JO', { max: 50 }));
  const line = requiredString(input?.line, 'Line', { max: 20 });
  const itemType = input?.itemType === undefined
    ? DEFAULT_ITEM_TYPE
    : oneOf(input.itemType, ALL_ITEM_TYPES, 'Loại vật tư');
  const cartonSpec = requiredString(
    input?.cartonSpec,
    itemType === DEFAULT_ITEM_TYPE ? 'Kích thùng / Tên thùng' : 'Tên / quy cách vật tư',
    { max: 200 },
  );
  const quantity = positiveInt(input?.quantity, 'Số lượng', { max: MAX_QUANTITY });
  // Thùng carton luôn tính theo "thùng"; vật tư khác lấy đơn vị công nhân chọn (mặc định theo loại).
  const unit = itemType === DEFAULT_ITEM_TYPE
    ? ITEM_TYPES[itemType].unit
    : optionalString(input?.unit, 'Đơn vị', { max: 20 }) || ITEM_TYPES[itemType].unit;

  if (!(await lineExistsInPlan(line))) throw badRequest(`Line ${line} không có trong Plan hiện hành.`);
  const matches = await matchJosInLine(line, jo);
  if (matches.length > 1) {
    throw badRequest(
      `JO rút gọn "${jo}" khớp ${matches.length} JO trong Line ${line}: ${matches.join(', ')}. Vui lòng chọn JO đầy đủ.`,
      { matches },
    );
  }
  // Có trong Plan: luôn lưu JO đầy đủ (kể cả khi công nhân nhập JO rút gọn).
  // Không có trong Plan (Plan đã bỏ JO đó): vẫn nhận JO công nhân tự gõ, đánh dấu jo_in_plan = FALSE.
  const joInPlan = matches.length === 1;
  if (!joInPlan && !JO_RE.test(jo)) {
    throw badRequest('Tên JO chỉ gồm chữ không dấu, số, dấu gạch ngang (4–50 ký tự).');
  }
  const joFull = joInPlan ? matches[0] : jo;

  const { rows } = await db.query(
    `INSERT INTO carton_requests (jo, line, carton_spec, quantity, status, created_by, jo_in_plan, item_type, unit)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id`,
    [joFull, line, cartonSpec, quantity, REQUEST_STATUS.NEW, worker.id, joInPlan, itemType, unit],
  );
  return toDto(await getRow(rows[0].id));
}

/** Đọc + kiểm tra bộ lọc từ query string. */
function parseFilters(query) {
  const status = query.status ? oneOf(query.status, ALL_REQUEST_STATUSES, 'Trạng thái') : null;
  const itemType = query.itemType ? oneOf(query.itemType, ALL_ITEM_TYPES, 'Loại vật tư') : null;
  const line = query.line ? requiredString(String(query.line), 'Line', { max: 20 }) : null;
  const jo = query.jo ? normalizeJo(optionalString(String(query.jo), 'JO', { max: 50 })) : null;
  const dateFrom = optionalDate(query.dateFrom, 'Từ ngày');
  const dateTo = optionalDate(query.dateTo, 'Đến ngày');
  if (dateFrom && dateTo && dateFrom > dateTo) throw badRequest('"Từ ngày" phải trước hoặc bằng "Đến ngày".');

  const page = query.page ? positiveInt(String(query.page), 'Trang', { max: 100_000 }) : 1;
  const pageSize = query.pageSize ? Number(query.pageSize) : 25;
  if (!PAGE_SIZES.includes(pageSize)) throw badRequest('Số dòng mỗi trang không hợp lệ.');
  return { status, itemType, line, jo, dateFrom, dateTo, page, pageSize };
}

/** Ghép mệnh đề WHERE; includeStatus=false dùng để đếm số yêu cầu theo từng trạng thái. */
function buildWhere(filters, { includeStatus }) {
  const clauses = ['r.deleted_at IS NULL'];
  const params = [];
  const add = (sql, value) => { params.push(value); clauses.push(sql.replace('?', `$${params.length}`)); };

  if (filters.createdBy) add('r.created_by = ?', filters.createdBy);
  if (filters.line) add('r.line = ?', filters.line);
  if (filters.itemType) add('r.item_type = ?', filters.itemType);
  if (filters.jo) add("r.jo LIKE ? ESCAPE '\\'", `%${filters.jo.replace(/[\\%_]/g, (c) => `\\${c}`)}%`);
  // Ngày đặt tính theo giờ Việt Nam: [00:00 dateFrom, 00:00 ngày sau dateTo).
  if (filters.dateFrom) add(`r.created_at >= (?::date)::timestamp AT TIME ZONE '${TIME_ZONE}'`, filters.dateFrom);
  if (filters.dateTo) add(`r.created_at < ((?::date) + 1)::timestamp AT TIME ZONE '${TIME_ZONE}'`, filters.dateTo);
  if (includeStatus && filters.status) add('r.status = ?', filters.status);

  return { where: `WHERE ${clauses.join(' AND ')}`, params };
}

async function search(filters) {
  const full = buildWhere(filters, { includeStatus: true });
  const noStatus = buildWhere(filters, { includeStatus: false });
  const offset = (filters.page - 1) * filters.pageSize;

  const [items, total, counts] = await Promise.all([
    db.query(
      `${SELECT_REQUEST} ${full.where}
       ORDER BY r.created_at DESC, r.id DESC
       LIMIT ${filters.pageSize} OFFSET ${offset}`,
      full.params,
    ),
    db.query(`SELECT count(*)::int AS n FROM carton_requests r ${full.where}`, full.params),
    db.query(
      `SELECT r.status, count(*)::int AS n FROM carton_requests r ${noStatus.where} GROUP BY r.status`,
      noStatus.params,
    ),
  ]);

  const statusCounts = Object.fromEntries(ALL_REQUEST_STATUSES.map((s) => [s, 0]));
  counts.rows.forEach((r) => { statusCounts[r.status] = r.n; });
  statusCounts.all = ALL_REQUEST_STATUSES.reduce((sum, s) => sum + statusCounts[s], 0);

  return {
    items: items.rows.map(toDto),
    total: total.rows[0].n,
    page: filters.page,
    pageSize: filters.pageSize,
    counts: statusCounts,
  };
}

export async function listAllRequests(query) {
  return search(parseFilters(query));
}

export async function listMyRequests(worker, query) {
  return search({ ...parseFilters(query), createdBy: worker.id });
}

/** Line đã từng có yêu cầu — dùng cho bộ lọc Line của Stock thùng. */
export async function listRequestLines() {
  const { rows } = await db.query('SELECT DISTINCT line FROM carton_requests WHERE deleted_at IS NULL');
  return rows.map((r) => r.line).sort(compareLines);
}

export async function getRequest(user, id) {
  const row = await getRow(id);
  // Công nhân hỏi yêu cầu của người khác -> trả "không tìm thấy" (không lộ là có tồn tại).
  if (!row || (user.role === ROLES.WORKER && row.created_by !== user.id)) {
    throw notFound('Không tìm thấy yêu cầu.');
  }
  return toDto(row);
}

export async function updateRequestByStock(actor, id, input) {
  const status = input?.status !== undefined ? oneOf(input.status, ALL_REQUEST_STATUSES, 'Trạng thái') : null;
  const stockNote = input?.stockNote !== undefined ? optionalString(input.stockNote, 'Ghi chú xử lý', { max: 500 }) : null;
  if (status === null && stockNote === null) throw badRequest('Không có thông tin nào để cập nhật.');
  // Báo "Hết hàng" phải kèm lý do (lưu vào ghi chú xử lý, công nhân sẽ thấy).
  if (status === REQUEST_STATUS.OUT_OF_STOCK && !stockNote) {
    throw badRequest('Vui lòng ghi lý do hết hàng.');
  }
  // Xóa trắng ghi chú của yêu cầu đang "Hết hàng" (mà không đổi trạng thái) -> mất lý do -> chặn.
  if (status === null && stockNote === '') {
    const current = await getRow(id);
    if (current?.status === REQUEST_STATUS.OUT_OF_STOCK) throw badRequest('Yêu cầu đang "Hết hàng" phải có lý do.');
  }

  // Vế phải của SET đọc giá trị CŨ của dòng -> chỉ ghi người/giờ đổi trạng thái khi
  // trạng thái thực sự thay đổi; Hoàn thành thì ghi completed_at, quay lại thì xóa.
  const { rows } = await db.query(
    `UPDATE carton_requests SET
       status            = COALESCE($2::varchar, status),
       status_updated_by = CASE WHEN $2::varchar IS NOT NULL AND $2::varchar <> status THEN $4::int ELSE status_updated_by END,
       status_updated_at = CASE WHEN $2::varchar IS NOT NULL AND $2::varchar <> status THEN now() ELSE status_updated_at END,
       completed_at      = CASE WHEN $2::varchar IS NOT NULL AND $2::varchar <> status
                                THEN CASE WHEN $2::varchar = '${REQUEST_STATUS.DONE}' THEN now() ELSE NULL END
                                ELSE completed_at END,
       stock_note        = COALESCE($3::varchar, stock_note),
       updated_by        = $4::int,
       updated_at        = now()
     WHERE id = $1 AND deleted_at IS NULL RETURNING id`,
    [id, status, stockNote, actor.id],
  );
  if (!rows.length) throw notFound('Không tìm thấy yêu cầu.');
  return toDto(await getRow(id));
}

export async function deleteRequest(user, id) {
  const isWorker = user.role === ROLES.WORKER;
  // Điều kiện nằm ngay trong câu UPDATE (không đọc rồi mới ghi) -> nếu Stock vừa chuyển sang
  // "Đã hoàn thành" đúng lúc công nhân bấm xóa thì lệnh xóa không có tác dụng.
  const { rows } = await db.query(
    `UPDATE carton_requests SET deleted_at = now(), deleted_by = $2
     WHERE id = $1 AND deleted_at IS NULL
       AND ($3::boolean = FALSE OR (created_by = $2 AND status <> '${REQUEST_STATUS.DONE}'))
     RETURNING id`,
    [id, user.id, isWorker],
  );
  if (rows.length) return { id };

  // Không xóa được -> báo đúng lý do.
  const row = await getRow(id);
  if (!row || (isWorker && row.created_by !== user.id)) throw notFound('Không tìm thấy yêu cầu.');
  if (isWorker && row.status === REQUEST_STATUS.DONE) {
    throw forbidden('Yêu cầu đã hoàn thành nên không xóa được.');
  }
  throw notFound('Không tìm thấy yêu cầu.');
}
