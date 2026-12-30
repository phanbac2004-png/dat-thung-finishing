/**
 * Express app — dùng chung cho Vercel Function (api/index.js) và server local (server/local.js).
 * Thêm chức năng mới: tạo thư mục trong server/modules/<tên>/ rồi gắn router ở đây.
 */
import express from 'express';
import cookieParser from 'cookie-parser';
import { ROLES } from './config.js';
import { requireAuth, requireRole } from './middleware/auth.js';
import { apiNotFound, errorHandler, noStore, requireJsonForWrites } from './middleware/errors.js';
import authRoutes from './modules/auth/auth.routes.js';
import cartonSetRoutes from './modules/cartonSets/cartonSets.routes.js';
import planRoutes from './modules/plan/plan.routes.js';
import requestRoutes from './modules/requests/requests.routes.js';
import userRoutes from './modules/users/users.routes.js';

const app = express();
app.disable('x-powered-by');
app.set('trust proxy', 1);

// 4 MB: đủ cho danh sách Line/JO rút gọn từ file Plan, dưới giới hạn 4.5 MB của Vercel.
app.use(express.json({ limit: '4mb' }));
app.use(cookieParser());
app.use('/api', noStore, requireJsonForWrites);

app.get('/api/health', (_req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api/users', requireAuth, requireRole(ROLES.ADMIN), userRoutes);
app.use('/api/plan', requireAuth, planRoutes);
app.use('/api/requests', requireAuth, requestRoutes);
app.use('/api/carton-sets', requireAuth, cartonSetRoutes);

app.use('/api', apiNotFound);
app.use(errorHandler);

export default app;
