import { useState } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { Command } from 'cmdk';
import {
  CornerDownLeft,
  Monitor,
  Moon,
  Package,
  ReceiptText,
  Search,
  Sun,
  UserRound,
} from 'lucide-react';
import { Dialog as D } from 'radix-ui';
import { useNavigate } from 'react-router';
import { navForRole } from '@/app/navigation';
import { Kbd } from '@/components/ui/Kbd';
import { useDebounced } from '@/hooks/useDebounced';
import { useMoney } from '@/hooks/useMoney';
import { api } from '@/lib/api';
import { cn } from '@/lib/cn';
import { formatDate } from '@/lib/format';
import { setTheme, useTheme } from '@/lib/theme';

const groupHeading =
  '[&_[cmdk-group-heading]]:px-2 [&_[cmdk-group-heading]]:pt-2 [&_[cmdk-group-heading]]:pb-1 [&_[cmdk-group-heading]]:text-xs [&_[cmdk-group-heading]]:font-medium [&_[cmdk-group-heading]]:text-fg-muted';

function Item({ icon: Icon, children, hint, onSelect, value, keywords }) {
  return (
    <Command.Item
      value={value}
      keywords={keywords}
      onSelect={onSelect}
      className="flex h-9 cursor-default items-center gap-2.5 rounded-md px-2 text-base text-fg outline-none select-none data-[selected=true]:bg-subtle"
    >
      {Icon && <Icon size={16} strokeWidth={1.75} className="text-fg-muted" aria-hidden="true" />}
      <span className="flex-1 truncate">{children}</span>
      {hint && <span className="text-sm text-fg-muted">{hint}</span>}
    </Command.Item>
  );
}

/**
 * Ctrl+K palette: pages, products by name/SKU/barcode, invoices by number, and customers by
 * name, phone or email.
 */
