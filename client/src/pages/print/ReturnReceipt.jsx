import { useQuery } from '@tanstack/react-query';
import { useParams, useSearchParams } from 'react-router';
import { PrintSheet } from '@/features/receipts/PrintSheet';
import { ReturnReceipt80 } from '@/features/receipts/ReturnReceipt80';
import { returnQuery } from '@/features/sales/api';
import { settingsQuery } from '@/features/settings/api';

/** Print-only return receipt (/print/return/:id); ?autoprint=1 prints on load. */
export default function ReturnReceiptPrintPage() {
  const { id } = useParams();
  const [params] = useSearchParams();
  const ret = useQuery(returnQuery(id));
  const settings = useQuery(settingsQuery);
  const ready = Boolean(ret.data && settings.data);

  return (
    <PrintSheet
      ready={ready}
      error={ret.error ?? settings.error}
      autoprint={params.get('autoprint') === '1'}
      backTo={ret.data ? `/sales/${ret.data.sale.id}` : '/returns'}
      errorTitle="This return receipt couldn’t be loaded"
    >
      {ready && <ReturnReceipt80 ret={ret.data} settings={settings.data} />}
    </PrintSheet>
  );
}
