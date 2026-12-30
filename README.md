# Hệ thống Đặt thùng Finishing

Website nội bộ để Công nhân đặt thùng carton và Stock thùng tiếp nhận, xử lý yêu cầu.

**Kiến trúc:** React (Vite) + MUI → API Express (chạy dạng Vercel Function) → PostgreSQL (Neon).
Frontend không truy cập CSDL trực tiếp, mọi thao tác đều đi qua API. Quyền được kiểm tra ở
Backend: tự gõ URL hoặc gọi API sai vai trò đều bị trả về 401/403.

## Vai trò

| Vai trò | Làm được gì |
|---|---|
| **Công nhân** | Đặt vật tư (Loại vật tư, Line, Tên JO, Tên / quy cách, Số lượng + đơn vị); xem yêu cầu của mình và theo dõi trạng thái, ghi chú của Stock; xóa yêu cầu của mình khi chưa hoàn thành |
| **Stock thùng** | Xem toàn bộ yêu cầu; tìm theo JO; lọc theo loại vật tư, Line, ngày đặt, trạng thái; xem chi tiết và code thùng của JO; chuyển trạng thái; ghi chú xử lý; xóa yêu cầu |

**Loại vật tư:** đầu phiếu đặt có các ô chọn **Thùng carton** (mặc định) · **Băng dính** · **Giấy in** ·
**Túi bóng khí** · **Khác**. Mỗi yêu cầu đặt 1 loại. Thùng carton tính theo "thùng". Các loại khác chọn hoặc tự gõ
đơn vị (cuộn, tờ, ram, cái, kg…). Danh sách loại nằm ở `ITEM_TYPES` trong `server/config.js` và `src/constants.js`;
thêm loại mới thì phải sửa cả 2 file và ràng buộc `carton_requests_item_type_check` trong `schema.js`.
Bên Stock, vật tư không phải thùng có nhãn loại ở danh sách. Code thùng (GhepBoThung) chỉ hiện với Thùng carton.
Yêu cầu cũ đều là Thùng carton.
| **Admin** | **Tất cả chức năng**: tạo, sửa, khóa tài khoản, đặt lại mật khẩu; tải file Plan sản xuất; tải file bộ thùng (GhepBoThung); đặt thùng như Công nhân; xem và xử lý yêu cầu như Stock thùng |

**Xóa yêu cầu:** Công nhân xóa được yêu cầu **của mình** khi **chưa hoàn thành** (yêu cầu Đã hoàn thành
không có nút xóa, API cũng chặn). Stock thùng và Admin xóa được mọi yêu cầu. Luôn phải bấm xác nhận. Đây là
xóa mềm: yêu cầu bị ẩn khỏi mọi màn hình nhưng CSDL vẫn giữ (`deleted_at`, `deleted_by`), nên khôi phục được
khi xóa nhầm bằng lệnh `UPDATE carton_requests SET deleted_at = NULL, deleted_by = NULL WHERE id = <mã>`.

**Hết hàng:** trong chi tiết yêu cầu, Stock bấm **Hết hàng** (cạnh nút Xóa) và **bắt buộc ghi lý do**. Yêu cầu
chuyển sang trạng thái *Hết hàng* (màu đỏ) và trả về công nhân đã đặt: ở *Yêu cầu của tôi* thẻ hiện đỏ kèm lý do,
đầu trang có thanh báo "Có N yêu cầu bị Stock trả về do hết hàng". Stock vẫn chuyển lại trạng thái khác được khi có
hàng; công nhân xóa được đơn Hết hàng của mình. (Mã trạng thái trong CSDL vẫn là `het_thung`, chỉ đổi chữ hiển thị.)

Trạng thái: **Mới tiếp nhận** → **Đang xử lý** → **Đã hoàn thành** (hoặc **Hết hàng**). Stock có thể chuyển qua lại
giữa các trạng thái. Hệ thống ghi lại người và giờ đổi trạng thái, cùng giờ hoàn thành.

## Line và JO lấy từ Plan (quy tắc giống hệ thống Tẩy Bẩn)

Admin tải file **THV PRODUCTION PLAN** (.xlsm/.xlsx) ở menu *Plan sản xuất*. Hệ thống đọc sheet `Plan`:

- **Line** = phần số đầu của cột `Resource Name` (vd `04AB` → Line 4). Các mã không có số đầu
  như BACKUP, ODL, Sample Line... bị bỏ qua.
- **JO** = cột `JO No`. Công nhân có thể nhập JO đầy đủ (`26M02246AE79`) hoặc JO rút gọn, tức bỏ 4 ký tự cuối (`26M02246`).
  Yêu cầu luôn được lưu bằng **JO đầy đủ**. Nếu JO rút gọn khớp nhiều JO trong cùng Line, hệ thống
  bắt công nhân chọn JO đầy đủ.
