import { PAYMENT_METHOD_LABELS } from '@tillbook/shared/constants';
import { useMoney } from '@/hooks/useMoney';
import { formatDateTime } from '@/lib/format';
import { ReceiptHeader, ReceiptPaper, Row, Rule } from './ReceiptParts';

/** 80mm thermal receipt for a sale. */
export function Receipt80({ sale, settings }) {
  const { format } = useMoney();

  return (
    <ReceiptPaper label={`Receipt ${sale.invoiceNo}`}>
      <ReceiptHeader settings={settings} />

      <Rule />
      <Row label="Invoice" value={sale.invoiceNo} />
      <Row label="Date" value={formatDateTime(sale.createdAt)} />
      <Row label="Cashier" value={sale.cashier.name} />
      {sale.customer && <Row label="Customer" value={sale.customer.name} />}
      <Rule />

      <ul aria-label="Items" className="flex flex-col gap-[1.5mm]">
        {sale.lines.map((line) => (
          <li key={line.product}>
            <p className="wrap-break-word">{line.name}</p>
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
    </ReceiptPaper>
  );
}
