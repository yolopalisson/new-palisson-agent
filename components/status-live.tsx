'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';

export function StatusLive({ message }: { message: string }) {
  const [visible, setVisible] = useState(false);
  const reduce = useReducedMotion();

  useEffect(() => {
    if (!message) {
      setVisible(false);
      return;
    }
    setVisible(true);
    const t = setTimeout(() => setVisible(false), 3200);
    return () => clearTimeout(t);
  }, [message]);

  const isError = /fail|error|invalid|incorrect/i.test(message);

  return (
    <>
      <div role="status" aria-live="polite" className="sr-only">
        {message}
      </div>

      <AnimatePresence>
        {visible && message && (
          <motion.div
            key={message}
            aria-hidden="true"
            initial={reduce ? { opacity: 0 } : { opacity: 0, y: 12, scale: 0.98 }}
            animate={reduce ? { opacity: 1 } : { opacity: 1, y: 0, scale: 1 }}
            exit={reduce ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: reduce ? 0.15 : 0.22, ease: [0.2, 0.8, 0.2, 1] }}
            className="pal-toast fixed bottom-4 right-4 z-50 inline-flex items-center gap-2 max-w-[calc(100vw-2rem)] px-4 py-3 text-sm font-medium text-[var(--pal-ink)]"
          >
            {isError ? (
              <AlertCircle aria-hidden="true" className="w-4 h-4 text-[var(--pal-danger-text)] shrink-0" />
            ) : (
              <CheckCircle2 aria-hidden="true" className="w-4 h-4 text-[var(--pal-brand)] shrink-0" />
            )}
            <span className="truncate">{message}</span>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}