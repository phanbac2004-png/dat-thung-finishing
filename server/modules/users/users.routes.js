/** /api/users — CHỈ Admin (requireRole('admin') gắn ở app.js). */
import { Router } from 'express';
import { idParam } from '../../utils/validation.js';
import { createUser, listUsers, resetPassword, updateUser } from './users.service.js';

const router = Router();

router.get('/', async (_req, res) => {
  res.json({ users: await listUsers() });
});

router.post('/', async (req, res) => {
  res.status(201).json({ user: await createUser(req.body) });
});

router.patch('/:id', async (req, res) => {
  res.json({ user: await updateUser(req.user, idParam(req.params.id), req.body) });
});

router.post('/:id/reset-password', async (req, res) => {
  await resetPassword(idParam(req.params.id), req.body);
  res.json({ ok: true });
});

export default router;
