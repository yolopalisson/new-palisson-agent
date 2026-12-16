import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';
import { NavLinks } from '@/components/nav-links';

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect('/login');

  return (
    <div className="min-h-screen text-[var(--pal-ink)]">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:bg-[var(--pal-ink)] focus:text-white focus:rounded-lg"
      >
        Skip to content
      </a>

      <header className="pal-glass-header sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2.5 min-h-10 rounded-lg pal-focus min-w-0"
          >
            <span aria-hidden="true" className="pal-mark w-7 h-7 text-xs shrink-0">
              P
            </span>
            <span className="flex flex-col leading-none min-w-0">
              <span className="font-semibold text-base tracking-tight text-[var(--pal-ink)]">
                Palisson
              </span>
              <span className="text-[10px] uppercase tracking-[0.14em] text-[var(--pal-muted)] mt-0.5 truncate">
                Tech &amp; Media Agent
              </span>
            </span>
          </Link>

          <NavLinks />

          <form action="/api/auth/logout" method="post" className="hidden lg:block">
            <button
              type="submit"
              className="inline-flex items-center min-h-9 text-sm font-medium text-[var(--pal-muted)] hover:text-[var(--pal-ink)] px-3 py-1.5 rounded-lg hover:bg-[var(--pal-neutral-soft)] pal-focus"
            >
              Sign out
            </button>
          </form>
        </div>
      </header>

      <main id="main" className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10">
        {children}
      </main>
    </div>
  );
}