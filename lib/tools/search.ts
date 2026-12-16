export type SearchResult = {
  title: string;
  url: string;
  snippet: string;
};

export async function tavilySearch(query: string, maxResults = 6): Promise<SearchResult[]> {
  const apiKey = process.env.TAVILY_API_KEY;
  if (!apiKey) {
    throw new Error('TAVILY_API_KEY is not set in .env.local.');
  }

  const res = await fetch('https://api.tavily.com/search', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      query,
      max_results: maxResults,
      include_answer: false,
      include_raw_content: false,
    }),
  });

  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error(`Tavily search failed (${res.status}): ${text.slice(0, 200)}`);
  }

  const data = await res.json();
  const raw: any[] = Array.isArray(data.results) ? data.results : [];

  const seen = new Set<string>();
  const out: SearchResult[] = [];
  for (const r of raw) {
    const url = typeof r.url === 'string' ? r.url.trim() : '';
    if (!url || seen.has(url)) continue;
    seen.add(url);
    out.push({
      title: typeof r.title === 'string' ? r.title.trim() : url,
      url,
      snippet: typeof r.content === 'string' ? r.content.trim().slice(0, 900) : '',
    });
  }
  return out;
}