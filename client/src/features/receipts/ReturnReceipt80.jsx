import { PAYMENT_METHOD_LABELS, RETURN_REASONS } from '@tillbook/shared/constants';
import { useMoney } from '@/hooks/useMoney';
import { formatDateTime } from '@/lib/format';
import { ReceiptHeader, ReceiptPaper, Row, Rule } from './ReceiptParts';

/** 80mm return receipt: what came back, against which invoice, and how it was refunded. */
export function ReturnReceipt80({ ret, settings }) {
  const { format } = useMoney();

  return (
    <ReceiptPaper label={`Return receipt ${ret.number}`}>
      <ReceiptHeader settings={settings} title="RETURN" />

      <Rule />
      <Row label="Return" value={ret.number} />
      <Row label="Date" value={formatDateTime(ret.createdAt)} />
      <Row label="Invoice" value={ret.sale.invoiceNo} />
      {ret.sale.createdAt && <Row label="Sold" value={formatDateTime(ret.sale.createdAt)} />}
      <Row label="Processed by" value={ret.user.name} />
      {ret.customer && <Row label="Customer" value={ret.customer.name} />}
      <Rule />

      <ul aria-label="Items returned" className="flex flex-col gap-[1.5mm]">
        {ret.lines.map((line) => (
          <li key={line.product}>
            <p className="wrap-break-word">{line.name}</p>
            <Row
              className="pl-[3mm]"
              label={`${line.quantity} x ${format(line.unitPrice)}`}
              value={format(line.quantity * line.unitPrice)}
            />
            {/* What the customer actually paid for these units: discounts off, tax on. */}
            {line.refundAmount - line.taxAmount < line.quantity * line.unitPrice && (
              <Row
                className="pl-[3mm]"
                label="Less discount"
                value={format(line.refundAmount - line.taxAmount - line.quantity * line.unitPrice)}
              />
            )}
            {line.taxAmount > 0 && (
              <Row className="pl-[3mm]" label="Tax" value={format(line.taxAmount)} />
            )}
          </li>
        ))}
      </ul>

      <Rule />
      <Row
        label="REFUND"
        value={format(ret.totalRefund)}
        className="mt-[1mm] text-[15px] font-medium"
      />
      <Row label="Refunded by" value={PAYMENT_METHOD_LABELS[ret.refundMethod]} />
      <Row label="Reason" value={RETURN_REASONS[ret.reason]} />
      {ret.note && <p className="mt-[1mm] wrap-break-word">{ret.note}</p>}

      <Rule />
      <p className="text-center">
        {ret.itemCount} {ret.itemCount === 1 ? 'item' : 'items'} returned
      </p>
      <p className="mt-[6mm] border-t border-black pt-[1mm] text-center">Customer signature</p>
    </ReceiptPaper>
  );
}
