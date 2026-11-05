import { conflict, forbidden, notFound } from '#src/lib/errors.js';
import { paginate, searchFilter } from '#src/lib/pagination.js';
import { hashPassword } from '#src/lib/password.js';
import { User } from '#src/models/User.js';
import { serializeUser } from '#src/serializers/user.js';
import { diffChanges, logActivity } from './activity.service.js';
import { revokeUserSessions } from './auth.service.js';

const AUDIT_FIELDS = ['name', 'email', 'role', 'active'];
const pick = (doc) => Object.fromEntries(AUDIT_FIELDS.map((key) => [key, doc[key]]));

export async function listUsers({ page, limit, sort, q, role, status }) {
  const filter = { ...searchFilter(q, ['name', 'email']) };
  if (role) filter.role = role;
  if (status) filter.active = status === 'active';
  return paginate(User, filter, { page, limit, sort }, { map: serializeUser });
}

export async function getUser(id) {
  const user = await User.findById(id).lean();
  if (!user) throw notFound('User not found.');
  return serializeUser(user);
}

async function assertEmailFree(email, exceptId) {
  const existing = await User.exists({ email, ...(exceptId ? { _id: { $ne: exceptId } } : {}) });
  if (existing)
    throw conflict('A user with this email already exists.', { email: 'Already in use' });
}

export async function createUser(input, audit) {
  await assertEmailFree(input.email);
  const user = await User.create({
    name: input.name,
    email: input.email,
    role: input.role,
    passwordHash: await hashPassword(input.password),
  });
  await logActivity({
    ...audit,
    action: 'create',
    entity: 'user',
    entityId: user._id,
    label: user.name,
    after: pick(user),
  });
  return serializeUser(user);
}

export async function updateUser(id, input, audit) {
  const user = await User.findById(id);
  if (!user) throw notFound('User not found.');
  if (user.isDemo) {
    throw forbidden('Demo accounts can’t be changed. They are shared by everyone trying the demo.');
  }

  const isSelf = String(user._id) === audit.actor.id;
  if (isSelf && input.active === false) {
    throw forbidden('You can’t deactivate your own account.');
  }
  if (isSelf && input.role && input.role !== user.role) {
    throw forbidden('You can’t change your own role. Ask another admin.');
  }
  if (input.email && input.email !== user.email) await assertEmailFree(input.email, user._id);

  const before = pick(user);
  for (const key of AUDIT_FIELDS) {
    if (input[key] !== undefined) user[key] = input[key];
  }
  const passwordReset = Boolean(input.password);
  if (passwordReset) user.passwordHash = await hashPassword(input.password);
  await user.save();

  // Losing access or credentials ends existing sessions right away.
  if (input.active === false || passwordReset || (input.role && input.role !== before.role)) {
    await revokeUserSessions(user._id, passwordReset ? 'password_reset' : 'access_changed');
  }

  const changes = diffChanges(before, pick(user));
  if (passwordReset) {
    changes.before.password = '••••••';
    changes.after.password = 'reset by admin';
  }
  await logActivity({
    ...audit,
    action: 'update',
    entity: 'user',
    entityId: user._id,
    label: user.name,
    changes,
  });
  return serializeUser(user);
}
