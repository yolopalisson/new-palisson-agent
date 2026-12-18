import Link from 'next/link';
import { runSearch } from '@/lib/search';

export const dynamic = 'force-dynamic';

export default async function SearchPage({
  searchParams,
}: {
  searchParams: Promise<{ q?: string }>;
}) {
  const sp = await searchParams;
  const q = (sp.q ?? '').trim();
  const results = q ? await runSearch(q) : null;

  return (
    <div className="space-y-6">
      <header className="pal-enter">
        <p className="pal-eyebrow">Search</p>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-[var(--pal-ink)] mt-1">
          Search
        </h1>
        <p className="pal-muted mt-1 text-sm sm:text-base">
          Search across briefs, research, outreach, and content.
        </p>
      </header>

      <form
        action="/search"
        method="get"
        role="search"
        className="pal-card pal-enter p-4 sm:p-5 flex flex-col sm:flex-row gap-2 sm:items-center"
        style={{ animationDelay: '40ms' }}
      >
        <label htmlFor="search-q" className="sr-only">
          Search query
        </label>
        <input
          id="search-q"
          name="q"
          type="search"
          defaultValue={q}
          placeholder="Search briefs, research, outreach, content…"
          className="pal-input"
        />
        <button
          type="submit"
          className="pal-btn-primary pal-focus w-full sm:w-auto shrink-0"
        >
          Search
        </button>
      </form>

      {!q && (
        <div className="pal-card p-6">
          <p className="text-sm pal-muted">
            Enter a search term to look across briefs, competitor research, outreach
            drafts, condensed briefs, recommendations, and content packs.
          </p>
        </div>
      )}

      {q && results && results.total === 0 && (
        <div className="pal-card p-6">
          <p className="text-sm pal-muted">
            No results for “{q}”. Try a shorter or different keyword.
          </p>
        </div>
      )}

      {q && results && results.total > 0 && (
        <>
          <p role="status" className="text-sm pal-muted">
            {results.total} result{results.total === 1 ? '' : 's'} for “{q}” · showing up
            to 10 per group.
          </p>

          <div className="space-y-8">
            <Section title="Briefs" count={results.briefs.length}>
              {results.briefs.map((b) => (
                <ResultCard
                  key={b.id}
                  href={`/briefs/${b.id}`}
                  title={b.title}
                  snippet={b.snippet}
                  meta={`${b.status} · updated ${new Date(b.updatedAt).toLocaleDateString('en-ZA')}`}
                />
              ))}
            </Section>

            <Section title="Research" count={results.research.length}>
              {results.research.map((r) => (
                <ResultCard
                  key={r.id}
                  href="/research"
                  title={r.title}
                  snippet={r.snippet}
                  meta={[r.meta, `status ${r.status}`].filter(Boolean).join(' · ')}
                />
              ))}
            </Section>

            <Section title="Outreach" count={results.outreach.length}>
              {results.outreach.map((r) => (
                <ResultCard
                  key={r.id}
                  href="/approvals"
                  title={r.title}
                  snippet={r.snippet}
                  meta={[r.meta, `status ${r.status}`].filter(Boolean).join(' · ')}
                />
              ))}
            </Section>

            <Section
              title="Content, condensed & recommendations"
              count={results.content.length}
            >
              {results.content.map((r) => (
                <ResultCard
                  key={r.id}
                  href={r.briefId ? `/briefs/${r.briefId}` : '/briefs'}
                  title={r.title}
                  snippet={r.snippet}
                  meta={[r.meta, `status ${r.status}`].filter(Boolean).join(' · ')}
                />
              ))}
            </Section>
          </div>
        </>
      )}
    </div>
  );
}

function Section({
  title,
  count,
  children,
}: {
  title: string;
  count: number;
  children: React.ReactNode;
}) {
  if (count === 0) return null;
  return (
    <section className="space-y-3">
      <h2 className="text-lg font-semibold text-[var(--pal-ink)]">
        {title}{' '}
        <span className="text-sm font-normal pal-muted">({count})</span>
      </h2>
      <ul className="space-y-2">{children}</ul>
    </section>
  );
}

function ResultCard({
  href,
  title,
  snippet,
  meta,
}: {
  href: string;
  title: string;
  snippet: string;
  meta: string;
}) {
  return (
    <li>
      <Link
        href={href}
        className="pal-card pal-card-interactive block p-4 sm:p-5 pal-focus"
      >
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <h3 className="font-semibold text-[var(--pal-ink)] break-words">{title}</h3>
          {meta && <span className="text-xs pal-muted shrink-0">{meta}</span>}
        </div>
        {snippet && (
          <p className="text-sm pal-muted mt-1.5 break-words">{snippet}</p>
        )}
      </Link>
    </li>
  );
}