export function CommandPalette({ open, onOpenChange, role }) {
  const navigate = useNavigate();
  const { pref: themePref } = useTheme();
  const pages = navForRole(role);
  const { format } = useMoney();
  const [search, setSearch] = useState('');
  const term = useDebounced(search.trim());

  const products = useQuery({
    queryKey: ['products', 'palette', term],
    queryFn: ({ signal }) =>
      api.get('/products', { query: { q: term, limit: 6 }, signal }).then((r) => r.data),
    enabled: open && term.length >= 2,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
  const productResults = term.length >= 2 ? (products.data ?? []) : [];

  // "INV-000123", "inv123" and "123" all find invoice 123; other text matches customer names.
  const invoiceDigits = /^(?:inv-?)?(\d+)$/i.exec(term)?.[1];
  const invoiceQuery = invoiceDigits ?? term;
  const invoices = useQuery({
    queryKey: ['sales', 'palette', invoiceQuery],
    queryFn: ({ signal }) =>
      api.get('/sales', { query: { q: invoiceQuery, limit: 5 }, signal }).then((r) => r.data),
    enabled: open && term.length >= 2,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
  const invoiceResults = term.length >= 2 ? (invoices.data ?? []) : [];

  // Name, email or phone (digits match whatever the formatting).
  const customers = useQuery({
    queryKey: ['customers', 'palette', term],
    queryFn: ({ signal }) =>
      api.get('/customers', { query: { q: term, limit: 5 }, signal }).then((r) => r.data),
    enabled: open && term.length >= 2,
    staleTime: 30_000,
    placeholderData: keepPreviousData,
  });
  const customerResults = term.length >= 2 ? (customers.data ?? []) : [];

  const go = (to) => {
    onOpenChange(false);
    navigate(to, { viewTransition: true });
  };

  return (
    <D.Root open={open} onOpenChange={onOpenChange}>
      <D.Portal>
        <D.Overlay className="fixed inset-0 z-50 bg-overlay data-[state=closed]:animate-fade-out data-[state=open]:animate-fade-in" />
        <D.Content
          aria-describedby={undefined}
          className={cn(
            'fixed top-[12vh] left-1/2 z-50 w-[calc(100vw-32px)] max-w-[600px] -translate-x-1/2 overflow-hidden',
            'rounded-lg border border-border bg-surface shadow-dialog',
            'data-[state=closed]:animate-fade-out data-[state=open]:animate-pop-in',
          )}
        >
          <D.Title className="sr-only">Command palette</D.Title>
          <Command label="Command palette" loop className="flex flex-col">
            <div className="flex items-center gap-2.5 border-b border-border px-3.5">
              <Search size={16} strokeWidth={1.75} className="text-fg-muted" aria-hidden="true" />
              <Command.Input
                autoFocus
                value={search}
                onValueChange={setSearch}
                placeholder="Search pages, products, invoices or customers…"
                className="h-12 flex-1 bg-transparent text-md outline-none placeholder:text-fg-muted focus-visible:outline-none"
              />
              <Kbd>Esc</Kbd>
            </div>
            <Command.List
              className={cn(
                'max-h-[min(60vh,420px)] scrollbar-thin overflow-y-auto p-1.5',
                groupHeading,
              )}
            >
              <Command.Empty className="px-3 py-8 text-center text-fg-muted">
                {products.isFetching || invoices.isFetching || customers.isFetching
                  ? 'Searching…'
                  : 'No matches. Try a page name, product name, SKU or barcode.'}
              </Command.Empty>
              {customerResults.length > 0 && (
                <Command.Group heading="Customers">
                  {customerResults.map((customer) => (
                    <Item
                      key={customer.id}
                      value={`customer ${customer.id}`}
                      keywords={[term, customer.name, customer.phone, customer.email]}
                      icon={UserRound}
                      hint={customer.phone || customer.email}
                      onSelect={() => go(`/customers/${customer.id}`)}
                    >
                      {customer.name}
                    </Item>
                  ))}
                </Command.Group>
              )}
              {invoiceResults.length > 0 && (
                <Command.Group heading="Invoices">
                  {invoiceResults.map((sale) => (
                    <Item
                      key={sale.id}
                      value={`invoice ${sale.id}`}
                      keywords={[term, sale.invoiceNo, sale.customer?.name ?? '']}
                      icon={ReceiptText}
                      hint={`${format(sale.total)} · ${formatDate(sale.createdAt)}`}
                      onSelect={() => go(`/sales/${sale.id}`)}
                    >
                      <span className="font-mono">{sale.invoiceNo}</span>
                      <span className="ml-2 text-sm text-fg-muted">
                        {sale.customer?.name ?? 'Walk-in'}
                      </span>
                    </Item>
                  ))}
                </Command.Group>
              )}
              {productResults.length > 0 && (
                <Command.Group heading="Products">
                  {productResults.map((product) => (
                    <Item
                      key={product.id}
                      value={`product ${product.id}`}
                      // Server already matched these; the term keeps cmdk from filtering them out.
                      keywords={[term, product.name, product.sku, product.barcode ?? '']}
                      icon={Package}
                      hint={`${format(product.sellingPrice)} · ${product.stock} in stock`}
                      onSelect={() => go(`/products?product=${product.id}`)}
                    >
                      {product.name}
                      <span className="ml-2 font-mono text-sm text-fg-muted">{product.sku}</span>
                    </Item>
                  ))}
                </Command.Group>
              )}
              <Command.Group heading="Pages">
                {pages.map((page) => (
                  <Item
                    key={page.to}
                    value={`page ${page.label}`}
                    icon={page.icon}
                    onSelect={() => go(page.to)}
                  >
                    {page.label}
                  </Item>
                ))}
              </Command.Group>
              <Command.Group heading="Appearance">
                {[
                  ['light', 'Light theme', Sun],
                  ['dark', 'Dark theme', Moon],
                  ['system', 'Match system theme', Monitor],
                ].map(([value, label, icon]) => (
                  <Item
                    key={value}
                    value={`theme ${label}`}
                    keywords={['theme', 'appearance', 'mode', value]}
                    icon={icon}
                    hint={themePref === value ? 'Current' : undefined}
                    onSelect={() => {
                      onOpenChange(false);
                      setTheme(value);
                    }}
                  >
                    {label}
                  </Item>
                ))}
              </Command.Group>
            </Command.List>
            <div className="flex items-center gap-4 border-t border-border bg-bg px-3.5 py-2 text-xs text-fg-muted">
              <span className="flex items-center gap-1.5">
                <Kbd>↑</Kbd>
                <Kbd>↓</Kbd> to move
              </span>
              <span className="flex items-center gap-1.5">
                <Kbd>
                  <CornerDownLeft size={11} strokeWidth={2} aria-label="Enter" />
                </Kbd>
                to open
              </span>
            </div>
          </Command>
        </D.Content>
      </D.Portal>
    </D.Root>
  );
}
