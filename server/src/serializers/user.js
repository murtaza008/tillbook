/** The only shape a user ever leaves the API in. No hash, no internals. */
export function serializeUser(user) {
  if (!user) return null;
  return {
    id: String(user._id ?? user.id),
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
    isDemo: Boolean(user.isDemo),
    lastLoginAt: user.lastLoginAt ?? null,
    createdAt: user.createdAt ?? null,
  };
}
