/** Building blocks shared by the 80mm sale and return receipts. Black only, monospace. */

export function Row({ label, value, className = '' }) {
  return (
    <div className={`flex justify-between gap-3 ${className}`}>
      <span className="min-w-0">{label}</span>
      <span className="shrink-0 tabular-nums">{value}</span>
    </div>
  );
}

export function Rule() {
  return <div aria-hidden="true" className="my-[2.5mm] border-t border-dashed border-black" />;
}

/** 72mm of content: the printable width of most 80mm printers. */
export function ReceiptPaper({ label, children }) {
  return (
    <article
      aria-label={label}
      // Paper is always light, whatever the app theme.
      data-theme="light"
      className="w-[80mm] bg-white px-[4mm] py-[5mm] font-mono text-[12px] leading-[1.4] text-black"
    >
      {children}
    </article>
  );
}

export function ReceiptHeader({ settings, title }) {
  const address = settings.address?.split('\n').filter(Boolean) ?? [];
  return (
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
      {title && <p className="mt-[2mm] text-[13px] font-medium tracking-wide">{title}</p>}
    </header>
  );
}
