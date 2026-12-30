/**
 * Kiểm thử toàn bộ quy trình qua HTTP thật (Express + PostgreSQL PGlite trong bộ nhớ):
 * Admin tạo tài khoản + tải Plan -> Công nhân đặt thùng -> Stock thùng lọc, xử lý ->
 * Công nhân thấy trạng thái mới. Kèm các ca kiểm tra phân quyền ở backend.
 *
 *   npm run test:e2e
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';

process.env.JWT_SECRET = 'test-secret-'.padEnd(48, 'x');
// Mặc định: PGlite trong bộ nhớ. Đặt TEST_DATABASE_URL để chạy trên PostgreSQL thật qua
// driver `pg` (giống Vercel/Neon) — CẢNH BÁO: các bảng trong CSDL đó sẽ bị XÓA.
const realPg = process.env.TEST_DATABASE_URL;
if (realPg) process.env.DATABASE_URL = realPg;
else delete process.env.DATABASE_URL;

const { createPgliteDriver } = await import('../server/db/pglite-driver.js');
const { db, migrate, setDriver } = await import('../server/db/index.js');
const { ensureInitialAdmin } = await import('../server/modules/users/users.service.js');
const { MAX_PER_IP } = await import('../server/modules/auth/login-throttle.js');

if (realPg) {
  await db.exec('DROP TABLE IF EXISTS carton_set_items, carton_set_imports, login_failures, carton_requests, plan_items, plan_imports, users CASCADE');
  console.log('# Chạy trên PostgreSQL thật (driver pg)');
} else {
  setDriver(await createPgliteDriver());
}
await migrate();
await ensureInitialAdmin({ username: 'admin', password: 'Admin@123' });
const { default: app } = await import('../server/app.js');

let server;
let baseUrl;

/** Client nhỏ có giữ cookie phiên như trình duyệt. */
function client() {
  let cookie = '';
  async function call(method, path, body, { raw = false, headers = {} } = {}) {
    const res = await fetch(`${baseUrl}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(cookie ? { Cookie: cookie } : {}),
        ...headers,
      },
      body: body === undefined ? undefined : raw ? body : JSON.stringify(body),
    });
    const setCookie = res.headers.get('set-cookie');
    if (setCookie) cookie = setCookie.split(';')[0];
    const data = await res.json().catch(() => null);
    return { status: res.status, data, setCookie };
  }
  return {
    get: (p) => call('GET', p),
    post: (p, b = {}, o) => call('POST', p, b, o),
    patch: (p, b) => call('PATCH', p, b),
    del: (p) => call('DELETE', p, {}),
    login: (username, password) => call('POST', '/api/auth/login', { username, password }),
  };
}

before(async () => {
  await new Promise((resolve) => { server = app.listen(0, resolve); });
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

after(async () => {
  await new Promise((resolve) => server.close(resolve));
  await db.close();
});

const admin = client();
const worker1 = client();
const worker2 = client();
const stock = client();
const anon = client();
const ids = {};

describe('1. Đăng nhập', () => {
  test('sai mật khẩu bị từ chối', async () => {
    const r = await anon.login('admin', 'sai-mat-khau');
    assert.equal(r.status, 401);
    assert.match(r.data.error, /Sai tên đăng nhập hoặc mật khẩu/);
  });

  test('chưa đăng nhập không gọi được API', async () => {
    assert.equal((await anon.get('/api/auth/me')).status, 401);
    assert.equal((await anon.get('/api/requests')).status, 401);
    assert.equal((await anon.post('/api/requests', {})).status, 401);
  });

  test('Admin đăng nhập, cookie httpOnly', async () => {
    const r = await admin.login('ADMIN', 'Admin@123'); // tên đăng nhập không phân biệt hoa thường
    assert.equal(r.status, 200);
    assert.equal(r.data.user.role, 'admin');
    assert.equal(r.data.user.password_hash, undefined);
    assert.match(r.setCookie, /HttpOnly/i);
    assert.match(r.setCookie, /SameSite=Lax/i);
  });

  test('token giả bị từ chối', async () => {
    const res = await fetch(`${baseUrl}/api/auth/me`, { headers: { Cookie: 'dt_session=abc.def.ghi' } });
    assert.equal(res.status, 401);
  });
});

describe('2. Admin quản lý tài khoản', () => {
  test('tạo Công nhân và Stock thùng', async () => {
    for (const [key, body] of [
      ['w1', { username: 'cn01', password: 'Cn@12345', fullName: 'Nguyễn Văn A', role: 'worker' }],
      ['w2', { username: 'cn02', password: 'Cn@12345', fullName: 'Trần Thị B', role: 'worker' }],
      ['s1', { username: 'stock01', password: 'St@12345', fullName: 'Lê Văn Stock', role: 'stock' }],
    ]) {
      const r = await admin.post('/api/users', body);
      assert.equal(r.status, 201, JSON.stringify(r.data));
      ids[key] = r.data.user.id;
    }
  });

  test('trùng tên đăng nhập (khác hoa thường) bị chặn', async () => {
    const r = await admin.post('/api/users', { username: 'CN01', password: 'Cn@12345', fullName: 'X', role: 'worker' });
    assert.equal(r.status, 409);
  });

  test('dữ liệu sai bị chặn ở backend', async () => {
    assert.equal((await admin.post('/api/users', { username: 'a b', password: 'Cn@12345', fullName: 'X', role: 'worker' })).status, 400);
    assert.equal((await admin.post('/api/users', { username: 'cn09', password: '123', fullName: 'X', role: 'worker' })).status, 400);
    assert.equal((await admin.post('/api/users', { username: 'cn09', password: 'Cn@12345', fullName: 'X', role: 'boss' })).status, 400);
  });

  test('Admin không tự khóa được mình', async () => {
    const me = await admin.get('/api/auth/me');
    const r = await admin.patch(`/api/users/${me.data.user.id}`, { isActive: false });
    assert.equal(r.status, 400);
  });
});

describe('3. Admin tải Plan', () => {
  test('áp dụng quy tắc Line/JO giống Tẩy Bẩn', async () => {
    const r = await admin.post('/api/plan/import', {
      fileName: 'THV PRODUCTION PLAN test.xlsm',
      rows: [
        { resource: '04AB', jo: '26M02246AE79' },
        { resource: '04AB', jo: '26M02246AE79' }, // trùng -> gộp
        { resource: '04CD', jo: '26m02246ae80' }, // vẫn Line 4, chữ thường -> in hoa
        { resource: '12', jo: '26M09999AA01' },
        { resource: 'BACKUP', jo: '26M00000AA00' }, // không có số đầu -> bỏ qua
        { resource: '', jo: '' }, // dòng trống
      ],
    });
    assert.equal(r.status, 200, JSON.stringify(r.data));
    assert.deepEqual(r.data, { joCount: 3, lineCount: 2, skipped: 1 });

    const status = await admin.get('/api/plan/status');
    assert.equal(status.data.lastImport.fileName, 'THV PRODUCTION PLAN test.xlsm');
    assert.deepEqual(status.data.lines, [{ line: '4', joCount: 2 }, { line: '12', joCount: 1 }]);
  });

  test('Công nhân / Stock không được tải Plan', async () => {
    await worker1.login('cn01', 'Cn@12345');
    await stock.login('stock01', 'St@12345');
    const body = { fileName: 'x.xlsx', rows: [{ resource: '1', jo: 'X' }] };
    assert.equal((await worker1.post('/api/plan/import', body)).status, 403);
    assert.equal((await stock.post('/api/plan/import', body)).status, 403);
  });
});

describe('4. Công nhân đặt thùng', () => {
  test('Line lấy từ Plan, JO theo Line', async () => {
    const lines = await worker1.get('/api/plan/lines');
    assert.deepEqual(lines.data.lines, ['4', '12']);
    const jos = await worker1.get('/api/plan/lines/4/jos');
    assert.deepEqual(jos.data.jos, ['26M02246AE79', '26M02246AE80']);
  });

  test('gửi yêu cầu hợp lệ (JO đầy đủ và JO rút gọn)', async () => {
    let r = await worker1.post('/api/requests', { jo: ' 26m02246ae79 ', line: '4', cartonSpec: '60x40x40', quantity: 20 });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    assert.equal(r.data.request.jo, '26M02246AE79');
    assert.equal(r.data.request.status, 'moi');
    assert.equal(r.data.request.createdBy.username, 'cn01');
    assert.ok(r.data.request.createdAt);
    ids.r1 = r.data.request.id;

    r = await worker1.post('/api/requests', { jo: '26m02246ae80', line: '4', cartonSpec: 'Thùng 5 lớp', quantity: '5' });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    ids.r2 = r.data.request.id;

    // JO rút gọn khớp đúng 1 JO -> lưu JO đầy đủ.
    r = await worker2.login('cn02', 'Cn@12345');
    r = await worker2.post('/api/requests', { jo: '26M09999', line: '12', cartonSpec: '50x30x30', quantity: 100 });
    assert.equal(r.status, 201);
    assert.equal(r.data.request.jo, '26M09999AA01');
    ids.r3 = r.data.request.id;
  });

  test('JO rút gọn khớp nhiều JO thì bắt chọn JO đầy đủ', async () => {
    const r = await worker1.post('/api/requests', { jo: '26M02246', line: '4', cartonSpec: 'A', quantity: 1 });
    assert.equal(r.status, 400);
    assert.match(r.data.error, /khớp 2 JO.*26M02246AE79, 26M02246AE80/);
    assert.deepEqual(r.data.details.matches, ['26M02246AE79', '26M02246AE80']);
  });

  test('người gửi luôn là người đăng nhập (không giả mạo được)', async () => {
    const r = await worker1.post('/api/requests', {
      jo: '26M02246AE79', line: '4', cartonSpec: 'A', quantity: 1, createdBy: ids.w2, status: 'hoan_thanh',
    });
    assert.equal(r.status, 201);
    assert.equal(r.data.request.createdBy.username, 'cn01');
    assert.equal(r.data.request.status, 'moi');
    ids.r4 = r.data.request.id;
  });

  test('kiểm tra trường bắt buộc và JO phải có trong Plan', async () => {
    const cases = [
      [{ line: '4', cartonSpec: 'A', quantity: 1 }, /Tên JO/],
      [{ jo: '26M02246AE79', cartonSpec: 'A', quantity: 1 }, /Line/],
      [{ jo: '26M02246AE79', line: '4', cartonSpec: '  ', quantity: 1 }, /Kích thùng/],
      [{ jo: '26M02246AE79', line: '4', cartonSpec: 'A', quantity: 0 }, /Số lượng/],
      [{ jo: '26M02246AE79', line: '4', cartonSpec: 'A', quantity: 2.5 }, /Số lượng/],
      [{ jo: '26M02246AE79', line: '99', cartonSpec: 'A', quantity: 1 }, /Line 99 không có trong Plan/],
      [{ jo: '26M 0999', line: '4', cartonSpec: 'A', quantity: 1 }, /Tên JO chỉ gồm/],
      [{ jo: 'AB', line: '4', cartonSpec: 'A', quantity: 1 }, /Tên JO chỉ gồm/],
    ];
    for (const [body, msg] of cases) {
      const r = await worker1.post('/api/requests', body);
      assert.equal(r.status, 400, JSON.stringify(body));
      assert.match(r.data.error, msg);
    }
  });

  test('JO không có trong Plan của Line (Plan đã bỏ JO) vẫn đặt được, đánh dấu Ngoài Plan', async () => {
    const r = await worker1.post('/api/requests', { jo: ' 26m04813es14 ', line: '4', cartonSpec: 'A', quantity: 3 });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    assert.equal(r.data.request.jo, '26M04813ES14'); // lưu đúng JO tự gõ (in hoa, bỏ khoảng trắng)
    assert.equal(r.data.request.joInPlan, false);
    const seen = await stock.get(`/api/requests/${r.data.request.id}`);
    assert.equal(seen.data.request.joInPlan, false);
    // JO có trong Plan vẫn được đánh dấu bình thường.
    assert.equal((await stock.get(`/api/requests/${ids.r4}`)).data.request.joInPlan, true);
    // Dọn lại để không lệch số đếm ở các bài test sau.
    assert.equal((await worker1.del(`/api/requests/${r.data.request.id}`)).status, 200);
  });

  test('đặt vật tư khác (băng dính, giấy in, túi bóng khí, khác) kèm đơn vị; lọc theo loại', async () => {
    // Không gửi itemType -> mặc định thùng carton, đơn vị luôn là "thùng" (bỏ qua unit client gửi).
    const old = await stock.get(`/api/requests/${ids.r4}`);
    assert.equal(old.data.request.itemType, 'thung_carton');
    assert.equal(old.data.request.unit, 'thùng');
    let r = await worker1.post('/api/requests', { jo: '26M02246AE79', line: '4', cartonSpec: '60x40', quantity: 2, unit: 'kg' });
    assert.equal(r.data.request.unit, 'thùng');
    const created = [r.data.request.id];

    r = await worker1.post('/api/requests', {
      itemType: 'bang_dinh', jo: '26M02246AE79', line: '4', cartonSpec: 'Băng dính trong 5cm', quantity: 12, unit: ' cuộn ',
    });
    assert.equal(r.status, 201, JSON.stringify(r.data));
    assert.equal(r.data.request.itemType, 'bang_dinh');
    assert.equal(r.data.request.unit, 'cuộn');
    created.push(r.data.request.id);

    // Không gửi đơn vị -> lấy đơn vị mặc định của loại.
    r = await worker1.post('/api/requests', { itemType: 'giay_in', jo: '26M02246AE79', line: '4', cartonSpec: 'Tem 100x150', quantity: 500 });
    assert.equal(r.status, 201);
    assert.equal(r.data.request.unit, 'tờ');
    created.push(r.data.request.id);

    r = await worker1.post('/api/requests', { itemType: 'xe_nang', jo: '26M02246AE79', line: '4', cartonSpec: 'A', quantity: 1 });
    assert.equal(r.status, 400);
    assert.match(r.data.error, /Loại vật tư/);
    r = await worker1.post('/api/requests', { itemType: 'khac', jo: '26M02246AE79', line: '4', cartonSpec: ' ', quantity: 1 });
    assert.equal(r.status, 400);
    assert.match(r.data.error, /Tên \/ quy cách vật tư/);

    const list = await stock.get('/api/requests?itemType=bang_dinh');
    assert.equal(list.status, 200);
    assert.deepEqual(list.data.items.map((i) => i.itemType), ['bang_dinh']);
    assert.equal(list.data.counts.all, 1);
    assert.equal((await stock.get('/api/requests?itemType=abc')).status, 400);

    for (const id of created) assert.equal((await worker1.del(`/api/requests/${id}`)).status, 200);
  });

  test('Stock không được đặt thùng', async () => {
    const body = { jo: '26M02246AE79', line: '4', cartonSpec: 'A', quantity: 1 };
    assert.equal((await stock.post('/api/requests', body)).status, 403);
  });

  test('chặn request ghi không phải JSON (chống CSRF)', async () => {
    const r = await worker1.post('/api/requests', 'jo=1', { raw: true, headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
    assert.equal(r.status, 415);
  });

  test('Công nhân chỉ thấy yêu cầu của mình', async () => {
    const mine = await worker1.get('/api/requests/mine');
    assert.equal(mine.data.total, 3);
    assert.ok(mine.data.items.every((i) => i.createdBy.username === 'cn01'));
    assert.equal((await worker1.get(`/api/requests/${ids.r3}`)).status, 404); // của cn02
    assert.equal((await worker1.get(`/api/requests/${ids.r1}`)).status, 200);
  });

  test('Công nhân không vào được chức năng Stock / Admin', async () => {
    assert.equal((await worker1.get('/api/requests')).status, 403);
    assert.equal((await worker1.patch(`/api/requests/${ids.r1}`, { status: 'hoan_thanh' })).status, 403);
    assert.equal((await worker1.get('/api/users')).status, 403);
    assert.equal((await stock.get('/api/users')).status, 403);
  });
});

describe('5. Stock thùng tiếp nhận và xử lý', () => {
  test('nhận toàn bộ yêu cầu, mới nhất lên đầu, có đếm theo trạng thái', async () => {
    const r = await stock.get('/api/requests');
    assert.equal(r.status, 200);
    assert.equal(r.data.total, 4);
    assert.deepEqual(r.data.items.map((i) => i.id), [ids.r4, ids.r3, ids.r2, ids.r1]);
    assert.deepEqual(r.data.counts, { moi: 4, dang_xu_ly: 0, hoan_thanh: 0, het_thung: 0, all: 4 });
    assert.equal(r.data.items[1].createdBy.name, 'Trần Thị B');
  });

  test('tìm theo JO, lọc theo Line', async () => {
    let r = await stock.get('/api/requests?jo=9999');
    assert.deepEqual(r.data.items.map((i) => i.id), [ids.r3]);
    r = await stock.get('/api/requests?jo=%25'); // ký tự đặc biệt không thành wildcard
    assert.equal(r.data.total, 0);
    r = await stock.get('/api/requests?line=4');
    assert.equal(r.data.total, 3);
    r = await stock.get('/api/requests/lines');
    assert.deepEqual(r.data.lines, ['4', '12']);
  });

  test('lọc theo ngày đặt (giờ Việt Nam)', async () => {
    // Đặt r1 về 23:30 ngày 01/11 giờ VN (= 16:30Z), r2 về 00:30 ngày 02/11 giờ VN (= 17:30Z 01/11).
    await db.query("UPDATE carton_requests SET created_at = '2026-11-01T16:30:00Z' WHERE id = $1", [ids.r1]);
    await db.query("UPDATE carton_requests SET created_at = '2026-11-01T17:30:00Z' WHERE id = $1", [ids.r2]);
    let r = await stock.get('/api/requests?dateFrom=2026-11-01&dateTo=2026-11-01');
    assert.deepEqual(r.data.items.map((i) => i.id), [ids.r1]);
    r = await stock.get('/api/requests?dateFrom=2026-11-02&dateTo=2026-11-02');
    assert.deepEqual(r.data.items.map((i) => i.id), [ids.r2]);
    r = await stock.get('/api/requests?dateFrom=2026-11-05&dateTo=2026-11-01');
    assert.equal(r.status, 400);
    r = await stock.get('/api/requests?dateFrom=2026-02-30');
    assert.equal(r.status, 400);
  });

  test('chuyển trạng thái + ghi chú, lưu người/giờ xử lý', async () => {
    let r = await stock.patch(`/api/requests/${ids.r1}`, { status: 'dang_xu_ly', stockNote: 'Đang lấy thùng ở kho B' });
    assert.equal(r.status, 200);
    assert.equal(r.data.request.status, 'dang_xu_ly');
    assert.equal(r.data.request.statusUpdatedBy, 'Lê Văn Stock');
    assert.ok(r.data.request.statusUpdatedAt);
    assert.equal(r.data.request.completedAt, null);

    r = await stock.patch(`/api/requests/${ids.r1}`, { status: 'hoan_thanh' });
    assert.equal(r.data.request.status, 'hoan_thanh');
    assert.ok(r.data.request.completedAt);
    assert.equal(r.data.request.stockNote, 'Đang lấy thùng ở kho B'); // không gửi note -> giữ nguyên

    r = await stock.patch(`/api/requests/${ids.r3}`, { status: 'dang_xu_ly' });
    assert.equal(r.status, 200);
  });

  test('chỉ sửa ghi chú thì không đổi người/giờ chuyển trạng thái', async () => {
    const before = (await stock.get(`/api/requests/${ids.r1}`)).data.request;
    const r = await stock.patch(`/api/requests/${ids.r1}`, { stockNote: 'Đã giao tận Line' });
    assert.equal(r.data.request.stockNote, 'Đã giao tận Line');
    assert.equal(r.data.request.statusUpdatedAt, before.statusUpdatedAt);
    assert.equal(r.data.request.completedAt, before.completedAt);
  });

  test('trạng thái sai / yêu cầu không tồn tại', async () => {
    assert.equal((await stock.patch(`/api/requests/${ids.r1}`, { status: 'huy' })).status, 400);
    assert.equal((await stock.patch(`/api/requests/${ids.r1}`, {})).status, 400);
    assert.equal((await stock.patch('/api/requests/999999', { status: 'moi' })).status, 404);
    assert.equal((await stock.patch('/api/requests/abc', { status: 'moi' })).status, 400);
  });

  test('lọc theo trạng thái, đếm đúng', async () => {
    const r = await stock.get('/api/requests?status=dang_xu_ly');
    assert.deepEqual(r.data.items.map((i) => i.id), [ids.r3]);
    assert.deepEqual(r.data.counts, { moi: 2, dang_xu_ly: 1, hoan_thanh: 1, het_thung: 0, all: 4 });
  });
});

describe('6. Đồng bộ về Công nhân', () => {
  test('Công nhân thấy trạng thái và ghi chú Stock vừa cập nhật', async () => {
    const r = await worker1.get(`/api/requests/${ids.r1}`);
    assert.equal(r.data.request.status, 'hoan_thanh');
    assert.equal(r.data.request.stockNote, 'Đã giao tận Line');
    const mine = await worker1.get('/api/requests/mine?status=hoan_thanh');
    assert.deepEqual(mine.data.items.map((i) => i.id), [ids.r1]);
  });
});

describe('6b. Admin có tất cả chức năng', () => {
  test('Admin đặt thùng và xem yêu cầu của mình như Công nhân', async () => {
    const r = await admin.post('/api/requests', { jo: '26M02246AE79', line: '4', cartonSpec: 'Thùng Admin', quantity: 3 });
    assert.equal(r.status, 201);
    assert.equal(r.data.request.createdBy.username, 'admin');
    ids.rAdmin = r.data.request.id;
    const mine = await admin.get('/api/requests/mine');
    assert.deepEqual(mine.data.items.map((i) => i.id), [ids.rAdmin]);
    assert.equal((await admin.get('/api/plan/lines')).status, 200);
  });

  test('Admin xem toàn bộ và xử lý yêu cầu như Stock thùng', async () => {
    const all = await admin.get('/api/requests');
    assert.equal(all.status, 200);
    assert.equal(all.data.total, 5);
    assert.equal((await admin.get('/api/requests/lines')).status, 200);
    assert.equal((await admin.get(`/api/requests/${ids.r3}`)).status, 200); // yêu cầu của người khác
    const r = await admin.patch(`/api/requests/${ids.rAdmin}`, { status: 'hoan_thanh', stockNote: 'Admin xử lý' });
    assert.equal(r.status, 200);
    assert.equal(r.data.request.status, 'hoan_thanh');
  });
});

describe('6c. Bộ thùng theo JO (file GhepBoThung)', () => {
  // Giống bố cục file thật trên SharePoint: 2 dòng tiêu đề, 1 dòng trống, dòng 4 là tên cột.
  const sheetRows = [
    ['GHÉP BỘ THÙNG – VÁCH / LÓT theo JO'],
    ['Cập nhật 16/11/2026'],
    [],
    ['JO', 'Khách', 'Subcode thùng', 'Kích thước thùng', 'Số thùng', 'Loại tấm', 'Subcode tấm', 'Kích thước tấm',
      'Tấm / thùng', 'Tổng tấm', 'JO nhiều cỡ thùng', 'Ghi chú'],
    ['25M00795HK18', 'QUINCE', '9230000650.A1302', 'L55*W38*H34CM', 17, 'Lót', '9230000520.A0009', 'L53*W33*HCM', 2, 34, 'CÓ', ''],
    ['25M00795HK18', 'QUINCE', '9230000650.A1303', 'L55*W38*H34CM', 2, 'Lót', '9230000520.A0009', 'L53*W33*HCM', 2, 4, 'CÓ', ''],
    ['26m08336us01', 'ETERNA', '9230002220.A0006', 'L70*W37*H32CM', 6, 'Lót', '9230000520.A0024', 'L63*W33*HCM', 1, 6, 'CÓ', ''],
    ['26M08336US01', 'ETERNA', '9230002220.A0006', 'L70*W37*H32CM', 6, 'Vách', '9230000520.A0018', 'L35*W31*HCM', 1, 6, 'CÓ', 'ghép 2'],
    ['', '', '', '', '', '', '', '', '', '', '', ''],
  ];
  let parsed;

  test('đọc file Excel: tự dò dòng tên cột, giữ số, bỏ dòng trống', async () => {
    const XLSX = await import('xlsx');
    const { parseCartonSetWorkbook } = await import('../src/features/cartonSets/parseCartonSetFile.js');
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet([['khác']]), 'Sheet1');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(sheetRows), 'GhepBo');
    parsed = parseCartonSetWorkbook(XLSX.write(wb, { type: 'array', bookType: 'xlsx' }));
    assert.equal(parsed.sheetName, 'GhepBo');
    assert.equal(parsed.rows.length, 4);
    assert.equal(parsed.joCount, 2);
    assert.deepEqual(parsed.rows[0], {
      jo: '25M00795HK18', customer: 'QUINCE', cartonCode: '9230000650.A1302', cartonSize: 'L55*W38*H34CM', cartonQty: 17,
      sheetType: 'Lót', sheetCode: '9230000520.A0009', sheetSize: 'L53*W33*HCM', sheetsPerCarton: 2, totalSheets: 34, note: '',
    });
  });

  test('chỉ Admin được tải file bộ thùng', async () => {
    const body = { fileName: 'GhepBoThung.xlsx', rows: parsed.rows };
    assert.equal((await worker1.post('/api/carton-sets/import', body)).status, 403);
    assert.equal((await stock.post('/api/carton-sets/import', body)).status, 403);
    assert.equal((await stock.get('/api/carton-sets/status')).status, 403);
  });

  test('Admin tải file -> lưu và báo số JO / số dòng', async () => {
    assert.equal((await admin.post('/api/carton-sets/import', { fileName: 'x.xlsx', rows: [] })).status, 400);
    assert.equal((await admin.post('/api/carton-sets/import', { fileName: 'x.xlsx', rows: [{ jo: 'A' }] })).status, 400);
    const r = await admin.post('/api/carton-sets/import', { fileName: 'GhepBoThung.xlsx', rows: [...parsed.rows, { jo: '', cartonCode: 'X' }] });
    assert.equal(r.status, 200);
    assert.deepEqual(r.data, { rowCount: 4, joCount: 2, skipped: 1 });
    const s = await admin.get('/api/carton-sets/status');
    assert.equal(s.data.lastImport.fileName, 'GhepBoThung.xlsx');
    assert.equal(s.data.lastImport.joCount, 2);
  });

  test('Stock (và Admin) tra code thùng theo JO, không phân biệt hoa thường', async () => {
    let r = await stock.get('/api/carton-sets/jo/25m00795hk18');
    assert.equal(r.status, 200);
    assert.deepEqual(r.data.items.map((i) => [i.cartonCode, i.cartonQty]), [['9230000650.A1302', 17], ['9230000650.A1303', 2]]);
    r = await stock.get('/api/carton-sets/jo/26M08336US01');
    assert.deepEqual(r.data.items.map((i) => i.sheetType), ['Lót', 'Vách']);
    assert.equal(r.data.items[1].note, 'ghép 2');
    r = await stock.get('/api/carton-sets/jo/KHONGCO');
    assert.deepEqual(r.data.items, []);
    assert.equal((await admin.get('/api/carton-sets/jo/25M00795HK18')).status, 200);
    assert.equal((await anon.get('/api/carton-sets/jo/25M00795HK18')).status, 401);
  });

  test('Công nhân không xem được code thùng (chỉ Stock thấy)', async () => {
    assert.equal((await worker1.get('/api/carton-sets/jo/25M00795HK18')).status, 403);
  });

  test('tải file mới thay thế toàn bộ dữ liệu cũ', async () => {
    await admin.post('/api/carton-sets/import', { fileName: 'moi.xlsx', rows: [parsed.rows[2]] });
    assert.deepEqual((await stock.get('/api/carton-sets/jo/25M00795HK18')).data.items, []);
    assert.equal((await stock.get('/api/carton-sets/jo/26M08336US01')).data.items.length, 1);
  });
});

describe('6d. Xóa yêu cầu', () => {
  // Lúc này: r1 (cn01, Đã hoàn thành), r2 + r4 (cn01, Mới), r3 (cn02, Đang xử lý), rAdmin (admin, Đã hoàn thành).
  test('Công nhân không xóa được yêu cầu của người khác, hay yêu cầu đã hoàn thành', async () => {
    assert.equal((await worker1.del(`/api/requests/${ids.r3}`)).status, 404);
    const r = await worker1.del(`/api/requests/${ids.r1}`);
    assert.equal(r.status, 403);
    assert.match(r.data.error, /đã hoàn thành/);
    assert.equal((await worker1.get(`/api/requests/${ids.r1}`)).status, 200);
  });

  test('Công nhân xóa yêu cầu chưa hoàn thành của mình -> biến mất ở mọi màn hình', async () => {
    const before = (await stock.get('/api/requests')).data.counts.all;
    const r = await worker1.del(`/api/requests/${ids.r4}`);
    assert.equal(r.status, 200);
    assert.deepEqual(r.data, { id: ids.r4 });
    assert.equal((await worker1.get(`/api/requests/${ids.r4}`)).status, 404);
    assert.ok(!(await worker1.get('/api/requests/mine')).data.items.some((i) => i.id === ids.r4));
    const all = await stock.get('/api/requests');
    assert.equal(all.data.counts.all, before - 1);
    assert.ok(!all.data.items.some((i) => i.id === ids.r4));
    assert.equal((await stock.patch(`/api/requests/${ids.r4}`, { status: 'moi' })).status, 404);
    assert.equal((await worker1.del(`/api/requests/${ids.r4}`)).status, 404); // xóa lần 2
  });

  test('vẫn giữ lại trong CSDL: ai xóa, lúc nào (khôi phục được khi xóa nhầm)', async () => {
    const { rows } = await db.query('SELECT deleted_at, deleted_by FROM carton_requests WHERE id = $1', [ids.r4]);
    assert.ok(rows[0].deleted_at);
    assert.equal(rows[0].deleted_by, ids.w1);
  });

  test('Stock và Admin xóa được cả yêu cầu đã hoàn thành', async () => {
    assert.equal((await stock.del(`/api/requests/${ids.r1}`)).status, 200);
    assert.equal((await admin.del(`/api/requests/${ids.rAdmin}`)).status, 200);
    assert.equal((await stock.get(`/api/requests/${ids.r1}`)).status, 404);
  });

  test('chưa đăng nhập / mã sai', async () => {
    assert.equal((await anon.del(`/api/requests/${ids.r2}`)).status, 401);
    assert.equal((await stock.del('/api/requests/abc')).status, 400);
    assert.equal((await stock.del('/api/requests/999999')).status, 404);
  });
});

describe('6e. Stock báo hết hàng -> trả về công nhân', () => {
  // Lúc này còn: r2 (cn01, Mới), r3 (cn02, Đang xử lý).
  test('bắt buộc ghi lý do', async () => {
    for (const body of [{ status: 'het_thung' }, { status: 'het_thung', stockNote: '   ' }]) {
      const r = await stock.patch(`/api/requests/${ids.r2}`, body);
      assert.equal(r.status, 400);
      assert.match(r.data.error, /lý do hết hàng/);
    }
    assert.equal((await worker1.patch(`/api/requests/${ids.r2}`, { status: 'het_thung', stockNote: 'x' })).status, 403);
  });

  test('báo hết hàng kèm lý do -> công nhân thấy trạng thái Hết hàng + lý do', async () => {
    const r = await stock.patch(`/api/requests/${ids.r2}`, { status: 'het_thung', stockNote: 'Kho hết code A0025' });
    assert.equal(r.status, 200);
    assert.equal(r.data.request.status, 'het_thung');
    assert.equal(r.data.request.stockNote, 'Kho hết code A0025');
    assert.equal(r.data.request.statusUpdatedBy, 'Lê Văn Stock');
    assert.equal(r.data.request.completedAt, null);

    const mine = await worker1.get('/api/requests/mine?status=het_thung');
    assert.deepEqual(mine.data.items.map((i) => [i.id, i.stockNote]), [[ids.r2, 'Kho hết code A0025']]);
    assert.equal(mine.data.counts.het_thung, 1);
    assert.equal((await stock.get('/api/requests')).data.counts.het_thung, 1);
  });

  test('không xóa trắng lý do khi đang Hết hàng; chuyển lại trạng thái khác được', async () => {
    assert.equal((await stock.patch(`/api/requests/${ids.r2}`, { stockNote: '' })).status, 400);
    const r = await stock.patch(`/api/requests/${ids.r2}`, { status: 'dang_xu_ly' });
    assert.equal(r.data.request.status, 'dang_xu_ly');
    await stock.patch(`/api/requests/${ids.r2}`, { status: 'het_thung', stockNote: 'Hết thật' });
  });

  test('công nhân xóa được đơn Hết hàng của mình (chưa hoàn thành)', async () => {
    assert.equal((await worker1.del(`/api/requests/${ids.r2}`)).status, 200);
  });
});

describe('7. Khóa tài khoản có hiệu lực ngay', () => {
  test('Admin khóa cn02 -> phiên đang mở của cn02 bị từ chối, không đăng nhập lại được', async () => {
    const r = await admin.patch(`/api/users/${ids.w2}`, { isActive: false });
    assert.equal(r.status, 200);
    assert.equal((await worker2.get('/api/requests/mine')).status, 401);
    assert.equal((await worker2.login('cn02', 'Cn@12345')).status, 403);
  });

  test('đổi vai trò có hiệu lực ngay (role đọc từ CSDL, không từ token)', async () => {
    await admin.patch(`/api/users/${ids.w1}`, { role: 'stock' });
    assert.equal((await worker1.get('/api/requests')).status, 200);
    await admin.patch(`/api/users/${ids.w1}`, { role: 'worker' });
    assert.equal((await worker1.get('/api/requests')).status, 403);
  });

  test('đặt lại mật khẩu', async () => {
    await admin.post(`/api/users/${ids.w1}/reset-password`, { password: 'MoiDoi@1' });
    assert.equal((await client().login('cn01', 'Cn@12345')).status, 401);
    assert.equal((await client().login('cn01', 'MoiDoi@1')).status, 200);
  });

  test('đăng xuất xóa phiên', async () => {
    const r = await stock.post('/api/auth/logout');
    assert.equal(r.status, 200);
    assert.match(r.setCookie, /dt_session=;/);
  });
});

describe('7b. Tự đổi mật khẩu', () => {
  const dev1 = client(); // thiết bị đổi mật khẩu
  const dev2 = client(); // thiết bị khác đang đăng nhập cùng tài khoản
  const CHANGE = '/api/auth/change-password';

  test('chuẩn bị tài khoản đăng nhập trên 2 thiết bị', async () => {
    const r = await admin.post('/api/users', { username: 'doimk01', password: 'Cu@12345', fullName: 'Đổi MK', role: 'worker' });
    assert.equal(r.status, 201);
    ids.dmk = r.data.user.id;
    assert.equal((await dev1.login('doimk01', 'Cu@12345')).status, 200);
    assert.equal((await dev2.login('doimk01', 'Cu@12345')).status, 200);
  });

  test('chưa đăng nhập -> 401', async () => {
    assert.equal((await client().post(CHANGE, { currentPassword: 'x', newPassword: 'Moi@12345' })).status, 401);
  });

  test('sai mật khẩu hiện tại -> 400 (không phải 401), vẫn giữ phiên', async () => {
    const r = await dev1.post(CHANGE, { currentPassword: 'sai-roi', newPassword: 'Moi@12345' });
    assert.equal(r.status, 400);
    assert.match(r.data.error, /Mật khẩu hiện tại không đúng/);
    assert.equal((await dev1.get('/api/auth/me')).status, 200);
  });

  test('mật khẩu mới quá ngắn / trùng mật khẩu cũ / có khoảng trắng đầu cuối -> 400', async () => {
    let r = await dev1.post(CHANGE, { currentPassword: 'Cu@12345', newPassword: '123' });
    assert.equal(r.status, 400);
    assert.match(r.data.error, /ít nhất 6 ký tự/);
    r = await dev1.post(CHANGE, { currentPassword: 'Cu@12345', newPassword: 'Cu@12345' });
    assert.equal(r.status, 400);
    assert.match(r.data.error, /khác mật khẩu hiện tại/);
    r = await dev1.post(CHANGE, { currentPassword: 'Cu@12345', newPassword: ' Moi@12345' });
    assert.equal(r.status, 400);
    assert.match(r.data.error, /khoảng trắng/);
  });

  test('đổi thành công: thiết bị này vẫn đăng nhập, thiết bị khác bị đăng xuất', async () => {
    const r = await dev1.post(CHANGE, { currentPassword: 'Cu@12345', newPassword: 'Moi@12345' });
    assert.equal(r.status, 200);
    assert.match(r.setCookie, /dt_session=/);
    assert.equal((await dev1.get('/api/auth/me')).status, 200);
    const other = await dev2.get('/api/auth/me');
    assert.equal(other.status, 401);
    assert.match(other.data.error, /Mật khẩu đã được thay đổi/);
  });

  test('đăng nhập bằng mật khẩu cũ thất bại, mật khẩu mới thành công', async () => {
    assert.equal((await client().login('doimk01', 'Cu@12345')).status, 401);
    assert.equal((await dev2.login('doimk01', 'Moi@12345')).status, 200);
  });

  test('Admin đặt lại mật khẩu cũng đăng xuất mọi thiết bị đang dùng tài khoản đó', async () => {
    assert.equal((await admin.post(`/api/users/${ids.dmk}/reset-password`, { password: 'Admin@doi1' })).status, 200);
    assert.equal((await dev1.get('/api/auth/me')).status, 401);
    assert.equal((await dev2.get('/api/auth/me')).status, 401);
    assert.equal((await dev1.login('doimk01', 'Admin@doi1')).status, 200);
  });

  test('nhập sai mật khẩu hiện tại nhiều lần bị tạm khóa như đăng nhập sai', async () => {
    for (let i = 0; i < 5; i++) assert.equal((await dev1.post(CHANGE, { currentPassword: `sai-${i}`, newPassword: 'Moi@99999' })).status, 400);
    const r = await dev1.post(CHANGE, { currentPassword: 'Admin@doi1', newPassword: 'Moi@99999' });
    assert.equal(r.status, 429);
    assert.equal((await client().login('doimk01', 'Admin@doi1')).status, 429);
    // dọn bộ đếm để không ảnh hưởng các bài test chống dò theo IP phía sau
    await db.query("DELETE FROM login_failures WHERE username_key = 'doimk01'");
  });
});

describe('8. Chống dò mật khẩu', () => {
  test('sai 5 lần thì tạm khóa tên đăng nhập, nhập đúng cũng bị chặn', async () => {
    for (let i = 0; i < 5; i++) assert.equal((await client().login('stock01', `sai-${i}`)).status, 401);
    const r = await client().login('STOCK01', 'St@12345'); // khóa theo tên, không phân biệt hoa thường
    assert.equal(r.status, 429);
    assert.match(r.data.error, /thử lại sau 15 phút/);
  });

  test('tài khoản khác vẫn đăng nhập bình thường', async () => {
    assert.equal((await client().login('admin', 'Admin@123')).status, 200);
  });

  test('Admin đặt lại mật khẩu thì mở khóa', async () => {
    await admin.login('admin', 'Admin@123');
    assert.equal((await admin.post(`/api/users/${ids.s1}/reset-password`, { password: 'StMoi@123' })).status, 200);
    assert.equal((await client().login('stock01', 'StMoi@123')).status, 200);
  });

  test('đăng nhập đúng thì xóa bộ đếm lần sai', async () => {
    for (let i = 0; i < 4; i++) await client().login('cn01', `sai-${i}`);
    assert.equal((await client().login('cn01', 'MoiDoi@1')).status, 200);
    for (let i = 0; i < 4; i++) await client().login('cn01', `sai-${i}`);
    assert.equal((await client().login('cn01', 'MoiDoi@1')).status, 200);
  });

  test(`một IP sai ${MAX_PER_IP} lần (nhiều tên khác nhau) thì bị chặn tạm thời`, async () => {
    const { rows } = await db.query('SELECT count(*)::int AS n FROM login_failures');
    for (let i = rows[0].n; i < MAX_PER_IP; i++) assert.equal((await client().login(`khong-co-${i}`, 'x')).status, 401);
    assert.equal((await client().login('admin', 'Admin@123')).status, 429);
  });
});
