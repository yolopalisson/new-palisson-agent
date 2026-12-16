'use client';

import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { Check, Copy } from 'lucide-react';

type Props = {
  text: string;
  label?: string;
  copiedLabel?: string;
  className?: string;
};

async function copyToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && window.isSecureContext) {
      await navigator.clipboard.writeText(text);
      return true;
    }
  } catch {
    // fall through
  }
  try {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.left = '-9999px';
    document.body.appendChild(ta);
    ta.select();
    const ok = document.execCommand('copy');
    ta.remove();
    return ok;
  } catch {
    return false;
  }
}

export function CopyButton({
  text,
  label = 'Copy',
  copiedLabel = 'Copied',
  className = '',
}: Props) {
  const [state, setState] = useState<'idle' | 'copied' | 'error'>('idle');
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  async function onCopy() {
    if (timer.current) clearTimeout(timer.current);
    const ok = await copyToClipboard(text);
    setState(ok ? 'copied' : 'error');
    timer.current = setTimeout(() => setState('idle'), 2000);
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={onCopy}
        aria-label={label}
        className={`pal-btn-compact pal-btn-secondary pal-focus ${className}`}
      >
        <AnimatePresence initial={false} mode="wait">
          <motion.span
            key={state === 'copied' ? 'check' : 'copy'}
            initial={{ scale: 0.7, opacity: 0, rotate: -8 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            exit={{ scale: 0.7, opacity: 0 }}
            transition={{ duration: 0.14 }}
            className="inline-flex"
            aria-hidden="true"
          >
            {state === 'copied' ? (
              <Check className="w-3.5 h-3.5 text-[var(--pal-brand)]" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </motion.span>
        </AnimatePresence>
        <span>{state === 'copied' ? copiedLabel : label}</span>
      </button>

      <span role="status" aria-live="polite" className="sr-only">
        {state === 'copied'
          ? 'Copied to clipboard'
          : state === 'error'
            ? 'Copy failed. Select the text and copy manually.'
            : ''}
      </span>

      {state === 'error' && (
        <span className="text-xs text-[var(--pal-danger-text)]">Copy failed</span>
      )}
    </span>
  );
}