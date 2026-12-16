import Link from 'next/link';
import { redirect } from 'next/navigation';
import { getSession } from '@/lib/auth';

const NAV = [
  { href: '/', label: 'Home' },
  { href: '/analytics', label: 'Analytics' },
  { href: '/briefs', label: 'Briefs' },
  { href: '/approvals', label: 'Approvals' },
  { href: '/research', label: 'Research' },
  { href: '/audit', label: 'Audit' },
];

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await getSession();
  if (!session) redirect('/login');

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900">
      <a href="#main" className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:z-50 focus:px-3 focus:py-2 focus:bg-neutral-900 focus:text-white focus:rounded">
        Skip to content
      </a>
      <header className="border-b border-neutral-200 bg-white">
        <div className="max-w-6xl mx-auto px-4 h-14 flex items-center justify-between">
          <Link href="/" className="font-semibold text-lg focus:outline-none focus:ring-2 focus:ring-neutral-900 rounded">
            Palisson Agent
          </Link>
          <nav aria-label="Primary">
            <ul className="flex items-center gap-1">
              {NAV.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    className="px-3 py-1.5 rounded-md text-sm text-neutral-700 hover:bg-neutral-100 hover:text-neutral-900 focus:outline-none focus:ring-2 focus:ring-neutral-900"
                  >
                    {item.label}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <form action="/api/auth/logout" method="post">
            <button
              type="submit"
              className="text-sm text-neutral-600 hover:text-neutral-900 px-2 py-1 rounded focus:outline-none focus:ring-2 focus:ring-neutral-900"
            >
              Sign out
            </button>
          </form>
        </div>
      </header>
      <main id="main" className="max-w-6xl mx-auto px-4 py-8">
        {children}
      </main>
    </div>
  );
}