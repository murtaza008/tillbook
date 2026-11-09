import { useState } from 'react';
import { Package, Plus, Trash2 } from 'lucide-react';
import { Page } from '@/components/layout/Page';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Card, CardBody, CardHeader } from '@/components/ui/Card';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import {
  Dialog,
  DialogBody,
  DialogContent,
  DialogFooter,
  DialogTrigger,
} from '@/components/ui/Dialog';
import { Drawer, DrawerContent, DrawerSection, DrawerTrigger } from '@/components/ui/Drawer';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { EmptyState } from '@/components/ui/EmptyState';
import { Field } from '@/components/ui/Field';
import { Input, InputGroup } from '@/components/ui/Input';
import { Kbd } from '@/components/ui/Kbd';
import { PageHeader } from '@/components/ui/PageHeader';
import { Segmented } from '@/components/ui/Segmented';
import { Select } from '@/components/ui/Select';
import { Skeleton, SkeletonText } from '@/components/ui/Skeleton';
import { Table, TableContainer, TBody, TD, TH, THead, TR } from '@/components/ui/Table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import { toast } from '@/components/ui/Toast';
import { Tooltip } from '@/components/ui/Tooltip';
import { formatMoney } from '@tillbook/shared/money';

const rows = [
  { sku: 'CBL-USBC-1M', name: 'USB-C to USB-C cable 1m', stock: 42, price: 899 },
  { sku: 'PB-10K-SLM', name: 'Slim power bank 10,000 mAh', stock: 3, price: 2999 },
  { sku: 'CHG-65W-GAN', name: '65W GaN charger, 2 ports', stock: 0, price: 4499 },
];

function Section({ title, children }) {
  return (
    <Card>
      <CardHeader title={title} />
      <CardBody className="flex flex-wrap items-start gap-3">{children}</CardBody>
    </Card>
  );
}

