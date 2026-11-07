import { SOCKET_EVENTS } from '@tillbook/shared/constants';
import { currencyDigits } from '@tillbook/shared/money';
import { withTransaction } from '#src/lib/db.js';
import { conflict } from '#src/lib/errors.js';
import { broadcast } from '#src/lib/realtime.js';
import { Product } from '#src/models/Product.js';
import { Sale } from '#src/models/Sale.js';
import { Settings, SETTINGS_ID } from '#src/models/Settings.js';
import { diffChanges, hasChanges, logActivity } from './activity.service.js';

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

/** The log keeps "logo changed", not a copy of the image. */
function logoNote(value) {
  return value ? 'Logo set' : 'No logo';
}

/**
 * Change shop settings. Amounts are stored in minor units of the shop currency, so moving
 * to a currency with a different number of decimals (USD → JPY) would change the meaning of
 * every price; that's only allowed before anything has a price.
 */
export async function updateSettings(input, audit) {
  const current = await getSettings();

  if (input.currency && input.currency !== current.currency) {
    const from = currencyDigits(current.currency);
    const to = currencyDigits(input.currency);
    if (from !== to && ((await Product.exists({})) || (await Sale.exists({})))) {
      throw conflict(
        `${input.currency} uses ${to} decimal places and ${current.currency} uses ${from}. Prices are stored in the smallest unit, so switching would change every amount. Choose a currency with ${from} decimal places.`,
        { currency: `Needs ${from} decimal places` },
      );
    }
  }

  const next = { ...current, ...input };
  const changes = diffChanges(serializeSettings(current), serializeSettings(next));
  if (!hasChanges(changes)) return serializeSettings(current);

  if ('logoUrl' in changes.after) {
    changes.before.logoUrl = logoNote(current.logoUrl);
    changes.after.logoUrl = logoNote(next.logoUrl);
  }

  const saved = await withTransaction(async (session) => {
    const doc = await Settings.findOneAndUpdate(
      { _id: SETTINGS_ID },
      { $set: input },
      { returnDocument: 'after', session, lean: true },
    );
    await logActivity({
      ...audit,
      session,
      action: 'update',
      entity: 'settings',
      label: 'Shop settings',
      changes,
    });
    return doc;
  });

  const out = serializeSettings(saved);
  // Open tills pick up a new tax rate, currency or receipt text straight away.
  broadcast(SOCKET_EVENTS.SETTINGS_UPDATED, { at: new Date().toISOString() });
  return out;
}
