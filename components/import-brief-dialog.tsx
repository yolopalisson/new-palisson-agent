'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import { ClipboardPaste, Link2, Loader2, X } from 'lucide-react';
import { StatusLive } from '@/components/status-live';

type Tab = 'text' | 'url';

const MAX_TEXT = 30000;

export function ImportBriefDialog() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState<Tab>('text');
  const [text, setText] = useState('');
  const [url, setUrl] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  useEffect(() => {
    if (!open) return;
    setError(null);
    setStatus('');
  }, [open]);

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (tab === 'text' && text.trim().length < 20) {
      setError('Paste at least a paragraph of content.');
      return;
    }
    if (tab === 'url' && !url.trim()) {
      setError('Enter a URL.');
      return;
    }

    setBusy(true);
    setStatus(tab === 'url' ? 'Fetching and structuring brief…' : 'Structuring brief…');

    const res = await fetch('/api/briefs/import', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(
        tab === 'url' ? { mode: 'url', url: url.trim() } : { mode: 'text', text }
      ),
    });

    setBusy(false);
    const data = await res.json().catch(() => ({}));

    if (!res.ok) {
      setError(data.error ?? 'Import failed');
      setStatus('Import failed');
      return;
    }

    setStatus('Brief created.');
    setOpen(false);
    setText('');
    setUrl('');
    if (data.brief?.id) {
      router.push(`/briefs/${data.brief.id}`);
      router.refresh();
    }
  }

  const tabClass = (active: boolean) =>
    `inline-flex items-center justify-center gap-2 min-h-10 px-3 rounded-lg text-sm font-medium pal-focus border transition-colors ${
      active
        ? 'bg-[var(--pal-brand-soft)] border-[var(--pal-brand)] text-[var(--pal-brand-ink)]'
        : 'bg-[var(--pal-surface)] border-[var(--pal-border-strong)] text-[var(--pal-ink)] hover:bg-[var(--pal-neutral-soft)]'
    }`;

  return (
    <>
      <StatusLive message={status} />
      <Dialog.Root
        open={open}
        onOpenChange={(v) => {
          if (!busy) setOpen(v);
        }}
      >
        <Dialog.Trigger asChild>
          <button type="button" className="pal-btn-secondary pal-focus w-full sm:w-auto">
            Import brief
          </button>
        </Dialog.Trigger>

        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
          <Dialog.Content
            aria-describedby="import-brief-description"
            className="pal-glass-strong pal-card fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg max-h-[90vh] overflow-y-auto -translate-x-1/2 -translate-y-1/2 p-5 sm:p-6 space-y-4 border border-[var(--pal-border)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <Dialog.Title className="text-lg font-semibold text-[var(--pal-ink)]">
                  Import brief
                </Dialog.Title>
                <Dialog.Description id="import-brief-description" className="text-sm pal-muted mt-1">
                  Paste text or fetch a URL and let the Brief Agent structure it into a brief.
                </Dialog.Description>
              </div>
              <Dialog.Close asChild>
                <button
                  type="button"
                  aria-label="Close import dialog"
                  className="inline-flex items-center justify-center min-h-9 min-w-9 rounded-lg hover:bg-[var(--pal-neutral-soft)] pal-focus"
                >
                  <X className="w-4 h-4" aria-hidden="true" />
                </button>
              </Dialog.Close>
            </div>

            <div role="tablist" aria-label="Import source" className="grid grid-cols-2 gap-2">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'text'}
                onClick={() => {
                  setTab('text');
                  setError(null);
                }}
                disabled={busy}
                className={tabClass(tab === 'text')}
              >
                <ClipboardPaste className="w-4 h-4" aria-hidden="true" />
                Paste text
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'url'}
                onClick={() => {
                  setTab('url');
                  setError(null);
                }}
                disabled={busy}
                className={tabClass(tab === 'url')}
              >
                <Link2 className="w-4 h-4" aria-hidden="true" />
                From URL
              </button>
            </div>

            <form onSubmit={onSubmit} aria-busy={busy} className="space-y-4">
              {tab === 'text' ? (
                <div>
                  <label
                    htmlFor="import-text"
                    className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5"
                  >
                    Content
                  </label>
                  <textarea
                    id="import-text"
                    rows={8}
                    value={text}
                    onChange={(e) => setText(e.target.value)}
                    placeholder="Paste a client brief, proposal, page copy, or notes…"
                    className="pal-input"
                    maxLength={MAX_TEXT}
                  />
                  <p className="text-xs pal-muted mt-1">
                    {text.length.toLocaleString('en-ZA')} / {MAX_TEXT.toLocaleString('en-ZA')} characters
                  </p>
                </div>
              ) : (
                <div>
                  <label
                    htmlFor="import-url"
                    className="block text-sm font-medium text-[var(--pal-ink)] mb-1.5"
                  >
                    URL
                  </label>
                  <input
                    id="import-url"
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://example.com/proposal"
                    className="pal-input"
                  />
                  <p className="text-xs pal-muted mt-1">
                    Public pages only. The page text is fetched server-side and sent to the model.
                  </p>
                </div>
              )}

              {error && (
                <p
                  role="alert"
                  className="text-sm text-[var(--pal-danger-text)] bg-[var(--pal-danger-bg)] border border-red-200 rounded-lg px-3 py-2"
                >
                  {error}
                </p>
              )}

              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 pt-2">
                <Dialog.Close asChild>
                  <button
                    type="button"
                    disabled={busy}
                    className="pal-btn-secondary pal-focus w-full sm:w-auto"
                  >
                    Cancel
                  </button>
                </Dialog.Close>
                <button
                  type="submit"
                  disabled={busy}
                  className="pal-btn-primary pal-focus w-full sm:w-auto"
                >
                  {busy ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                      {tab === 'url' ? 'Fetching…' : 'Structuring…'}
                    </>
                  ) : (
                    'Create brief'
                  )}
                </button>
              </div>
            </form>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}