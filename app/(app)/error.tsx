'use client';

import { useEffect } from 'react';
import Link from 'next/link';

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="pal-card p-6 space-y-4" role="alert">
      <p className="pal-eyebrow">Something went wrong</p>
      <h1 className="text-2xl font-semibold text-[var(--pal-ink)]">
        This page could not load.
      </h1>
      <p className="text-sm pal-muted">
        A data request failed. Try again, or return to the dashboard.
      </p>

      <div className="flex gap-2 flex-wrap">
        <button type="button" onClick={reset} className="pal-btn-primary pal-focus">
          Try again
        </button>
        <Link href="/" className="pal-btn-secondary pal-focus">
          Go to dashboard
        </Link>
      </div>
    </div>
  );
}