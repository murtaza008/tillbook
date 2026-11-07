import { useQuery } from '@tanstack/react-query';
import { currencyDigits, formatMoney } from '@tillbook/shared/money';
import { settingsQuery } from '@/features/settings/api';

const LOCALE = 'en-US';
const FALLBACK_CURRENCY = 'USD';
const symbolCache = new Map();

function currencySymbol(currency) {
  if (!symbolCache.has(currency)) {
    symbolCache.set(
      currency,
      new Intl.NumberFormat(LOCALE, { style: 'currency', currency })
        .formatToParts(0)
        .find((part) => part.type === 'currency')?.value ?? currency,
    );
  }
  return symbolCache.get(currency);
}

/**
 * Shop currency helpers: format(minor) → "$12.50", digits for parsing input, the symbol for
 * money fields. The currency comes from shop Settings (USD until they've loaded).
 */
export function useMoney() {
  const settings = useQuery({ ...settingsQuery, enabled: true });
  const currency = settings.data?.currency ?? FALLBACK_CURRENCY;
  return {
    currency,
    digits: currencyDigits(currency),
    symbol: currencySymbol(currency),
    format: (minor, options) => formatMoney(minor, { currency, locale: LOCALE, ...options }),
  };
}
