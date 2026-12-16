'use client';

import { useRef, useState } from 'react';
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
    // fall through to legacy fallback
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

  const base =
    'inline-flex items-center gap-1.5 px-3 py-1.5 border border-neutral-300 bg-white rounded-lg text-xs font-medium text-neutral-800 hover:bg-neutral-50 disabled:opacity-50 focus:outline-none focus:ring-2 focus:ring-neutral-900 focus:ring-offset-1';

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={onCopy}
        aria-label={label}
        className={`${base} ${className}`}
      >
        {state === 'copied' ? (
          <Check aria-hidden="true" className="w-3.5 h-3.5" />
        ) : (
          <Copy aria-hidden="true" className="w-3.5 h-3.5" />
        )}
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
        <span className="text-xs text-red-700">Copy failed</span>
      )}
    </span>
  );
}