type TrendPoint = {
  date: string;
  sessions: number;
  conversions: number;
};

function formatGaDate(raw: string): string {
  if (!/^\d{8}$/.test(raw)) return raw;
  const y = raw.slice(0, 4);
  const m = raw.slice(4, 6);
  const d = raw.slice(6, 8);
  const dt = new Date(Number(y), Number(m) - 1, Number(d));
  return dt.toLocaleDateString('en-ZA', { day: 'numeric', month: 'short' });
}

function buildPoints(values: number[], width: number, height: number) {
  const max = Math.max(1, ...values);
  const n = values.length;
  const pts = values.map((v, i) => {
    const x = n === 1 ? width / 2 : (i / (n - 1)) * width;
    const y = height - (v / max) * height;
    return { x, y, value: v };
  });
  return { pts, max };
}

export function TrendChart({
  trend,
  rangeDays,
}: {
  trend: TrendPoint[];
  rangeDays?: number;
}) {
  if (!trend || trend.length === 0) return null;

  const n = trend.length;
  const dayCount = rangeDays ?? n;

  const totalSessions = trend.reduce((s, r) => s + r.sessions, 0);
  const totalConversions = trend.reduce((s, r) => s + r.conversions, 0);

  const svgW = 640;
  const svgH = 108;
  const padL = 16;
  const padR = 12;
  const padT = 10;
  const padB = 22;
  const plotW = svgW - padL - padR;
  const plotH = svgH - padT - padB;

  const sessionsSeries = buildPoints(
    trend.map((r) => r.sessions),
    plotW,
    plotH
  );
  const conversionsSeries = buildPoints(
    trend.map((r) => r.conversions),
    plotW,
    plotH
  );

  const labelIndices = Array.from(
    new Set([0, Math.floor((n - 1) / 2), n - 1])
  ).filter((i) => i >= 0 && i < n);

  const barW = Math.max(2, Math.min(14, plotW / n - 1.5));

  const sessionsPolyline = sessionsSeries.pts
    .map((p) => `${padL + p.x},${padT + p.y}`)
    .join(' ');
  const sessionsArea =
    `M ${padL + sessionsSeries.pts[0].x},${padT + plotH} ` +
    sessionsSeries.pts.map((p) => `L ${padL + p.x},${padT + p.y}`).join(' ') +
    ` L ${padL + sessionsSeries.pts[n - 1].x},${padT + plotH} Z`;

  return (
    <figure className="pal-card p-4 sm:p-6 space-y-4 m-0 min-w-0 max-w-full overflow-hidden">
      <figcaption className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <div className="min-w-0">
          <h3 className="text-sm font-semibold text-[var(--pal-ink)]">
            {dayCount}-day sessions &amp; conversions
          </h3>
          <p className="text-xs pal-muted mt-0.5">
            {totalSessions.toLocaleString('en-ZA')} sessions ·{' '}
            {totalConversions.toLocaleString('en-ZA')} conversions
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs pal-muted shrink-0">
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-full bg-[var(--pal-brand)]"
            />
            Sessions
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span
              aria-hidden="true"
              className="w-2.5 h-2.5 rounded-sm bg-[var(--pal-accent)]"
            />
            Conversions
          </span>
        </div>
      </figcaption>

      <div className="space-y-4 min-w-0">
        {/* Sessions panel */}
        <div className="min-w-0">
          <div className="flex items-center justify-between text-xs pal-muted mb-1">
            <span className="font-medium text-[var(--pal-ink)]">Sessions</span>
            <span className="tabular-nums">
              Max {sessionsSeries.max.toLocaleString('en-ZA')}
            </span>
          </div>
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="block w-full max-w-full h-auto"
            role="img"
            aria-label={`Sessions over the last ${dayCount} days, totalling ${totalSessions.toLocaleString('en-ZA')}`}
          >
            <line
              x1={padL}
              y1={padT}
              x2={padL + plotW}
              y2={padT}
              stroke="var(--pal-border)"
              strokeDasharray="3 3"
            />
            <line
              x1={padL}
              y1={padT + plotH}
              x2={padL + plotW}
              y2={padT + plotH}
              stroke="var(--pal-border)"
            />
            <path d={sessionsArea} fill="rgba(17, 94, 82, 0.12)" />
            <polyline
              points={sessionsPolyline}
              fill="none"
              stroke="var(--pal-brand)"
              strokeWidth="2"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          </svg>
        </div>

        {/* Conversions panel */}
        <div className="min-w-0">
          <div className="flex items-center justify-between text-xs pal-muted mb-1">
            <span className="font-medium text-[var(--pal-ink)]">Conversions</span>
            <span className="tabular-nums">
              Max {conversionsSeries.max.toLocaleString('en-ZA')}
            </span>
          </div>
          <svg
            viewBox={`0 0 ${svgW} ${svgH}`}
            className="block w-full max-w-full h-auto"
            role="img"
            aria-label={`Conversions over the last ${dayCount} days, totalling ${totalConversions.toLocaleString('en-ZA')}`}
          >
            <line
              x1={padL}
              y1={padT}
              x2={padL + plotW}
              y2={padT}
              stroke="var(--pal-border)"
              strokeDasharray="3 3"
            />
            <line
              x1={padL}
              y1={padT + plotH}
              x2={padL + plotW}
              y2={padT + plotH}
              stroke="var(--pal-border)"
            />
            {conversionsSeries.pts.map((p, i) => {
              const h = plotH - p.y;
              return (
                <rect
                  key={i}
                  x={padL + p.x - barW / 2}
                  y={padT + p.y}
                  width={barW}
                  height={Math.max(0, h)}
                  rx={1.5}
                  fill="var(--pal-accent)"
                />
              );
            })}
            {labelIndices.map((idx) => {
              const p = conversionsSeries.pts[idx];
              return (
                <text
                  key={idx}
                  x={padL + p.x}
                  y={svgH - 4}
                  textAnchor={
                    idx === 0 ? 'start' : idx === n - 1 ? 'end' : 'middle'
                  }
                  fontSize="10"
                  fill="var(--pal-muted)"
                >
                  {formatGaDate(trend[idx].date)}
                </text>
              );
            })}
          </svg>
        </div>
      </div>

      <div className="sr-only">
        <table>
          <caption>
            Daily sessions and conversions for the last {dayCount} days
          </caption>
          <thead>
            <tr>
              <th scope="col">Date</th>
              <th scope="col">Sessions</th>
              <th scope="col">Conversions</th>
            </tr>
          </thead>
          <tbody>
            {trend.map((r, i) => (
              <tr key={i}>
                <td>{formatGaDate(r.date)}</td>
                <td>{r.sessions}</td>
                <td>{r.conversions}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  );
}