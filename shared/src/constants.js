export const ROLES = Object.freeze({ ADMIN: 'admin', STAFF: 'staff' });
export const ROLE_VALUES = Object.values(ROLES);

export const STOCK_MOVEMENT_TYPES = Object.freeze({
  SALE: 'sale',
  RETURN: 'return',
  STOCK_IN: 'stock_in',
  ADJUSTMENT: 'adjustment',
  IMPORT: 'import',
});
export const STOCK_MOVEMENT_TYPE_VALUES = Object.values(STOCK_MOVEMENT_TYPES);

export const PAYMENT_METHODS = Object.freeze({
  CASH: 'cash',
  CARD: 'card',
  BANK_TRANSFER: 'bank_transfer',
});
export const PAYMENT_METHOD_VALUES = Object.values(PAYMENT_METHODS);
export const PAYMENT_METHOD_LABELS = Object.freeze({
  cash: 'Cash',
  card: 'Card',
  bank_transfer: 'Bank transfer',
});

export const SALE_STATUS = Object.freeze({
  COMPLETED: 'completed',
  PARTIALLY_RETURNED: 'partially_returned',
  RETURNED: 'returned',
});
export const SALE_STATUS_VALUES = Object.values(SALE_STATUS);

export const ADJUSTMENT_REASONS = Object.freeze({
  damaged: 'Damaged',
  lost: 'Lost',
  count_correction: 'Count correction',
});

export const ACTIVITY_ACTIONS = Object.freeze({
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  RESTORE: 'restore',
});

export const SOCKET_EVENTS = Object.freeze({
  STOCK_UPDATED: 'stock:updated',
  SALE_CREATED: 'sale:created',
  RETURN_CREATED: 'return:created',
});

export const ERROR_CODES = Object.freeze({
  VALIDATION_ERROR: 'VALIDATION_ERROR',
  UNAUTHENTICATED: 'UNAUTHENTICATED',
  FORBIDDEN: 'FORBIDDEN',
  NOT_FOUND: 'NOT_FOUND',
  CONFLICT: 'CONFLICT',
  INSUFFICIENT_STOCK: 'INSUFFICIENT_STOCK',
  PRICE_CHANGED: 'PRICE_CHANGED',
  RATE_LIMITED: 'RATE_LIMITED',
  INTERNAL_ERROR: 'INTERNAL_ERROR',
});

export const PAGINATION = Object.freeze({ DEFAULT_LIMIT: 25, MAX_LIMIT: 100 });

export const RETURN_REASONS = Object.freeze({
  damaged: 'Faulty or damaged',
  wrong_item: 'Wrong item',
  not_needed: 'No longer needed',
  other: 'Other',
});
export const RETURN_REASON_VALUES = Object.keys(RETURN_REASONS);

export const SALE_STATUS_LABELS = Object.freeze({
  completed: 'Completed',
  partially_returned: 'Partly returned',
  returned: 'Returned',
});
