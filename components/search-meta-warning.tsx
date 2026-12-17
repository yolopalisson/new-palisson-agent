export type SearchMetaLike = {
  totalQueries: number;
  succeeded: number;
  failed: number;
  failedQueries?: { query: string; error: string }[];
};

export function SearchMetaWarning({ meta }: { meta?: SearchMetaLike | null }) {
  if (!meta || meta.failed <= 0) return null;

  return (
    <div
      role="note"
      className="text-xs text-[var(--pal-warn-text)] bg-[var(--pal-warn-bg)] border border-[#f0d58c] rounded-lg px-3 py-2 space-y-1"
    >
      <p className="font-semibold">
        {meta.failed} of {meta.totalQueries} search queries failed — this document may be
        incomplete.
      </p>
      {meta.failedQueries && meta.failedQueries.length > 0 && (
        <ul className="list-disc pl-4 space-y-0.5">
          {meta.failedQueries.map((f, i) => (
            <li key={i} className="break-words">
              <span className="font-medium">{f.query}</span>: {f.error}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}