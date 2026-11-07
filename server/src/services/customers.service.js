import { conflict } from '#src/lib/errors.js';
import { escapeRegex, paginate } from '#src/lib/pagination.js';
import { Customer } from '#src/models/Customer.js';
import { serializeCustomer } from '#src/serializers/customer.js';
import { logActivity } from './activity.service.js';

const digits = (value) => value.replace(/\D/g, '');

function searchFilter(q) {
  const filter = { deletedAt: null };
  if (!q) return filter;
  const pattern = new RegExp(escapeRegex(q), 'i');
  const or = [{ name: pattern }, { email: pattern }, { phone: pattern }];
  // "555 0142" should find "+1 (555) 014-2…": match phone digits ignoring formatting.
  const phoneDigits = digits(q);
  if (phoneDigits.length >= 3) {
    or.push({ phone: new RegExp(phoneDigits.split('').join('\\D*')) });
  }
  filter.$or = or;
  return filter;
}

export function listCustomers(query) {
  return paginate(Customer, searchFilter(query.q), query, { map: serializeCustomer });
}

/** One phone number, one customer: quick-create at the till must not make duplicates. */
async function assertPhoneFree(phone, exceptId) {
  if (!phone) return;
  const pattern = new RegExp(`^\\D*${digits(phone).split('').join('\\D*')}\\D*$`);
  const existing = await Customer.findOne({
    phone: pattern,
    deletedAt: null,
    ...(exceptId ? { _id: { $ne: exceptId } } : {}),
  }).lean();
  if (existing) {
    throw conflict(`${existing.name} already has this phone number.`, {
      phone: `Already used by ${existing.name}`,
    });
  }
}

export async function createCustomer(input, audit) {
  await assertPhoneFree(input.phone);
  const customer = await Customer.create(input);
  await logActivity({
    ...audit,
    action: 'create',
    entity: 'customer',
    entityId: customer._id,
    label: customer.name,
    after: customer,
    omit: ['deletedAt'],
  });
  return serializeCustomer(customer);
}
