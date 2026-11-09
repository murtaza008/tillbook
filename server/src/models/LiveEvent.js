import mongoose from 'mongoose';

/**
 * Recent live-update events, for hosts that can't keep a websocket open (Vercel functions).
 * Clients poll GET /realtime/events. Same payloads as the Socket.IO events: ids, totals and
 * stock levels only, never cost. Kept for ten minutes.
 */
const liveEventSchema = new mongoose.Schema(
  {
    type: { type: String, required: true },
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false },
);

liveEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 600 });

export const LiveEvent = mongoose.model('LiveEvent', liveEventSchema);
