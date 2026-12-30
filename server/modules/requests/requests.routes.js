/**
 * /api/requests — quyền kiểm tra tại từng route:
 *  - POST   /        : Công nhân gửi yêu cầu
 *  - GET    /mine    : Công nhân xem yêu cầu của mình
 *  - GET    /        : Stock thùng xem toàn bộ (lọc JO/Line/ngày/trạng thái)
 *  - GET    /lines   : Stock thùng — danh sách Line cho bộ lọc
 *  - GET    /:id     : Công nhân (chỉ yêu cầu của mình) hoặc Stock thùng
 *  - PATCH  /:id     : Stock thùng đổi trạng thái / ghi chú
 *  - DELETE /:id     : Công nhân (yêu cầu của mình, chưa hoàn thành) hoặc Stock thùng (mọi yêu cầu)
 * Admin dùng được tất cả các route trên (requireRole luôn cho Admin qua).
 */
import { Router } from 'express';
import { ROLES } from '../../config.js';
import { requireRole } from '../../middleware/auth.js';
import { idParam } from '../../utils/validation.js';
import {
  createRequest, deleteRequest, getRequest, listAllRequests, listMyRequests, listRequestLines, updateRequestByStock,
} from './requests.service.js';

const router = Router();
const workerOnly = requireRole(ROLES.WORKER);
const stockOnly = requireRole(ROLES.STOCK);

router.post('/', workerOnly, async (req, res) => {
  res.status(201).json({ request: await createRequest(req.user, req.body) });
});

router.get('/mine', workerOnly, async (req, res) => {
  res.json(await listMyRequests(req.user, req.query));
});

router.get('/', stockOnly, async (req, res) => {
  res.json(await listAllRequests(req.query));
});

router.get('/lines', stockOnly, async (_req, res) => {
  res.json({ lines: await listRequestLines() });
});

router.get('/:id', requireRole(ROLES.WORKER, ROLES.STOCK), async (req, res) => {
  res.json({ request: await getRequest(req.user, idParam(req.params.id)) });
});

router.patch('/:id', stockOnly, async (req, res) => {
  res.json({ request: await updateRequestByStock(req.user, idParam(req.params.id), req.body) });
});

router.delete('/:id', requireRole(ROLES.WORKER, ROLES.STOCK), async (req, res) => {
  res.json(await deleteRequest(req.user, idParam(req.params.id)));
});

export default router;
