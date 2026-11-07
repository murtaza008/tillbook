import { useQuery } from '@tanstack/react-query';
import { useParams, useSearchParams } from 'react-router';
import { saleQuery } from '@/features/pos/api';
import { PrintSheet } from '@/features/receipts/PrintSheet';
import { Receipt80 } from '@/features/receipts/Receipt80';
import { settingsQuery } from '@/features/settings/api';

/** Print-only sale receipt (/print/receipt/:id); ?autoprint=1 prints on load. */
export default function ReceiptPrintPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const sale = useQuery(saleQuery(id));
  const settings = useQuery(settingsQuery);
  const ready = Boolean(sale.data && settings.data);

  return (
    <PrintSheet
      ready={ready}
      error={sale.error ?? settings.error}
      autoprint={params.get('autoprint') === '1'}
      backTo={`/sales/${id}`}
      errorTitle="This receipt couldn’t be loaded"
    >
      {ready && <Receipt80 sale={sale.data} settings={settings.data} />}
    </PrintSheet>
  );
}
