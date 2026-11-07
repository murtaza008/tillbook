const id = (value) => (value ? String(value._id ?? value) : null);

/** Customer with optional purchase stats ({ visits, totalSpent, lastPurchaseAt }). */
export function serializeCustomer(customer, stats) {
  if (!customer) return null;
  return {
    id: id(customer),
    name: customer.name,
    phone: customer.phone ?? '',
    email: customer.email ?? '',
    notes: customer.notes ?? '',
    deletedAt: customer.deletedAt ?? null,
    createdAt: customer.createdAt ?? null,
    updatedAt: customer.updatedAt ?? null,
    ...(stats ?? {}),
  };
}