- JO **không bắt buộc** phải có trong Plan. Có trường hợp Plan mới đã bỏ JO nhưng chuyền vẫn cần thùng,
  nên công nhân có thể tự gõ JO. Form sẽ nhắc "JO này không có trong Plan…", yêu cầu vẫn gửi được và được
  lưu đúng JO đã gõ (in hoa). JO tự gõ chỉ gồm chữ không dấu, số, dấu gạch ngang (4–50 ký tự). Bên Stock,
  JO đó có nhãn **Ngoài Plan** (`carton_requests.jo_in_plan = FALSE`) để kiểm tra lại.
- Line vẫn phải chọn từ Plan.
- Mỗi lần tải Plan mới sẽ **thay thế toàn bộ** Plan cũ. Các yêu cầu đã gửi không bị ảnh hưởng.

File Plan được đọc ngay trên trình duyệt của Admin, chỉ gửi danh sách Resource/JO (~80 KB) lên
server, vì file gốc (~5 MB) vượt giới hạn 4.5 MB mỗi request của Vercel.

## Code thùng theo JO (file GhepBoThung)

File **GhepBoThung.xlsx** nằm trên SharePoint công ty (phải đăng nhập), nên web chưa tự đọc được.
Muốn tự đồng bộ thì cần IT cấp quyền Microsoft Graph. Hiện tại cập nhật thủ công:

1. Mở file trên SharePoint → *File → Tạo bản sao → Tải xuống bản sao*.
2. Vào Admin → *Bộ thùng* → **Chọn file GhepBoThung** → **Cập nhật bộ thùng**.

Hệ thống tự tìm dòng tên cột (ưu tiên sheet `GhepBo`), đọc các cột JO, Khách, Subcode thùng, Kích thước thùng,
Số thùng, Loại tấm, Subcode tấm, Kích thước tấm, Tấm / thùng, Tổng tấm, Ghi chú. Tên cột không phân biệt hoa
thường, dấu hay khoảng trắng. Mỗi lần tải sẽ **thay thế toàn bộ** dữ liệu cũ.

- **Stock thùng:** mở chi tiết yêu cầu sẽ thấy JO đó dùng code thùng nào, kèm kích thước, số thùng và tấm lót/vách.
- **Công nhân:** không thấy code thùng, chỉ chọn Line + JO và đặt như bình thường. API tra code thùng cũng chặn công nhân.
- **Admin:** tra thử 1 JO ngay ở trang *Bộ thùng*.

## Đồng bộ dữ liệu

Màn hình Stock tự tải lại mỗi 10 giây và báo *"Có N yêu cầu đặt thùng mới"* khi có yêu cầu mới.
Màn hình Công nhân tự tải lại mỗi 15 giây. Khi quay lại tab, dữ liệu được tải ngay.
Hệ thống dùng polling vì Vercel Function không giữ được kết nối WebSocket lâu dài.

## Cấu trúc thư mục

```
api/index.js                 Vercel Function, chuyển mọi /api/* vào Express
server/
  app.js                     Express app: gắn middleware + router từng module
  config.js                  Vai trò, trạng thái, hằng số
  local.js                   Chạy API trên máy (npm run dev)
  db/                        schema.js (bảng), index.js (kết nối pg), pglite-driver.js (Postgres nhúng cho local/test), setup.js
  middleware/                auth.js (xác thực + phân quyền), errors.js
  modules/<chức năng>/       *.routes.js (HTTP) + *.service.js (nghiệp vụ + SQL)
    auth/ users/ plan/ requests/ cartonSets/
  utils/                     errors.js, validation.js
src/
  api/                       client.js (fetch), services.js (API theo nhóm)
  auth/                      AuthContext, RequireRole
  components/                AppShell, StatusChip, Notifier...
  features/plan/             parsePlanFile.js (đọc Excel trên trình duyệt)
  features/cartonSets/       parseCartonSetFile.js (đọc file GhepBoThung trên trình duyệt)
  pages/worker|stock|admin/  Giao diện theo vai trò (tách bundle riêng)
tests/e2e.test.js            Kiểm thử toàn quy trình qua HTTP
```

Muốn thêm chức năng mới: tạo `server/modules/<tên>/`, gắn router trong `server/app.js`, rồi thêm
trang trong `src/pages/`.

## Chạy nhanh: bấm đúp `start-web.bat`

File này tự kiểm tra Node.js, cài thư viện ở lần đầu, tạo `.env` nếu chưa có (kèm mật khẩu Admin
ngẫu nhiên, in ra màn hình), tắt server cũ còn sót, khởi động web, rồi mở trình duyệt. Nó cũng in
ra địa chỉ để điện thoại cùng mạng Wi-Fi truy cập. Muốn tắt web thì đóng cửa sổ
"Dat thung Finishing".

## Chạy trên máy (phát triển)

Yêu cầu Node.js 20 trở lên.

```powershell
npm install
copy .env.example .env      # điền JWT_SECRET (>= 32 ký tự) và ADMIN_PASSWORD
npm run dev
```

