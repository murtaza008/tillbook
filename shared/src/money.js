/**
 * Money helpers. All amounts are integers in minor units (cents, paisa).
 * Floats are only used at the very edge, when handing a value to Intl for display.
 */

const formatterCache = new Map();
const digitsCache = new Map();

/** Number of minor-unit digits for an ISO currency code (USD → 2, JPY → 0). */
export function currencyDigits(currency = 'USD') {
  if (!digitsCache.has(currency)) {
    const { maximumFractionDigits } = new Intl.NumberFormat('en', {
      style: 'currency',
      currency,
    }).resolvedOptions();
    digitsCache.set(currency, maximumFractionDigits ?? 2);
  }
  return digitsCache.get(currency);
}

/** Round half away from zero, so -2.5 → -3 and 2.5 → 3. */
export function roundHalfAway(value) {
  return Math.sign(value) * Math.round(Math.abs(value));
}

export function isMinor(value) {
  return Number.isSafeInteger(value);
}

const MONEY_PATTERN = /^(-)?(\d*)(?:\.(\d*))?$/;

/**
 * Parse a user-entered amount ("1,299.5", "12", ".99") into minor units without
 * going through floating point. Returns null for anything that isn't a number.
 */
export function parseMoney(input, digits = 2) {
  if (input === null || input === undefined) return null;
  const raw = typeof input === 'number' ? numberToPlainString(input) : String(input);
  const cleaned = raw.replace(/[\s,]/g, '');
  const match = MONEY_PATTERN.exec(cleaned);
  if (!match) return null;
  const [, sign, whole = '', fraction = ''] = match;
  if (whole === '' && fraction === '') return null;

  const kept = fraction.slice(0, digits).padEnd(digits, '0');
  let minor = Number(`${whole || '0'}${kept}`);
  const nextDigit = Number(fraction[digits] ?? '0');
  if (nextDigit >= 5) minor += 1;

  if (!Number.isSafeInteger(minor)) return null;
  return sign && minor !== 0 ? -minor : minor;
}

function numberToPlainString(n) {
  if (!Number.isFinite(n)) return 'NaN';
  // toFixed avoids exponent notation for the ranges money lives in.
  return Math.abs(n) < 1e21 ? n.toFixed(10).replace(/\.?0+$/, '') : String(n);
}

/** Minor units → plain decimal string for inputs: 1250 → "12.50". */
export function toMajorString(minor, digits = 2) {
  if (!isMinor(minor)) return '';
  const negative = minor < 0;
  const abs = String(Math.abs(minor)).padStart(digits + 1, '0');
  const whole = abs.slice(0, abs.length - digits);
  const fraction = digits > 0 ? `.${abs.slice(-digits)}` : '';
  return `${negative ? '-' : ''}${whole}${fraction}`;
}

/** Format minor units for display using the shop currency: 129900 → "$1,299.00". */
export function formatMoney(minor, { currency = 'USD', locale = 'en-US', signDisplay } = {}) {
  const key = `${locale}|${currency}|${signDisplay ?? ''}`;
  if (!formatterCache.has(key)) {
    formatterCache.set(
      key,
      new Intl.NumberFormat(locale, { style: 'currency', currency, signDisplay }),
    );
  }
  const digits = currencyDigits(currency);
  return formatterCache.get(key).format((minor ?? 0) / 10 ** digits);
}

/** Sum a list of minor-unit amounts, refusing anything that isn't an integer. */
export function sumMinor(values) {
  let total = 0;
  for (const value of values) {
    if (!isMinor(value)) throw new TypeError(`Expected integer minor units, got ${value}`);
    total += value;
  }
  return total;
}

/**
 * Percentage of an amount in minor units. Percent may have up to two decimals (12.5%).
 * Works in basis points to keep the arithmetic integral.
 */
export function percentOf(minor, percent) {
  const basisPoints = Math.round(percent * 100);
  return roundHalfAway((minor * basisPoints) / 10_000);
}

/**
 * Split an amount across weights so the parts always add up to the amount exactly
 * (largest remainder method). Used to spread a cart discount across lines.
 */
export function allocate(amount, weights) {
  const totalWeight = weights.reduce((sum, w) => sum + w, 0);
  if (weights.length === 0) return [];
  if (totalWeight === 0) return weights.map((_, i) => (i === 0 ? amount : 0));

  const sign = Math.sign(amount) || 1;
  const abs = Math.abs(amount);
  const exact = weights.map((w) => (abs * w) / totalWeight);
  const parts = exact.map(Math.floor);
  let remainder = abs - parts.reduce((sum, p) => sum + p, 0);

  const order = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (const { index } of order) {
    if (remainder === 0) break;
    parts[index] += 1;
    remainder -= 1;
  }
  return parts.map((p) => p * sign);
}

/** Margin as a percentage of the selling price, rounded to one decimal. */
export function marginPercent(sellingMinor, costMinor) {
  if (!sellingMinor) return 0;
  return Math.round(((sellingMinor - costMinor) / sellingMinor) * 1000) / 10;
}
