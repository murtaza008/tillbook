import mongoose from 'mongoose';

/**
 * One refresh-token session per sign-in. The refresh JWT carries the session id and the
 * current token id (jti); each refresh rotates the jti. Presenting an old jti means the
 * token was stolen or replayed, so the whole session is revoked.
 */
const sessionSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    jtiHash: { type: String, required: true },
    previousJtiHash: { type: String, default: null },
    rotatedAt: { type: Date, default: null },
    remember: { type: Boolean, default: true },
    userAgent: { type: String, default: '' },
    ip: { type: String, default: '' },
    expiresAt: { type: Date, required: true },
    revokedAt: { type: Date, default: null },
    revokedReason: { type: String, default: null },
  },
  { timestamps: true },
);

// MongoDB removes expired sessions on its own.
sessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

export const Session = mongoose.model('Session', sessionSchema);
