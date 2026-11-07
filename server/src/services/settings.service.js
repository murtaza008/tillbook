import { Settings, SETTINGS_ID } from '#src/models/Settings.js';

/** The shop settings document, created with defaults the first time it's needed. */
export async function getSettings({ session } = {}) {
  return Settings.findOneAndUpdate(
    { _id: SETTINGS_ID },
    { $setOnInsert: { _id: SETTINGS_ID } },
    { upsert: true, returnDocument: 'after', session, lean: true },
  );
}

/** Settings every signed-in user may read (the till needs currency, tax and receipt text). */
export function serializeSettings(s) {
  return {
    shopName: s.shopName,
    address: s.address ?? '',
    phone: s.phone ?? '',
    logoUrl: s.logoUrl ?? '',
    currency: s.currency,
    taxRate: s.taxRate ?? 0,
    receiptFooter: s.receiptFooter ?? '',
    defaultReorderLevel: s.defaultReorderLevel ?? 5,
  };
}
