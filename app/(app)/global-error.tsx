'use client';

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-[#f6f4ef] text-[#12191f] font-sans antialiased">
        <main className="min-h-screen flex items-center justify-center p-6">
          <div className="max-w-md w-full bg-white border border-[#d8d2c7] rounded-2xl p-6 space-y-4">
            <h1 className="text-xl font-semibold">
              Palisson Agent hit an unexpected error
            </h1>
            <p className="text-sm text-neutral-600">
              Reload the page or try again. If it persists, check the deployment logs.
            </p>
            <button
              type="button"
              onClick={reset}
              className="px-4 py-2 rounded-lg bg-[#115e52] text-white text-sm font-semibold"
            >
              Try again
            </button>
          </div>
        </main>
      </body>
    </html>
  );
}