import { PAYMENT_METHOD_LABELS } from '@tillbook/shared/constants';
import { useMoney } from '@/hooks/useMoney';
import { formatDateTime } from '@/lib/format';

function Row({ label, value, className = '' }) {
  return (
    <div className={`flex justify-between gap-3 ${className}`}>
      <span className="min-w-0">{label}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </div>
  );
}

const Rule = () => (
  <div aria-hidden="true" className="my-[2.5mm] border-t border-dashed border-black" />
);

/**
 * 80mm thermal receipt. 72mm of content (the printable width of most 80mm printers),
 * monospace, black only.
 */
export function Receipt80({ sale, settings }) {
  const { format } = useMoney();
  const address = settings.address?.split('\n').filter(Boolean) ?? [];

  return (
    <article
      aria-label={`Receipt ${sale.invoiceNo}`}
      className="w-[80mm] bg-white px-[4mm] py-[5mm] font-mono text-[12px] leading-[1.4] text-black"
    >
      <header className="flex flex-col items-center gap-[1mm] text-center">
        {settings.logoUrl && (
          <img
            src={settings.logoUrl}
            alt=""
            className="mb-[1.5mm] max-h-[18mm] max-w-[48mm] object-contain grayscale"
          />
        )}
        <h1 className="font-mono text-[15px] font-medium tracking-normal text-black">
          {settings.shopName}
        </h1>
        {address.map((line) => (
          <p key={line}>{line}</p>
        ))}
        {settings.phone && <p>{settings.phone}</p>}
      </header>

      <Rule />
      <Row label="Invoice" value={sale.invoiceNo} />
      <Row label="Date" value={formatDateTime(sale.createdAt)} />
      <Row label="Cashier" value={sale.cashier.name} />
      {sale.customer && <Row label="Customer" value={sale.customer.name} />}
      <Rule />

      <ul aria-label="Items" className="flex flex-col gap-[1.5mm]">
        {sale.lines.map((line) => (
          <li key={line.product}>
            <p className="break-words">{line.name}</p>
            <Row
              className="pl-[3mm]"
              label={`${line.quantity} x ${format(line.unitPrice)}`}
              value={format(line.quantity * line.unitPrice)}
            />
            {line.lineDiscount > 0 && (
              <Row
                className="pl-[3mm]"
                label={
                  line.discount?.type === 'percent'
                    ? `Discount ${line.discount.value}%`
                    : 'Discount'
                }
                value={format(-line.lineDiscount)}
              />
            )}
          </li>
        ))}
      </ul>

      <Rule />
      <Row label="Subtotal" value={format(sale.subtotal)} />
      {sale.lineDiscountTotal > 0 && (
        <Row label="Item discounts" value={format(-sale.lineDiscountTotal)} />
      )}
      {sale.cartDiscountAmount > 0 && (
        <Row
          label={
            sale.cartDiscount?.type === 'percent'
              ? `Discount ${sale.cartDiscount.value}%`
              : 'Discount'
          }
          value={format(-sale.cartDiscountAmount)}
        />
      )}
      {sale.taxTotal > 0 && <Row label={`Tax ${sale.taxRate}%`} value={format(sale.taxTotal)} />}
      <Row label="TOTAL" value={format(sale.total)} className="mt-[1mm] text-[15px] font-medium" />
      <Row
        label={PAYMENT_METHOD_LABELS[sale.paymentMethod]}
        value={format(sale.amountTendered)}
        className="mt-[1mm]"
      />
      {sale.paymentMethod === 'cash' && <Row label="Change" value={format(sale.change)} />}

      <Rule />
      <p className="text-center">
        {sale.itemCount} {sale.itemCount === 1 ? 'item' : 'items'}
      </p>
      {settings.receiptFooter && (
        <p className="mt-[2mm] text-center whitespace-pre-line">{settings.receiptFooter}</p>
      )}
    </article>
  );
}
