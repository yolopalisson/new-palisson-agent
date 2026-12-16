'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import * as Dialog from '@radix-ui/react-dialog';
import { Loader2, Unplug } from 'lucide-react';
import { StatusLive } from '@/components/status-live';

export function DisconnectGa4Button() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState('');

  async function onDisconnect() {
    setError(null);
    setStatus('Disconnecting Google Analytics…');
    setBusy(true);
    const res = await fetch('/api/auth/google/disconnect', { method: 'POST' });
    setBusy(false);
    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Failed to disconnect Google Analytics');
      setStatus('Failed to disconnect');
      return;
    }
    setOpen(false);
    setStatus('Google Analytics disconnected.');
    router.refresh();
  }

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
          <button type="button" className="pal-btn-compact pal-btn-secondary pal-focus">
            <Unplug className="w-3.5 h-3.5" aria-hidden="true" />
            Disconnect
          </button>
        </Dialog.Trigger>

        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
          <Dialog.Content
            aria-describedby="disconnect-ga4-description"
            className="pal-glass-strong pal-card fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 p-5 sm:p-6 space-y-4 border border-[var(--pal-border)]"
          >
            <Dialog.Title className="text-lg font-semibold text-[var(--pal-ink)]">
              Disconnect Google Analytics?
            </Dialog.Title>
            <Dialog.Description
              id="disconnect-ga4-description"
              className="text-sm pal-muted"
            >
              The saved read-only token will be revoked and deleted. Live GA4 data and
              analytics-grounded agent context will stop until you reconnect.
            </Dialog.Description>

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
                  autoFocus
                  className="pal-btn-secondary pal-focus w-full sm:w-auto"
                >
                  Cancel
                </button>
              </Dialog.Close>
              <button
                type="button"
                onClick={onDisconnect}
                disabled={busy}
                className="pal-btn-primary pal-focus w-full sm:w-auto"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Disconnecting…
                  </>
                ) : (
                  'Disconnect'
                )}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}