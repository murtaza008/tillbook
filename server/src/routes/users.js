import { Router } from 'express';
import { z } from 'zod';
import { ROLE_VALUES } from '@tillbook/shared/constants';
import { userCreateSchema, userUpdateSchema } from '@tillbook/shared/schemas';
import { listQuery } from '#src/lib/pagination.js';
import { idParam } from '#src/lib/params.js';
import { requireAuth, requireRole } from '#src/middleware/auth.js';
import { validate } from '#src/middleware/validate.js';
import { auditContext } from '#src/services/activity.service.js';
import * as users from '#src/services/users.service.js';

export const usersRouter = Router();

const usersListQuery = listQuery(['name', 'email', 'role', 'lastLoginAt', 'createdAt'], 'name', {
  role: z.enum(ROLE_VALUES).optional(),
  status: z.enum(['active', 'inactive']).optional(),
});

usersRouter.use(requireAuth, requireRole('admin'));

usersRouter.get('/', validate({ query: usersListQuery }), async (req, res) => {
  res.json(await users.listUsers(req.valid.query));
});

usersRouter.get('/:id', validate({ params: idParam }), async (req, res) => {
  res.json({ data: await users.getUser(req.valid.params.id) });
});

usersRouter.post('/', validate({ body: userCreateSchema }), async (req, res) => {
  res.status(201).json({ data: await users.createUser(req.valid.body, auditContext(req)) });
});

usersRouter.patch(
  '/:id',
  validate({ params: idParam, body: userUpdateSchema }),
  async (req, res) => {
    const data = await users.updateUser(req.valid.params.id, req.valid.body, auditContext(req));
    res.json({ data });
  },
);
