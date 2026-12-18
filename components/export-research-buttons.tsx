'use client';

import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { StatusLive } from '@/components/status-live';
import { sanitizeFilename } from '@/lib/format';
import { researchToDocx, researchToPdf } from '@/lib/export';

function downloadBlob(filename: string, blob: Blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export function ExportResearchButtons({ payload }: { payload: any }) {
  const [busy, setBusy] = useState<'pdf' | 'docx' | null>(null);
  const [status, setStatus] = useState('');
  const [error, setError] = useState<string | null>(null);

  const base = sanitizeFilename(payload?.competitor || payload?.title || 'research');

  async function onExport(kind: 'pdf' | 'docx') {
    setError(null);
    setBusy(kind);
    setStatus(kind === 'pdf' ? 'Generating PDF…' : 'Generating DOCX…');

    try {
      const blob = kind === 'pdf' ? await researchToPdf(payload) : await researchToDocx(payload);
      downloadBlob(`${base}.${kind}`, blob);
      setStatus(kind === 'pdf' ? 'PDF downloaded.' : 'DOCX downloaded.');
    } catch (e: any) {
      setError(e?.message ?? 'Export failed');
      setStatus('Export failed');
    } finally {
      setBusy(null);
    }
  }

  return (
    <>
      <StatusLive message={status} />

      <button
        type="button"
        onClick={() => onExport('pdf')}
        disabled={!!busy}
        className="pal-btn-compact pal-btn-secondary pal-focus w-full sm:w-auto"
      >
        {busy === 'pdf' ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            PDF…
          </>
        ) : (
          'Export PDF'
        )}
      </button>

      <button
        type="button"
        onClick={() => onExport('docx')}
        disabled={!!busy}
        className="pal-btn-compact pal-btn-secondary pal-focus w-full sm:w-auto"
      >
        {busy === 'docx' ? (
          <>
            <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
            DOCX…
          </>
        ) : (
          'Export DOCX'
        )}
      </button>

      {error && (
        <span role="alert" className="col-span-2 text-xs text-[var(--pal-danger-text)] break-words">
          {error}
        </span>
      )}
    </>
  );
}