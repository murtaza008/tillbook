import bcrypt from 'bcryptjs';
import { env } from '#src/config/env.js';

export const hashPassword = (plain) => bcrypt.hash(plain, env.BCRYPT_ROUNDS);

// Compared against when the email doesn't exist, so response time doesn't reveal
// which emails are registered.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', env.BCRYPT_ROUNDS);

export async function verifyPassword(plain, hash) {
  return bcrypt.compare(plain, hash ?? DUMMY_HASH);
}