- Web: http://localhost:5191. Điện thoại cùng mạng Wi-Fi truy cập qua `http://<IP máy>:5191`.
- Nếu `.env` không có `DATABASE_URL`, hệ thống tự dùng **PGlite** (PostgreSQL nhúng, lưu ở `.data/`)
  nên không cần cài PostgreSQL. Có `DATABASE_URL` thì dùng CSDL đó.
- Lần chạy đầu sẽ tự tạo bảng và tài khoản Admin theo `ADMIN_USERNAME` / `ADMIN_PASSWORD`.

Kiểm thử: `npm test`. Lệnh này chạy 30 ca kiểm thử với CSDL trong bộ nhớ, không đụng dữ liệu thật.
Muốn chạy trên PostgreSQL thật (qua driver `pg` giống Vercel), đặt biến `TEST_DATABASE_URL` trỏ tới
một CSDL **dành riêng để test**, vì các bảng trong đó sẽ bị xóa.

## Triển khai lên Vercel

1. **Đưa code lên GitHub** (repo private), rồi trên Vercel chọn *Add New → Project → Import* repo đó.
   Framework sẽ tự nhận là Vite, không cần sửa gì thêm vì `vercel.json` đã cấu hình sẵn.
2. **Tạo database:** trong project Vercel, vào *Storage → Create → Neon (Postgres)* rồi *Connect* vào
   project. Vercel sẽ tự thêm biến `DATABASE_URL`.
3. **Thêm biến môi trường** (*Settings → Environment Variables*):
   - `JWT_SECRET`: chuỗi ngẫu nhiên tối thiểu 32 ký tự. Tạo bằng lệnh
     `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
4. **Tạo bảng + Admin đầu tiên** (chạy 1 lần trên máy, dùng chuỗi kết nối Neon):
   ```powershell
   $env:DATABASE_URL="postgresql://...neon.tech/...?sslmode=require"
   $env:ADMIN_USERNAME="admin"; $env:ADMIN_PASSWORD="<mật khẩu mạnh>"
   npm run db:setup
   ```
5. **Deploy lại** (*Deployments → Redeploy*). Đăng nhập bằng Admin, tải Plan, tạo tài khoản Công nhân
   và Stock thùng.

## Bảo mật đã áp dụng

- Mật khẩu băm bằng bcrypt. Phiên đăng nhập là JWT (12 giờ) nằm trong cookie `httpOnly`, `Secure`,
  `SameSite=Lax`, nên JavaScript trên trang không đọc được token.
- Mỗi request đều đọc lại tài khoản từ CSDL. Khi Admin khóa tài khoản hoặc đổi vai trò, thay đổi
  **có hiệu lực ngay**, không phải chờ token hết hạn.
- Người gửi và giờ gửi lấy từ phiên đăng nhập và giờ của server, client không giả mạo được.
- Công nhân chỉ xem được yêu cầu của mình. Hỏi yêu cầu của người khác sẽ nhận 404.
- Mọi dữ liệu đầu vào đều được kiểm tra lại ở Backend. SQL dùng tham số hóa, không ghép chuỗi.
- Request ghi dữ liệu bắt buộc phải là JSON. Kết hợp với cookie SameSite, điều này chặn CSRF.
- Admin không thể tự khóa mình hoặc tự hạ quyền của mình.
- Chống dò mật khẩu (`server/modules/auth/login-throttle.js`): sai 5 lần trong 15 phút thì tạm khóa
  tên đăng nhập đó; một IP sai 50 lần trong 15 phút thì tạm chặn IP. Ngưỡng IP để rộng vì cả xưởng dùng
  chung 1 IP Wi-Fi. Đăng nhập đúng hoặc Admin đặt lại mật khẩu sẽ mở khóa ngay.
- **Đổi mật khẩu** (nút hình chìa khóa trên thanh tiêu đề, mọi vai trò): phải nhập đúng mật khẩu hiện
  tại. Nhập sai được tính như đăng nhập sai, nên cũng bị tạm khóa sau 5 lần. Mật khẩu mới tối thiểu 6 ký tự,
  phải khác mật khẩu cũ, không có khoảng trắng ở đầu hoặc cuối.
- Đổi mật khẩu hoặc Admin đặt lại mật khẩu sẽ tăng `users.session_version`. Token cũ mang số cũ nên bị
  từ chối ngay: **các thiết bị khác đang đăng nhập tài khoản đó bị đăng xuất**. Thiết bị vừa tự đổi thì
  được cấp phiên mới nên vẫn dùng tiếp.
- Thêm bảng mới vào `schema.js` thì phải chạy lại `npm run db:setup` với `DATABASE_URL` của Neon
  trước khi deploy, vì Vercel không tự tạo bảng.

## Giới hạn hiện tại

- Ô ngày trên bộ lọc hiển thị theo ngôn ngữ của trình duyệt (dd/mm/yyyy nếu trình duyệt dùng tiếng Việt).
