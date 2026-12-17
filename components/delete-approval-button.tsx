'use client';

import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Loader2, Trash2 } from 'lucide-react';
import { StatusLive } from '@/components/status-live';

export function DeleteApprovalButton({
  artifactId,
  subject,
  recipient,
  status,
  disabled = false,
  compact = false,
  onDeleted,
}: {
  artifactId: string;
  subject: string;
  recipient?: string;
  status: string;
  disabled?: boolean;
  compact?: boolean;
  onDeleted: (id: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [localStatus, setLocalStatus] = useState('');

  async function onDelete() {
    setError(null);
    setLocalStatus('Deleting outreach item…');
    setBusy(true);

    const res = await fetch(`/api/artifacts/${artifactId}`, { method: 'DELETE' });
    setBusy(false);

    if (!res.ok) {
      const d = await res.json().catch(() => ({}));
      setError(d.error ?? 'Failed to delete outreach item');
      setLocalStatus('Failed to delete outreach item');
      return;
    }

    setOpen(false);
    setLocalStatus('Outreach item deleted.');
    onDeleted(artifactId);
  }

  const triggerClass = compact
    ? 'pal-btn-compact pal-btn-secondary pal-focus w-full sm:w-auto text-[var(--pal-danger-text)]'
    : 'pal-btn-secondary pal-focus w-full sm:w-auto text-[var(--pal-danger-text)]';

  const isSent = status === 'sent';

  return (
    <>
      <StatusLive message={localStatus} />

      <Dialog.Root
        open={open}
        onOpenChange={(v) => {
          if (!busy && !disabled) setOpen(v);
        }}
      >
        <Dialog.Trigger asChild>
          <button type="button" disabled={disabled} className={triggerClass}>
            <Trash2 className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'} aria-hidden="true" />
            Delete
          </button>
        </Dialog.Trigger>

        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
          <Dialog.Content
            aria-describedby="delete-approval-description"
            className="pal-glass-strong pal-card fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-md -translate-x-1/2 -translate-y-1/2 p-5 sm:p-6 space-y-4 border border-[var(--pal-border)]"
          >
            <Dialog.Title className="text-lg font-semibold text-[var(--pal-ink)]">
              {isSent ? 'Delete sent outreach record?' : 'Delete outreach draft?'}
            </Dialog.Title>
            <Dialog.Description id="delete-approval-description" className="text-sm pal-muted">
              {isSent
                ? `The record for “${subject}”${recipient ? ` to ${recipient}` : ''} will be removed from the queue. The email has already been sent and cannot be unsent.`
                : `“${subject}”${recipient ? ` to ${recipient}` : ''} will be permanently deleted and will not be sent. This cannot be undone.`}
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
                onClick={onDelete}
                disabled={busy}
                className="pal-btn-primary pal-focus w-full sm:w-auto"
              >
                {busy ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                    Deleting…
                  </>
                ) : (
                  'Delete'
                )}
              </button>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}