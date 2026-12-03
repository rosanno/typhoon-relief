import { useEffect, useState } from 'react';
import QRCode from 'qrcode';
import type { Household } from '../lib/types';

function QrCard({ code, name, sub }: { code: string; name: string; sub: string }) {
  const [src, setSrc] = useState('');
  useEffect(() => {
    QRCode.toDataURL(code, { margin: 1, width: 160 }).then(setSrc);
  }, [code]);
  return (
    <div className="break-inside-avoid rounded-lg border border-slate-400 p-3 text-center">
      {src && <img src={src} alt={`QR code ${code}`} className="mx-auto h-32 w-32" />}
      <div className="mt-1 text-sm font-bold">{name}</div>
      <div className="font-mono text-xs">{code}</div>
      <div className="text-[11px] text-slate-600">{sub}</div>
    </div>
  );
}

/** Printable sheet of QR cards: one per household member plus one household claim card. */
export default function PrintSheet({ household, onClose }: { household: Household; onClose: () => void }) {
  return (
    <div className="fixed inset-0 z-50 overflow-auto bg-white p-4">
      <div className="no-print mb-4 flex gap-2">
        <button className="btn" onClick={() => window.print()}>
          Print
        </button>
        <button className="btn-secondary" onClick={onClose}>
          Close
        </button>
      </div>
      <div className="print-sheet">
        <h2 className="mb-3 text-lg font-bold">
          {household.head_name} household — {household.barangay}
        </h2>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <QrCard code={household.code} name="Household (relief claims)" sub={household.head_name} />
          {household.members.map((m) => (
            <QrCard key={m.code} code={m.code} name={m.full_name} sub="Check-in at evacuation center" />
          ))}
        </div>
      </div>
    </div>
  );
}
