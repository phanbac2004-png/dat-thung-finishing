/**
 * /api/plan
 *  - GET  /lines        : Công nhân (chọn Line trong form)
 *  - GET  /lines/:line/jos : Công nhân (gợi ý + kiểm tra JO theo Line)
 *  - GET  /status       : Admin (thông tin lần tải Plan gần nhất)
 *  - POST /import       : Admin (tải Plan mới, ghi đè toàn bộ)
 */
import { Router } from 'express';
import { ROLES } from '../../config.js';
import { requireRole } from '../../middleware/auth.js';
import { requiredString } from '../../utils/validation.js';
import { getPlanStatus, importPlan, listJosForLine, listPlanLines } from './plan.service.js';

const router = Router();

router.get('/lines', requireRole(ROLES.WORKER, ROLES.ADMIN), async (_req, res) => {
  res.json({ lines: await listPlanLines() });
});

router.get('/lines/:line/jos', requireRole(ROLES.WORKER, ROLES.ADMIN), async (req, res) => {
  const line = requiredString(req.params.line, 'Line', { max: 20 });
  res.json({ jos: await listJosForLine(line) });
});

router.get('/status', requireRole(ROLES.ADMIN), async (_req, res) => {
  res.json(await getPlanStatus());
});

router.post('/import', requireRole(ROLES.ADMIN), async (req, res) => {
  res.json(await importPlan(req.user, req.body));
});

export default router;
