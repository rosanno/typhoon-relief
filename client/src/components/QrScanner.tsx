import { useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

/** Camera QR scanner. Calls onScan once with the decoded text, then the caller should close it. */
export default function QrScanner({ onScan, onClose }: { onScan: (text: string) => void; onClose: () => void }) {
  const done = useRef(false);

  useEffect(() => {
    const scanner = new Html5Qrcode('qr-reader');
    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: { width: 240, height: 240 } },
        (text) => {
          if (done.current) return;
          done.current = true;
          onScan(text);
        },
        () => {},
      )
      .catch(() => {
        // Camera denied or unavailable — staff can still type the code manually.
        onClose();
      });
    return () => {
      scanner
        .stop()
        .then(() => scanner.clear())
        .catch(() => {});
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="card space-y-3">
      <div id="qr-reader" className="mx-auto w-full max-w-sm overflow-hidden rounded-lg" />
      <button type="button" className="btn-secondary w-full" onClick={onClose}>
        Cancel scan
      </button>
    </div>
  );
}
