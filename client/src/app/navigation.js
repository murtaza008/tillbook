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

/** Sidebar + command palette source of truth. `roles` lists who can see the page. */
export const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, roles: ['admin'] },
  { to: '/pos', label: 'POS', icon: ScanBarcode, roles: ['admin', 'staff'], shortcut: 'G P' },
  { to: '/sales', label: 'Sales', icon: ReceiptText, roles: ['admin', 'staff'] },
  { to: '/returns', label: 'Returns', icon: Undo2, roles: ['admin', 'staff'] },
  { to: '/products', label: 'Products', icon: Package, roles: ['admin', 'staff'] },
  { to: '/stock', label: 'Stock', icon: ArrowLeftRight, roles: ['admin'], badge: 'lowStock' },
  { to: '/customers', label: 'Customers', icon: Users, roles: ['admin', 'staff'] },
  { to: '/reports', label: 'Reports', icon: ChartColumn, roles: ['admin'] },
  { to: '/activity', label: 'Activity', icon: History, roles: ['admin'] },
  { to: '/settings', label: 'Settings', icon: Settings, roles: ['admin'] },
];

export function navForRole(role) {
  return NAV_ITEMS.filter((item) => item.roles.includes(role));
}

export function homePathForRole(role) {
  return role === 'admin' ? '/dashboard' : '/pos';
}
