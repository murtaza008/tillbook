import { currencyDigits, formatMoney } from '@tillbook/shared/money';

// Phase 10 reads these from shop Settings.
const SHOP_CURRENCY = 'USD';
const SHOP_LOCALE = 'en-US';

/** Shop currency helpers: format(minor) → "$12.50", digits for parsing input. */
export function useMoney() {
  const currency = SHOP_CURRENCY;
  return {
    currency,
    digits: currencyDigits(currency),
    symbol:
      new Intl.NumberFormat(SHOP_LOCALE, { style: 'currency', currency })
        .formatToParts(0)
        .find((part) => part.type === 'currency')?.value ?? currency,
    format: (minor, options) => formatMoney(minor, { currency, locale: SHOP_LOCALE, ...options }),
  };
}
