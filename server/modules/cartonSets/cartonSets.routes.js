/**
 * /api/carton-sets — bộ thùng (code thùng + tấm lót/vách) theo JO:
 *  - GET  /jo/:jo  : Stock thùng (xem code thùng khi xử lý yêu cầu) — công nhân không xem được
 *  - GET  /status  : Admin (lần tải file gần nhất)
 *  - POST /import  : Admin (tải file GhepBoThung mới, ghi đè toàn bộ)
 */
import { Router } from 'express';
import { ROLES } from '../../config.js';
import { requireRole } from '../../middleware/auth.js';
import { findCartonSetsByJo, getCartonSetStatus, importCartonSets } from './cartonSets.service.js';

const router = Router();

router.get('/jo/:jo', requireRole(ROLES.STOCK), async (req, res) => {
  res.json(await findCartonSetsByJo(req.params.jo));
});

router.get('/status', requireRole(ROLES.ADMIN), async (_req, res) => {
  res.json(await getCartonSetStatus());
});

router.post('/import', requireRole(ROLES.ADMIN), async (req, res) => {
  res.json(await importCartonSets(req.user, req.body));
});

export default router;
