import { useState } from 'react';
import { flushSync } from 'react-dom';
import { useSearchParams } from 'react-router';
import { SEARCH_INPUT_ID } from '@/features/pos/constants';
import { Register } from '@/features/pos/Register';
import { SaleComplete } from '@/features/pos/SaleComplete';
import { useCurrentUser } from '@/hooks/useCurrentUser';

/**
 * The till. After payment the finished sale is shown (?sale=<id> keeps it there on refresh)
 * until the cashier starts the next one.
 *
 * Which screen shows is local state, switched synchronously: a scanner can type the next
 * barcode a few milliseconds after "New sale", and every character has to land in the
 * search box. The URL follows a moment later (router navigation is asynchronous).
 */
export default function PosPage() {
  const user = useCurrentUser();
  const [params, setParams] = useSearchParams();
  const urlSale = params.get('sale');
  const [saleId, setSaleId] = useState(urlSale);
  const [seenUrlSale, setSeenUrlSale] = useState(urlSale);

  // Back/forward or a pasted link changes the URL: follow it.
  if (urlSale !== seenUrlSale) {
    setSeenUrlSale(urlSale);
    setSaleId(urlSale);
  }

  const startNewSale = () => {
    flushSync(() => setSaleId(null));
    document.getElementById(SEARCH_INPUT_ID)?.focus();
    setParams({}, { replace: true });
  };

  if (saleId) return <SaleComplete saleId={saleId} onNewSale={startNewSale} />;
  return (
    <Register
      user={user}
      onSaleComplete={(sale) => {
        setSaleId(sale.id);
        setParams({ sale: sale.id });
      }}
    />
  );
}