/** Development-only page showing every base component in each state. */
export default function UiPreview() {
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [period, setPeriod] = useState('30d');

  return (
    <Page className="flex flex-col gap-4">
      <PageHeader
        title="UI components"
        description="Base components in their states. Only available in development."
      />

      <Section title="Buttons">
        <Button variant="primary">
          <Plus strokeWidth={1.75} /> Add product
        </Button>
        <Button>Secondary</Button>
        <Button variant="ghost">Ghost</Button>
        <Button variant="danger">Delete</Button>
        <Button variant="primary" loading>
          Saving
        </Button>
        <Button variant="primary" size="lg">
          Charge $42.00
        </Button>
        <Button size="sm">Small</Button>
        <Button disabled>Disabled</Button>
        <Tooltip content="Remove line">
          <Button variant="ghost" size="icon" aria-label="Remove line">
            <Trash2 strokeWidth={1.75} />
          </Button>
        </Tooltip>
      </Section>

      <Section title="Inputs">
        <Field label="Product name" required className="w-64">
          <Input placeholder="USB-C cable 1m" />
        </Field>
        <Field label="Selling price" hint="What the customer pays" className="w-40">
          <InputGroup leading="$" inputMode="decimal" className="num" defaultValue="8.99" />
        </Field>
        <Field label="SKU" error="Already exists" className="w-48">
          <Input defaultValue="CBL-USBC-1M" className="font-mono" />
        </Field>
        <Field label="Category" className="w-48">
          <Select
            placeholder="Choose a category"
            options={[
              { value: 'cables', label: 'Cables' },
              { value: 'chargers', label: 'Chargers' },
              { value: 'power-banks', label: 'Power banks' },
            ]}
          />
        </Field>
      </Section>

      <Section title="Badges and keys">
        <Badge>Neutral</Badge>
        <Badge tone="accent">Admin</Badge>
        <Badge tone="warning" dot>
          Low stock
        </Badge>
        <Badge tone="danger" dot>
          Out of stock
        </Badge>
        <Badge tone="outline">Returned</Badge>
        <span className="flex items-center gap-1 text-sm text-fg-muted">
          <Kbd>F9</Kbd> Checkout
        </span>
      </Section>

      <Section title="Overlays and feedback">
        <Dialog>
          <DialogTrigger asChild>
            <Button>Open dialog</Button>
          </DialogTrigger>
          <DialogContent title="Receive stock" description="Add goods delivered by a supplier.">
            <DialogBody className="flex flex-col gap-3">
              <Field label="Supplier">
                <Input />
              </Field>
              <Field label="Reference">
                <Input className="font-mono" />
              </Field>
            </DialogBody>
            <DialogFooter>
              <Button variant="ghost">Cancel</Button>
              <Button
                variant="primary"
                loading={saving}
                onClick={() => {
                  setSaving(true);
                  setTimeout(() => setSaving(false), 1200);
                }}
              >
                Save
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>

        <Drawer>
          <DrawerTrigger asChild>
            <Button>Open drawer</Button>
          </DrawerTrigger>
          <DrawerContent title="USB-C to USB-C cable 1m" description="CBL-USBC-1M">
            <DrawerSection title="Stock">42 in stock</DrawerSection>
            <DrawerSection title="Pricing">{formatMoney(899)}</DrawerSection>
          </DrawerContent>
        </Drawer>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button>Row actions</Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            <DropdownMenuItem>Edit</DropdownMenuItem>
            <DropdownMenuItem>Adjust stock</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem tone="danger" onSelect={() => setConfirmOpen(true)}>
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>

        <Button onClick={() => toast.success('Product saved')}>Success toast</Button>
        <Button
          onClick={() =>
            toast('Product deleted', {
              description: 'USB-C to USB-C cable 1m',
              action: { label: 'Undo', onClick: () => toast('Product restored') },
            })
          }
        >
          Toast with undo
        </Button>
        <Button onClick={() => toast.error('Could not save. Check your connection and try again.')}>
          Error toast
        </Button>

        <ConfirmDialog
          open={confirmOpen}
          onOpenChange={setConfirmOpen}
          title="Delete “USB-C to USB-C cable 1m”?"
          description="It will be hidden from the catalogue and POS. Past invoices keep it."
          confirmLabel="Delete product"
          onConfirm={() => setConfirmOpen(false)}
        />
      </Section>

      <Section title="Tabs">
        <Tabs defaultValue="info" className="w-full">
          <TabsList>
            <TabsTrigger value="info">Info</TabsTrigger>
            <TabsTrigger value="movements">Stock movements</TabsTrigger>
            <TabsTrigger value="sales">Sales</TabsTrigger>
          </TabsList>
          <TabsContent value="info" className="pt-3 text-fg-secondary">
            Info tab
          </TabsContent>
          <TabsContent value="movements" className="pt-3 text-fg-secondary">
            Movements tab
          </TabsContent>
          <TabsContent value="sales" className="pt-3 text-fg-secondary">
            Sales tab
          </TabsContent>
        </Tabs>
        <Segmented
          aria-label="Period"
          value={period}
          onValueChange={setPeriod}
          options={[
            { value: '30d', label: '30 days' },
            { value: '12m', label: '12 months' },
          ]}
        />
      </Section>

      <Card>
        <CardHeader title="Table" />
        <div className="p-4">
          <TableContainer>
            <Table>
              <THead>
                <tr>
                  <TH>SKU</TH>
                  <TH>Name</TH>
                  <TH align="right">Stock</TH>
                  <TH align="right">Price</TH>
                </tr>
              </THead>
              <TBody>
                {rows.map((row) => (
                  <TR key={row.sku} interactive tabIndex={0}>
                    <TD className="font-mono text-sm text-fg-secondary">{row.sku}</TD>
                    <TD>{row.name}</TD>
                    <TD numeric>
                      {row.stock === 0 ? (
                        <Badge tone="danger">Out</Badge>
                      ) : row.stock < 5 ? (
                        <Badge tone="warning">{row.stock}</Badge>
                      ) : (
                        row.stock
                      )}
                    </TD>
                    <TD numeric>{formatMoney(row.price)}</TD>
                  </TR>
                ))}
              </TBody>
            </Table>
          </TableContainer>
        </div>
      </Card>

      <Section title="Skeleton and empty state">
        <div className="flex w-64 flex-col gap-2">
          <Skeleton className="h-6 w-32" />
          <SkeletonText className="w-56" />
          <SkeletonText className="w-40" />
        </div>
        <div className="flex-1 rounded-lg border border-border">
          <EmptyState
            icon={Package}
            title="No products yet"
            description="Add your first product or import your Excel sheet."
            action={<Button variant="primary">Add product</Button>}
          />
        </div>
      </Section>
    </Page>
  );
}
