import {
  ArrowLeftRight,
  ChartColumn,
  History,
  LayoutDashboard,
  Package,
  ReceiptText,
  ScanBarcode,
  Settings,
  Undo2,
  Users,
} from 'lucide-react';

/** Sidebar sections, in order. Items without a group sit above the first section. */
export const NAV_GROUPS = [
  { id: 'sell', label: 'Sell' },
  { id: 'inventory', label: 'Inventory' },
  { id: 'insights', label: 'Insights' },
  { id: 'admin', label: 'Shop' },
];

/**
 * Sidebar + command palette source of truth. `roles` lists who can see the page;
 * `description` is shown when hovering the item.
 */
export const NAV_ITEMS = [
  {
    to: '/dashboard',
    label: 'Dashboard',
    icon: LayoutDashboard,
    roles: ['admin'],
    description: 'Today against last week, sales and profit trends, what needs attention.',
  },
  {
    to: '/pos',
    label: 'POS',
    icon: ScanBarcode,
    roles: ['admin', 'staff'],
    group: 'sell',
    shortcut: 'G P',
    description: 'Scan or search products, take payment and print the receipt.',
  },
  {
    to: '/sales',
    label: 'Sales',
    icon: ReceiptText,
    roles: ['admin', 'staff'],
    group: 'sell',
    description: 'Every invoice with its payment, returns and totals.',
  },
  {
    to: '/returns',
    label: 'Returns',
    icon: Undo2,
    roles: ['admin', 'staff'],
    group: 'sell',
    description: 'Goods brought back against an invoice, and the refunds given.',
  },
  {
    to: '/customers',
    label: 'Customers',
    icon: Users,
    roles: ['admin', 'staff'],
    group: 'sell',
    description: 'Regulars, what they spend and what they buy.',
  },
  {
    to: '/products',
    label: 'Products',
    icon: Package,
    roles: ['admin', 'staff'],
    group: 'inventory',
    description: 'The catalogue: prices, barcodes, categories and stock levels.',
  },
  {
    to: '/stock',
    label: 'Stock',
    icon: ArrowLeftRight,
    roles: ['admin'],
    group: 'inventory',
    badge: 'lowStock',
    description: 'Deliveries, adjustments, the full ledger and what to reorder.',
  },
  {
    to: '/reports',
    label: 'Reports',
    icon: ChartColumn,
    roles: ['admin'],
    group: 'insights',
    description: 'Sales by day or month and product performance, exportable to Excel.',
  },
  {
    to: '/activity',
    label: 'Activity',
    icon: History,
    roles: ['admin'],
    group: 'insights',
    description: 'Who changed what, and when, with the before and after.',
  },
  {
    to: '/settings',
    label: 'Settings',
    icon: Settings,
    roles: ['admin'],
    group: 'admin',
    description: 'Shop details, receipts, tax and currency, and staff accounts.',
  },
];

export function navForRole(role) {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}

/** The role's items split into the sidebar's sections, empty sections left out. */
export function navSectionsForRole(role) {
  const items = navForRole(role);
  const sections = [{ id: null, label: null, items: items.filter((i) => !i.group) }];
  for (const group of NAV_GROUPS) {
    sections.push({ ...group, items: items.filter((i) => i.group === group.id) });
  }
  return sections.filter((s) => s.items.length > 0);
}

export function homePathForRole(role) {
  return role === 'admin' ? '/dashboard' : '/pos';
}
