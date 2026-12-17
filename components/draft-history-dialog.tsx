'use client';

import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { History, RotateCcw, X } from 'lucide-react';

export type DraftVersion = {
  savedAt: string;
  to?: string | null;
  cc?: string[] | string | null;
  subject?: string;
  body?: string;
};

function ccToDisplay(cc: DraftVersion['cc']): string {
  if (Array.isArray(cc)) return cc.filter(Boolean).join(', ');
  if (typeof cc === 'string') return cc;
  return '';
}

export function DraftHistoryDialog({
  history,
  onRestore,
  compact = false,
}: {
  history: DraftVersion[];
  onRestore?: (v: DraftVersion) => void;
  compact?: boolean;
}) {
  const [open, setOpen] = useState(false);

  if (!history || history.length === 0) return null;

  const triggerClass = compact
    ? 'pal-btn-compact pal-btn-secondary pal-focus w-full sm:w-auto'
    : 'pal-btn-secondary pal-focus w-full sm:w-auto';

  return (
    <Dialog.Root open={open} onOpenChange={setOpen}>
      <Dialog.Trigger asChild>
        <button type="button" className={triggerClass}>
          <History
            className={compact ? 'w-3.5 h-3.5' : 'w-4 h-4'}
            aria-hidden="true"
          />
          History ({history.length})
        </button>
      </Dialog.Trigger>

      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-black/45 backdrop-blur-sm" />
        <Dialog.Content
          aria-describedby="draft-history-description"
          className="pal-glass-strong pal-card fixed left-1/2 top-1/2 z-50 w-[calc(100vw-2rem)] max-w-lg max-h-[90vh] overflow-y-auto -translate-x-1/2 -translate-y-1/2 p-4 sm:p-6 space-y-4 border border-[var(--pal-border)]"
        >
          <div className="flex items-start justify-between gap-3">
            <div>
              <Dialog.Title className="text-lg font-semibold text-[var(--pal-ink)]">
                Draft version history
              </Dialog.Title>
              <Dialog.Description
                id="draft-history-description"
                className="text-sm pal-muted mt-1"
              >
                Previously saved versions of this outreach draft, newest first.
              </Dialog.Description>
            </div>
            <Dialog.Close asChild>
              <button
                type="button"
                aria-label="Close history"
                className="inline-flex items-center justify-center min-h-9 min-w-9 rounded-lg hover:bg-[var(--pal-neutral-soft)] pal-focus"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </Dialog.Close>
          </div>

          <ol className="space-y-3">
            {history.map((v, idx) => {
              const ccDisplay = ccToDisplay(v.cc);
              return (
                <li key={idx} className="pal-card-muted p-3.5 space-y-2 min-w-0">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="text-xs font-semibold text-[var(--pal-ink)]">
                      Version {history.length - idx}
                    </span>
                    <span className="text-xs pal-muted">
                      {new Date(v.savedAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-xs pal-muted break-words">
                    To: {v.to || '—'}
                  </p>
                  {ccDisplay && (
                    <p className="text-xs pal-muted break-words">Cc: {ccDisplay}</p>
                  )}
                  <p className="text-sm font-medium text-[var(--pal-ink)] break-words">
                    {v.subject || '(no subject)'}
                  </p>
                  <pre className="text-xs whitespace-pre-wrap break-words font-sans text-[var(--pal-ink)] bg-[var(--pal-paper)] border border-[var(--pal-border)] rounded-lg p-2.5 max-h-40 overflow-y-auto">
                    {v.body || ''}
                  </pre>
                  {onRestore && (
                    <button
                      type="button"
                      onClick={() => {
                        onRestore(v);
                        setOpen(false);
                      }}
                      className="pal-btn-compact pal-btn-secondary pal-focus w-full sm:w-auto"
                    >
                      <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                      Load into editor
                    </button>
                  )}
                </li>
              );
            })}
          </ol>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}