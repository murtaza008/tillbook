/**
 * Field names that reveal cost or profit. Staff responses must never contain any of them,
 * at any depth. API tests scan every staff response for these keys.
 */
export const COST_FIELDS = Object.freeze([
  'buyingPrice',
  'previousBuyingPrice',
  'unitCost',
  'cost',
  'costTotal',
  'totalCost',
  'returnedCost',
  'profit',
  'grossProfit',
  'margin',
  'marginPercent',
]);

export const canSeeCost = (role) => role === 'admin';
