const id = (value) => (value ? String(value._id ?? value) : null);

export function serializeCustomer(customer) {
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
  };
}
