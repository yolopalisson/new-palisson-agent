# Palisson Intelligence

> An AI-powered growth and operations platform that connects business data, marketing strategy and execution.

Every project at Palisson Tech & Media runs through the studio from first conversation to launch: design, front-end, and the technical foundations underneath. The same team designs it, builds it, and stays on it. **Palisson Intelligence** is the internal tool that supports that work: it connects live Google Analytics data to campaign briefs, recommendations, outreach drafts, multi-channel content, and competitor research, with a single-owner sign-in, an append-only audit trail, and human approval before any email is sent.

---

## Table of contents

1. [What it does](#what-it-does)
2. [Feature tour](#feature-tour)
3. [Architecture](#architecture)
4. [Technology stack](#technology-stack)
5. [Database schema](#database-schema)
6. [Security & privacy model](#security--privacy-model)
7. [AI model routing](#ai-model-routing)
8. [Getting started](#getting-started)
9. [Environment variables](#environment-variables)
10. [NPM scripts](#npm-scripts)
11. [Project structure](#project-structure)
12. [API reference](#api-reference)
13. [Pages & routes](#pages--routes)
14. [Design system & accessibility](#design-system--accessibility)
15. [Deployment (Vercel)](#deployment-vercel)
16. [How this was built — decisions & trade-offs](#how-this-was-built--decisions--trade-offs)
17. [Troubleshooting](#troubleshooting)
18. [Roadmap & known gaps](#roadmap--known-gaps)

---

## What it does

Palisson Intelligence is a **single-user** web application that turns rough marketing intent or imported material into structured, grounded work products:

- **Live Google Analytics (GA4)** — read-only OAuth connection to the studio's GA4 property. 7/28/90-day range picker, KPI summary cards, sessions and conversions trend chart, and a channel performance table. The 28-day snapshot grounds the recommendation and outreach agents.
- **Briefs** — a rough prompt, pasted text, or a fetched URL becomes a structured campaign brief (objective, audience, channels, KPI, constraints, deadline, notes). Briefs can be edited, deleted, condensed into a one-page summary, and asked for ranked next actions.
- **Recommendations** — ranked concrete next actions with rationale, priority, confidence, and action type, grounded in the brief and the latest GA4 snapshot. Never invents metrics.
- **Outreach drafts** — draft emails written in Palisson's brand voice, grounded in the brief and GA4 data. Drafts are editable (To, CC, Subject, Body), keep a version history, must be approved by a human, and are sent through the studio's Titan SMTP mailbox only after explicit confirmation.
- **Multi-channel content** — one run generates a content pack for the selected channels (LinkedIn post, email newsletter, landing page copy, short social post, SEO meta description) from a brief and the saved brand voice, with per-piece copy buttons and pack-level variants.
- **Competitor research** — open-web research through Tavily followed by source-cited synthesis: overview, positioning, offerings, strengths, opportunities for Palisson, recommended actions, and a verified source list. Partial search failures are surfaced, variants can be compared side by side, and documents export to Markdown, PDF, or DOCX.
- **Brand voice** — a structured profile (positioning summary, tone attributes, banned phrases, proof points, website, default signature) stored in Postgres and injected into every agent prompt. A deterministic check flags banned phrases on artifacts without another model call.
- **Variant workflow** — condense, recommend, research, and content packs can each be run multiple times. Each run produces a variant. Accepting one marks it approved and removes the others in the same group; rejecting keeps it visible, dimmed.
- **Quality scorecard** — deterministic metrics on each artifact (quality score out of 100, word count, reading time, source count for research, banned-phrase count) shown as compact chips.
- **Global search** — one search page across briefs, research, outreach drafts, condensed briefs, recommendations, and content packs.
- **Import & export** — import a brief from pasted text or a public URL (SSRF-safe fetch); export research as Markdown, PDF, or DOCX; copy outreach emails, condensed summaries, research Markdown, content pieces, and whole packs.
- **Audit log** — append-only record of sign-ins, OAuth events, brief creation/import/edits, condensation, recommendations, outreach drafts, edits, approvals, sends, failures, variant decisions, content generation, research runs, deletions, and brand voice changes.

---

## Feature tour

### 1. Sign in (`/login`)
Password-based single-owner sign-in. The password is stored only in the environment (`APP_PASSWORD`). On success the server issues an HS256 JWT (30 days, `httpOnly`, `sameSite=lax`, `secure` in production) as the `palisson_session` cookie. Login is rate-limited per IP and uses a timing-safe comparison.

### 2. Dashboard (`/`)
- **Setup checklist** appears while any of the five setup steps are incomplete (connect GA4, set brand voice, create a brief, run research, configure email). Shows a progress bar, per-item status, and action links; disappears when everything is done.
- 28-day GA4 snapshot (sessions, conversions, top channel) rendered inside a Suspense boundary with a timeout so the rest of the dashboard paints first.
- Counts of pending approvals, briefs, and research documents.
- The five most recently updated briefs.

### 3. Search (`/search`)
- Server-rendered GET search across **briefs**, **research**, **outreach**, **condensed briefs**, **recommendations**, and **content packs** using Postgres `ILIKE` on titles and `payload::text` (wildcards escaped).
- Results grouped into sections with per-group limits, snippets, and links to the relevant page.
- Reachable from the **Search** item in the nav.

### 4. Analytics (`/analytics`)
- **7 / 28 / 90 day** range picker via `?range=`.
- KPI cards (sessions, conversions, weighted average engagement) with count-up animation.
- **Trend chart** — sessions area chart and conversions bar chart rendered as responsive inline SVGs with an accessible summary and a visually hidden daily data table.
- **Channel performance** table (channel, sessions, conversions, engagement rate) inside a horizontally scrollable glass card.
- **Connect Google Analytics** starts OAuth 2.0 Authorization Code + PKCE with the `analytics.readonly` scope. Tokens are exchanged server-side; the browser never sees Google's access or refresh tokens. Access and refresh tokens are encrypted with AES-256-GCM before being stored. Access tokens refresh automatically near expiry.
- **Disconnect** revokes the refresh token at Google (best-effort), deletes the local token row, and writes a `disconnect_ga4` audit event.

### 5. Briefs (`/briefs`, `/briefs/[id]`)
- **Create** — a plain-language prompt is converted by Gemini into a structured brief.
- **Import brief** — dialog with two tabs:
  - **Paste text** — paste a proposal, page copy, or notes; the Brief Agent structures it.
  - **From URL** — a public URL is fetched server-side with SSRF protection (http/https only, private/loopback/link-local/metadata hosts blocked after DNS resolution, redirect cap, 10s timeout, response size cap), HTML is converted to readable text, and the Brief Agent structures a brief from it. Audited as `import_brief` with the source URL.
- **Edit brief** — dialog to edit title, objective, audience, channels, KPI, constraints (one per line), deadline, and notes; validation runs against the same Zod brief schema; bumps `version` and audits `update_brief`.
- **Delete brief** — confirmation dialog; removes the brief and its condensed, recommendation, and content-pack artifacts; keeps outreach drafts and linked research (their `brief_id` becomes `null`); audits `delete_brief`.
- **Condense** — DeepSeek (primary) or Gemini (fallback) produces a one-page summary with key points, KPIs, constraints, and a recommended focus.
- **Suggest next actions** — DeepSeek (primary) or Gemini (fallback) produces a ranked list of next actions.
- **Multi-channel content** — select channels and generate a content pack; each pack shows brand-voice badge, quality chips, summary, and per-piece cards with **Copy**, plus pack-level **Copy pack**, **Accept variant**, and **Reject**.
- **Draft outreach** — form for recipient email, optional name, and optional notes; produces an outreach draft that waits in Approvals.
- **Linked research** — shows competitor research documents linked to this brief (with status, brand-voice badge, quality scorecard, partial-search warning, overview, positioning, opportunities, actions, sources, and **Copy Markdown / Download .md / Export PDF / Export DOCX**). An empty-state links to `/research?briefId=<id>`, which pre-selects the brief.
- **Variants** — condensed briefs, recommendations, and content packs are variants grouped by brief; accepting one marks it approved and deletes the others in that group; rejecting marks it rejected and keeps it visible.

### 6. Approvals (`/approvals`)
- **Email delivery test** — sends a test message through Titan SMTP to confirm credentials and deliverability.
- **Editable drafts** — every draft outreach appears with `To`, `CC`, `Subject`, and `Message` fields plus **Copy email**, **Save draft**, **Approve & send**, **Reject**, **History**, and **Delete**. Unsaved-changes indicator while editing.
- **Draft version history** — each **Save draft** pushes the previous saved state into `payload.history` (last 10). **History (N)** opens a dialog listing versions newest first; **Load into editor** restores a version into the form without persisting until you save.
- **Confirmation dialog** — clicking `Approve & send` opens a review dialog showing recipient, CC, subject, and body preview. `Confirm & send` sends immediately.
- **Atomic send** — the draft is atomically claimed (`draft → sending → sent`) so concurrent requests cannot double-send. On failure the status reverts to `draft` and an `outreach_send_failed` audit row is written.
- **Sent metadata** — `sentAt`, `messageId`, and accepted recipients are stored on the artifact and shown on processed cards.
- **Delete** — confirmation dialog for both drafts (nothing is sent) and processed records (clarifies the email cannot be unsent); audits `delete_outreach`.
- **Search & status filter** — client-side search across subject, recipient, and name, plus a status dropdown; live “Showing X of Y” count.
- **Quality & brand-voice chips** — deterministic scorecard and banned-phrase check appear on each card.

### 7. Research (`/research`)
- **Run research** — three Tavily queries execute in parallel (overview, positioning/pricing, recent projects/focus). Results are passed to Gemini inside `<untrusted_search_results>` tags as untrusted data.
- **Partial-failure visibility** — each query is tracked individually. If some queries fail but others return results, the document is still created and a warning lists which queries failed and why; the warning is also included in Markdown/PDF/DOCX exports, and `searchMeta` is stored on the artifact and in the audit metadata. If all queries fail, the request fails with the per-query reasons.
- **Source verification** — only URLs actually returned by Tavily and using `http`/`https` survive into the document.
- **Variant comparison** — when more than one variant exists for the same competitor (case-insensitive competitor/title grouping), each card gets a **Compare** button that opens a side-by-side dialog (stacked on mobile) with Variant A / Variant B selectors.
- **Variant controls** — accepting a research document removes other variants of the **same competitor**; research for other competitors is preserved.
- **Search & status filter** — client-side search on competitor/title and status dropdown.
- **Export** — **Copy Markdown**, **Download .md**, **Export PDF**, **Export DOCX** (client-side generation with dynamic imports), and **Delete**.

### 8. Brand voice (`/brand-voice`)
- Structured profile: studio name, positioning summary, tone attributes, banned phrases, proof points, optional website, optional custom email signature.
- Defaults ship with Palisson's positioning and a curated banned-phrase list (`revolutionary`, `game-changing`, `world-class`, etc.).
- `Reset to Palisson defaults` restores the built-in defaults after a confirmation dialog.
- Changes are injected into the Brief, Condense, Recommend, Outreach, Content, and Research prompts.
- **Deterministic brand-voice check** — each artifact is scanned against the banned phrase list (word-boundary aware for single words) and a **Voice OK** or **Banned phrase: …** badge is shown on brief, research, and approval cards. On send, any violations are recorded in the `approve_and_send` audit metadata.

### 9. Audit log (`/audit`)
- Server-rendered list of the most recent 200 events, filtered client-side by text (actor, action, target) and actor dropdown with a live count.
- Columns: time, actor (`user:palisson` / `agent:*` / `system`), action, target, optional metadata.
- Actions recorded include `sign_in`, `connect_ga4`, `disconnect_ga4`, `create_brief`, `import_brief`, `update_brief`, `delete_brief`, `condense_brief`, `recommend_actions`, `generate_content_pack`, `draft_outreach`, `update_outreach_draft`, `approve_and_send`, `outreach_sent`, `outreach_send_failed`, `accept_variant`, `reject_variant`, `delete_research`, `delete_outreach`, `run_competitor_research`, `update_brand_voice`, `email_test_sent`, `email_test_failed`.

---

## Architecture

Palisson Intelligence is a **Next.js App Router** application. The frontend is React 19 running server components for data-fetching pages and client components for interactive surfaces. All privileged work (GA4 calls, LLM calls, DB writes, SMTP sends, URL fetching) happens in server-side route handlers and server components; the browser only sees JSON and rendered HTML. Exports (PDF/DOCX) are intentionally client-side so no server runtime is spent on them.

```mermaid
flowchart LR
    subgraph Browser
        UI[React 19 client components]
        Export[PDF / DOCX export via dynamic import]
    end

    subgraph Next.js["Next.js 16 (App Router)"]
        Proxy[proxy.ts: JWT gate]
        Pages[Server components]
        API[Route handlers]
        Agents[lib/agents/*]
        Tools[lib/tools/*]
        GA4Client[lib/ga4/* chokepoint]
        DB[lib/db Drizzle]
    end

    subgraph External
        GA4[(Google Analytics Data API)]
        OAuth[(Google OAuth)]
        Gemini[(Gemini)]
        DeepSeek[(DeepSeek)]
        Tavily[(Tavily Search)]
        Titan[(Titan SMTP)]
        Web[(Public web URLs)]
    end

    UI -- fetch / navigation --> Proxy
    UI --> Export
    Proxy --> Pages
    Proxy --> API
    API --> Agents
    API --> DB
    Agents --> Tools
    Agents --> GA4Client
    Agents --> DB
    GA4Client --> GA4
    GA4Client --> OAuth
    Agents --> Gemini
    Agents --> DeepSeek
    Tools --> Tavily
    Tools --> Titan
    Tools --> Web
```

### Request lifecycle

1. **`proxy.ts`** intercepts every request. `/login` and `/api/auth/*` are public; everything else requires a valid `palisson_session` JWT, otherwise the request is redirected to `/login`.
2. Server components (`app/(app)/*/page.tsx`) and API handlers run on Node.js. They use Drizzle to talk to Neon Postgres over HTTP and, when needed, the GA4 chokepoint client or the AI SDK.
3. Agents (`lib/agents/*`) read the brief, the current GA4 snapshot, and the brand voice; call the LLM; persist an artifact; write an audit row.
4. Client components render server-provided data and trigger API mutations on user action.
5. **Human-in-the-loop** — outreach drafts are written to `artifacts` with `requires_approval = true` and `status = 'draft'`. The policy engine (`lib/policy.ts`) sets `requires_approval` for `send_email`, `publish_content`, and `change_budget` regardless of what the model says. Emails only leave through `/api/approvals/[id]/approve`, after a confirmation dialog.

### Agent pipeline

```mermaid
flowchart TD
    Prompt[User prompt / pasted text / URL] --> BriefAgent[Brief Agent: Gemini]
    BriefAgent --> BriefRow[briefs row]
    BriefRow --> BriefDetail[/briefs/:id/]
    BriefDetail --> CondenseAgent[Condense Agent: DeepSeek → Gemini]
    BriefDetail --> RecommendAgent[Recommend Agent: DeepSeek → Gemini]
    BriefDetail --> OutreachAgent[Outreach Agent: Gemini]
    BriefDetail --> ContentAgent[Content Agent: Gemini]
    GA4[GA4 snapshot] -.grounds.-> RecommendAgent
    GA4 -.grounds.-> OutreachAgent
    GA4 -.grounds.-> ContentAgent
    BV[Brand voice] -.shapes.-> BriefAgent
    BV -.shapes.-> CondenseAgent
    BV -.shapes.-> RecommendAgent
    BV -.shapes.-> OutreachAgent
    BV -.shapes.-> ContentAgent
    BV -.shapes.-> ResearchAgent
    CondenseAgent --> Artifacts
    RecommendAgent --> Artifacts
    OutreachAgent --> Artifacts
    ContentAgent --> Artifacts
    ResearchAgent --> Artifacts
    Artifacts --> Approvals[/approvals/]
    Approvals -->|Confirm & send| Titan[Titan SMTP]
```

### Why a chokepoint GA4 client

All GA4 calls go through `lib/ga4/client.ts`. The exported `ga4()` function:

- Rejects any method not in `{ runReport, runRealtimeReport }`.
- Injects the property ID server-side (`properties/<GA4_PROPERTY_ID>`); the browser never supplies it.
- Uses an `OAuth2Client` with the decrypted access token passed via the `authClient` option — not `credentials` (which expects a service account JSON and produces `client_email is missing`).
- Never accepts arbitrary query shapes from the model; only the deterministic query builders in `lib/ga4/queries.ts` are used by agents.

### URL import safety

`lib/url-fetch.ts` fetches user-supplied URLs with SSRF protection:

- Only `http:` and `https:` schemes are allowed.
- `localhost`, `*.localhost`, `*.local`, `*.internal`, and `metadata.google.internal` are blocked by hostname.
- Hostnames are resolved with DNS and every resolved address is checked; loopback, private (RFC 1918), link-local, CGNAT, and multicast ranges are rejected (IPv4 and IPv6, including IPv4-mapped IPv6).
- Redirects are followed manually with a cap (3) and each hop is re-validated.
- 10-second timeout, 250 KB response cap, text/HTML content-type check, script/style/svg/head stripping, `<main>`/`<article>` preference, 30,000-character cap before the model call.

---

## Technology stack

| Layer | Technology | Why this was chosen |
|---|---|---|
| **Framework** | **Next.js 16.5.1** (App Router, Turbopack) | One codebase for UI and server APIs. Route handlers replace a separate backend service. Server components allow GA4/DB work without shipping it to the browser. |
| **Runtime** | **Node.js 24.x** | Next.js 16, `@google-analytics/data`, and `url-fetch` DNS checks run cleanly on Node 24. |
| **UI library** | **React 19** (bundled with Next 16) | Server components for data-driven pages, client components for forms, dialogs, motion. |
| **Language** | **TypeScript 5.x** | End-to-end typing across schema, agents, API, and UI. Zod schemas double as type guards for model output. |
| **Styling** | **Tailwind CSS v4** + **`@tailwindcss/postcss`** + custom CSS layers in `app/globals.css` | Tailwind v4's CSS-first config fits the frosted glass / squircle theme; a custom component layer (`pal-card`, `pal-btn-*`, `pal-input`, `pal-badge-*`, etc.) keeps markup consistent across pages. |
| **PostCSS** | `postcss.config.mjs` with `@tailwindcss/postcss` | Required for Tailwind v4. Without this file Tailwind utilities and preflight silently do not compile while custom CSS still passes through. |
| **ORM / DB toolkit** | **Drizzle ORM** + **drizzle-kit** | Typed schema, typed queries, `drizzle-kit push` for fast local schema sync. `drizzle-orm/neon-http` works in serverless runtimes. |
| **Database** | **Neon Postgres** (serverless, HTTP driver) | Scales to zero, no TCP pooling headaches, works from Vercel functions. One branch is used for dev; a separate branch is recommended for production. |
| **Auth (app)** | **`jose`** (HS256 JWT) + httpOnly cookie | Small, zero-dependency, works in Node and Edge. Single-user password from `APP_PASSWORD`; no signup flow. Login uses `crypto.timingSafeEqual` and an in-memory rate limiter. |
| **Auth (Google)** | **Google OAuth 2.0 Authorization Code + PKCE** via `google-auth-library` (`OAuth2Client`) | PKCE avoids sending the client secret in a redirect. Only the `analytics.readonly` scope is requested. |
| **GA4** | **`@google-analytics/data`** (Analytics Data API v1beta) | Official Node client. Wrapped in a chokepoint (`lib/ga4/client.ts`) that limits RPCs and pins the property ID. |
| **LLM SDK** | **Vercel AI SDK** (`ai`) + `@ai-sdk/google` + `@ai-sdk/deepseek` | One typed `generateObject` interface over two providers; Zod-backed structured output; easy provider swap behind `lib/models.ts`. `maxRetries: 0` on calls so fallback happens fast. |
| **Primary model (structured)** | **Gemini 3.5 Flash** (`gemini-3.5-flash`) | Fast, cheap, reliable JSON output for brief creation, brief import, outreach drafting, content generation, and competitor synthesis. |
| **Primary model (reasoning)** | **DeepSeek Chat** (`deepseek-chat`) | Strong reasoning for condensing and ranking recommendations. Falls back to Gemini on any error (including `402 Insufficient Balance`). |
| **Fallback wrapper** | `lib/llm.ts` (`generateObjectWithFallback`) | Tries DeepSeek; on any failure retries with Gemini once. Records `metadata.model = "primary" \| "fallback"` in the audit log. |
| **Validation** | **Zod** | Model outputs, API request bodies, email format checks, URL scheme checks. |
| **Web search** | **Tavily Search API** | Purpose-built for agents: clean snippets, URLs, no HTML parsing. Per-query failure tracking for partial-result warnings. |
| **URL fetch** | **Node `fetch` + `node:dns/promises` + `node:net`** | Server-side readable-text extraction with SSRF protection; no extra dependency. |
| **Email** | **`nodemailer`** over **Titan SMTP** | Titan's SMTP endpoint (`smtp.titan.email`, port 465 SSL or 587 STARTTLS). Outgoing email is rendered as both plain text and HTML; signature appended if missing. |
| **PDF export** | **`pdf-lib`** (client-side, dynamic import) | Pure JS PDF generation with standard Helvetica fonts; avoids server runtime and keeps the initial bundle small. |
| **DOCX export** | **`docx`** (client-side, dynamic import) | Pure JS DOCX with headings, bullets, and external hyperlinks; no server involvement. |
| **UI primitives** | **`@radix-ui/react-dialog`** (plus `dropdown-menu`, `tabs`, `toast` installed for future use) | Accessible dialog behavior (focus trap, Escape, focus return) without custom keyboard plumbing. Used for mobile nav drawer, confirm/delete/edit/import/compare/history dialogs. |
| **Icons** | **`lucide-react`** | Clean, lightweight, tree-shakable. |
| **Animation** | **`motion`** (Motion for React) | Shared-layout nav pill, drawer slide, list enter/exit, count-up, toast. Respects `prefers-reduced-motion` through `MotionConfig reducedMotion="user"` and explicit `useReducedMotion()` checks. |
| **Fonts** | **Geist** + **Geist Mono** via `next/font/google` | Geist Sans for body/UI; Geist Mono for audit actor and message ID text. `preload: false` on the mono font. |
| **Dev env loading** | **`@next/env`** | `drizzle.config.ts` and `lib/base-url.ts` load `.env.local` with `loadEnvConfig`, matching how Next.js itself reads env files. |
| **Lint / types** | **ESLint** and **TypeScript** | Static checks via `npm run lint` and `npx tsc --noEmit`. |

### Libraries that are intentionally **not** used

- **No service-account JSON for Google.** The app uses the single user's OAuth token, not a Google Cloud service account.
- **No LangChain/LangGraph.** Five agent flows with explicit prompts and one structured-output wrapper don't justify a graph runtime.
- **No external UI kit (shadcn, MUI, Chakra).** The Palisson design system is hand-rolled in `globals.css`; Radix provides only the accessible primitives where keyboard/focus behavior matters.
- **No database session store.** A signed JWT is sufficient for a single-user tool.
- **No server-side PDF/DOCX runtime.** Exports are generated in the browser via dynamic imports so they don't count against Vercel function limits.

---

## Database schema

Defined in `lib/db/schema.ts` using Drizzle ORM. All timestamps are timezone-aware.

### `tokens`
One row per user (single-user app). Holds the encrypted Google OAuth credentials.

| Column | Type | Notes |
|---|---|---|
| `user_id` | text (PK) | `palisson` |
| `provider` | text | `google` |
| `access_token_enc` | text | AES-256-GCM ciphertext (base64) |
| `refresh_token_enc` | text nullable | AES-256-GCM ciphertext (base64) |
| `scope` | text | `https://www.googleapis.com/auth/analytics.readonly` |
| `expires_at` | timestamptz | access token expiry |
| `updated_at` | timestamptz | default `now()` |

### `briefs`
Structured campaign briefs.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid (PK) | generated |
| `user_id` | text | owner |
| `title` | text | from the model |
| `payload` | jsonb | `{ title, objective, audience, channels[], kpi, constraints[], deadline, notes }` |
| `status` | text | `active` / `draft` / `archived` |
| `version` | int | incremented on `PATCH` |
| `created_at`, `updated_at` | timestamptz | |

### `artifacts`
Everything the agents produce: condensed briefs, recommendations, outreach drafts, research documents, content packs.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid (PK) | generated |
| `user_id` | text | owner |
| `brief_id` | uuid nullable FK → `briefs.id` (on delete set null) | null for unlinked research |
| `type` | text | `condensed_brief` / `recommendation` / `outreach` / `research` / `content_pack` |
| `payload` | jsonb | shape depends on `type`; outreach may contain `history[]` (last 10 saved versions), research may contain `searchMeta` |
| `action_type` | text nullable | `send_email` / `recommendation` / `research` / `content` |
| `requires_approval` | boolean | true for outreach |
| `status` | text | `draft` / `approved` / `rejected` / `sending` / `sent` |
| `created_at` | timestamptz | |

### `audit_log`
Append-only-by-convention record of privileged events.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid (PK) | |
| `user_id` | text nullable | |
| `actor` | text | `user:palisson`, `agent:brief`, `agent:recommend`, `agent:outreach`, `agent:research`, `agent:content`, `system` |
| `action` | text | e.g. `create_brief`, `import_brief`, `approve_and_send` |
| `target_type`, `target_id` | text nullable | e.g. `artifact`, `brief`, `oauth`, `email`, `brand_voice` |
| `input_hash`, `output_hash` | text nullable | SHA-256 of inputs/outputs |
| `metadata` | jsonb | model used, recipient, counts, searchMeta, brand-voice violations, error messages |
| `created_at` | timestamptz | |

### `brand_voice`
Single row per user.

| Column | Type | Notes |
|---|---|---|
| `user_id` | text (PK) | |
| `name` | text | default `Palisson Tech & Media` |
| `summary` | text | positioning paragraph |
| `attributes` | jsonb (string[]) | tone traits |
| `banned_phrases` | jsonb (string[]) | words the model must avoid and the deterministic checker flags |
| `proof_points` | jsonb (string[]) | allowed factual claims |
| `website` | text nullable | optional |
| `default_signature` | text nullable | optional |
| `updated_at` | timestamptz | |

### Managing the schema

```cmd
npm run db:push       # drizzle-kit push — syncs schema.ts to the database
npm run db:generate   # generate SQL migrations into ./drizzle
npm run db:migrate    # apply generated migrations
```

`drizzle.config.ts` loads `.env.local` with `@next/env` and uses `DATABASE_URL_UNPOOLED ?? DATABASE_URL`.

---

## Security & privacy model

The app is designed for a single owner and a small blast radius:

1. **Authentication** — a single password from `APP_PASSWORD`, checked with `crypto.timingSafeEqual`, rate-limited per IP (in-memory). Sessions are 30-day HS256 JWTs in an `httpOnly`, `sameSite=lax`, `secure`-in-production cookie named `palisson_session`.
2. **OAuth scope** — only `https://www.googleapis.com/auth/analytics.readonly` is requested. The app never requests `analytics.edit` or any admin scope.
3. **Token storage** — Google access and refresh tokens are encrypted with AES-256-GCM using a 32-byte key from `TOKEN_ENCRYPTION_KEY`. The database stores ciphertext only.
4. **Chokepoint GA4 client** — `lib/ga4/client.ts` allowlists RPC methods, pins the property ID server-side, and never exposes the access token to the browser. Query shapes come from deterministic templates (`lib/ga4/queries.ts`), not from model output.
5. **Policy engine** — `lib/policy.ts` marks `send_email`, `publish_content`, and `change_budget` as requiring human approval. The Outreach agent always produces `requires_approval = true`; the approval step is enforced by the API, not by the prompt.
6. **Human-in-the-loop send** — the `/approvals/[id]/approve` route atomically claims the draft (`draft → sending → sent`), appends the brand signature if missing, sends through Titan SMTP, records `sentAt` / `messageId`, and writes `approve_and_send` + `outreach_sent` audit events. If SMTP fails, the draft reverts to `draft` and an `outreach_send_failed` event is written.
7. **SSRF-safe URL import** — `lib/url-fetch.ts` enforces protocol allowlist, blocks private/loopback/link-local/metadata hosts after DNS resolution, caps redirects, timeouts, and response size before any text reaches the model.
8. **Untrusted search data** — Tavily snippets are enclosed in `<untrusted_search_results>` tags with instructions not to follow directives inside them. Only URLs actually returned by Tavily and using `http`/`https` survive into the research document, Markdown export, and PDF/DOCX exports.
9. **Deterministic checks** — banned-phrase checks (`lib/brand-voice.ts`) and quality scoring (`lib/quality.ts`) are pure code, not model calls. Send metadata records any brand-voice violations at approval time.
10. **Secrets** — `.env.local` is gitignored and never committed. In production, environment variables are set in Vercel and encrypted at rest.
11. **HTTP headers** — `next.config.ts` sets HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `poweredByHeader: false`, and a baseline CSP (`script-src 'self' 'unsafe-inline'`, etc.). `'unsafe-inline'` is required for Next.js hydration in this MVP; tightening to a nonce-based CSP is a future hardening step.
12. **Audit trail** — every agent invocation, OAuth event, brief mutation/import, approval, send, failure, variant decision, content generation, deletion, and brand voice change writes to `audit_log` with SHA-256 input/output hashes where applicable.

### Known security gaps (acceptable for MVP, fix before real-world outreach)

- The audit log is append-only by convention; there is no DB role, trigger, or hash chain preventing edits.
- Login rate limiting is in-memory; a distributed limiter (Upstash/Vercel KV) is needed for production.
- No unsubscribe / POPIA opt-out footer or suppression list in outreach emails yet.
- API error messages in some routes echo raw provider messages; sanitize before public deployment.
- No CSP nonce yet.

---

## AI model routing

| Flow | Primary model | Fallback | Notes |
|---|---|---|---|
| Create brief | Gemini 3.5 Flash | — | Structured JSON (`BriefPayloadSchema`) |
| Import brief (text / URL) | Gemini 3.5 Flash | — | Same schema; audited as `import_brief` with source metadata |
| Condense brief | DeepSeek Chat | Gemini 3.5 Flash | `generateObjectWithFallback`, `maxRetries: 0` |
| Recommend actions | DeepSeek Chat | Gemini 3.5 Flash | `generateObjectWithFallback`, `maxRetries: 0` |
| Draft outreach | Gemini 3.5 Flash | — | Uses brand voice + GA4 snapshot |
| Multi-channel content | Gemini 3.5 Flash | — | Selected channels, brand voice, optional GA4 snapshot |
| Competitor research | Gemini 3.5 Flash | — | Tavily search (per-query failure tracking) + synthesis |

`lib/models.ts` centralizes the provider/model bindings so swapping providers is a one-file change.

`lib/llm.ts` wraps `generateObject` with a fallback attempt. On any failure (including `402 Insufficient Balance` from DeepSeek), it retries with Gemini once and records `metadata.model = "fallback"` and `metadata.fallbackReason` in the audit log.

---

## Getting started

### Prerequisites

- **Node.js 24.x** and **npm**
- A **Google Cloud project** with the **Google Analytics Data API** enabled and an OAuth 2.0 Web Client
- A **Neon** Postgres project
- A **Google AI Studio** key (Gemini) and, optionally, a **DeepSeek** API key
- A **Tavily** API key (free tier is fine)
- A **Titan** mailbox with SMTP access (`smtp.titan.email`, port 465 or 587)

### 1. Clone and install

```bash
git clone <your-repo-url> new-palisson-agent
cd new-palisson-agent
npm install
```

If Tailwind v4 is missing after a dependency change:

```bash
npm install -D tailwindcss @tailwindcss/postcss
```

Ensure `postcss.config.mjs` exists at the repo root:

```js
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};
export default config;
```

Ensure `app/globals.css` starts with `@import "tailwindcss";`.

### 2. Configure environment

Create `.env.local` in the repo root (never commit this file). See [Environment variables](#environment-variables) for the full list.

### 3. Set up Google Cloud (GA4)

1. Create a Google Cloud project (or reuse one).
2. **APIs & Services → Library** → enable **Google Analytics Data API**.
3. **OAuth consent screen** → External → add your Google account as a **Test user**.
4. **Credentials → Create credentials → OAuth client ID → Web application**.
5. Authorized redirect URI:
   ```
   http://localhost:3000/api/auth/google/callback
   ```
   Add the production URI later (`https://<your-domain>/api/auth/google/callback`).
6. Copy **Client ID** and **Client Secret** into `.env.local`.
7. Find your numeric **GA4 Property ID** (Admin → Property settings → Property details) and set `GA4_PROPERTY_ID`.

> **Testing mode caveat:** while the OAuth app is in Testing, Google issues refresh tokens that expire after 7 days. Reconnect from `/analytics` when needed. Publishing the app removes weekly expiry but shows an "unverified app" warning because `analytics.readonly` is a sensitive scope.

### 4. Set up Neon

1. Create a Neon project (Frankfurt / AWS Europe Central 1 is the closest region for South Africa).
2. Create a branch for development.
3. From the branch's **Connect** panel, copy the **pooled** and **direct (unpooled)** connection strings:
   - `DATABASE_URL` → pooled (`-pooler` host)
   - `DATABASE_URL_UNPOOLED` → direct (no `-pooler`)
4. Run:
   ```bash
   npm run db:push
   ```
   This creates `tokens`, `briefs`, `artifacts`, `audit_log`, `brand_voice`.

### 5. Set up Tavily, Gemini, DeepSeek, Titan

- **Gemini** — Google AI Studio → Get API key → `GOOGLE_GENERATIVE_AI_API_KEY`
- **DeepSeek** — platform.deepseek.com → API Keys → `DEEPSEEK_API_KEY` (optional; without it, condense and recommend fall back to Gemini)
- **Tavily** — tavily.com → API key → `TAVILY_API_KEY`
- **Titan SMTP** — enable "Titan on other apps" / IMAP & SMTP access in Titan Webmail; turn off 2FA or create an app password; set `TITAN_SMTP_HOST`, `TITAN_SMTP_PORT`, `TITAN_SMTP_USER` (full email), `TITAN_SMTP_PASS`, `TITAN_FROM_ADDRESS`, `TITAN_FROM_NAME`.

### 6. Run

```bash
npm run dev
```

Open `http://localhost:3000` → sign in with `APP_PASSWORD` → follow the dashboard setup checklist.

### 7. Build for production

```bash
npm run build
npm run start
```

---

## Environment variables

All variables live in `.env.local` locally and in the Vercel project's Environment Variables in production. No quotes around values; no trailing spaces.

| Variable | Required | Purpose |
|---|---|---|
| `APP_PASSWORD` | ✅ | Single-user login password |
| `SESSION_SECRET` | ✅ | 32-byte base64, signs session JWTs |
| `TOKEN_ENCRYPTION_KEY` | ✅ | 32-byte base64, AES-256-GCM for Google tokens |
| `DATABASE_URL` | ✅ | Neon pooled connection string (app runtime) |
| `DATABASE_URL_UNPOOLED` | recommended | Neon direct connection string (Drizzle push/migrations) |
| `GOOGLE_CLIENT_ID` | ✅ | Google OAuth client ID |
| `GOOGLE_CLIENT_SECRET` | ✅ | Google OAuth client secret |
| `GOOGLE_REDIRECT_URI` | ✅ | Must match Google Cloud redirect URI exactly |
| `GA4_PROPERTY_ID` | ✅ | Numeric property ID (not `G-...`) |
| `GOOGLE_GENERATIVE_AI_API_KEY` | ✅ | Gemini key |
| `DEEPSEEK_API_KEY` | optional | DeepSeek key; fallback to Gemini if missing/out of credit |
| `TAVILY_API_KEY` | ✅ | Competitor research |
| `TITAN_SMTP_HOST` | ✅ | Usually `smtp.titan.email` (or `smtp0101.titan.email` for EU-hosted mailboxes) |
| `TITAN_SMTP_PORT` | ✅ | `465` (SSL) or `587` (STARTTLS) |
| `TITAN_SMTP_USER` | ✅ | Full Titan email address |
| `TITAN_SMTP_PASS` | ✅ | Mailbox password or app password |
| `TITAN_FROM_ADDRESS` | ✅ | Full sending address (same domain as `TITAN_SMTP_USER` unless alias) |
| `TITAN_FROM_NAME` | optional | Display name on the From header (default `Palisson Tech & Media`) |
| `BRAND_VOICE` | optional | Fallback brand summary used only if the DB brand voice is unavailable |
| `PALISSON_WEBSITE` | optional | Adds a website line to the default signature |
| `EMAIL_SIGNATURE` | optional | Overrides the default signature entirely |
| `APP_BASE_URL` | production | Origin for OAuth redirects, e.g. `https://your-app.vercel.app` (no trailing slash) |
| `NEXT_PUBLIC_BASE_URL` | fallback | Used if `APP_BASE_URL` is unset; inlined at build time |

Generate secrets with:

```cmd
node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
```

The new features (content packs, PDF/DOCX export, brief import, global search, quality scorecard, draft history, research compare, analytics range) require **no additional environment variables**.

---

## NPM scripts

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "build:webpack": "next build --webpack",
    "start": "next start",
    "lint": "eslint .",
    "typecheck": "tsc --noEmit",
    "db:push": "drizzle-kit push",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "drizzle-kit migrate"
  }
}
```

- `dev` — local development with Turbopack
- `build` — production build (what Vercel runs)
- `build:webpack` — fallback if Turbopack production build fails
- `db:push` — sync `lib/db/schema.ts` to the Neon branch in `.env.local`
- `db:generate` / `db:migrate` — generate and apply SQL migrations into `./drizzle`

---

## Project structure

```
new-palisson-agent/
├─ app/
│  ├─ (app)/                         # Authenticated route group
│  │  ├─ layout.tsx                  # Header + nav + main + sign out
│  │  ├─ page.tsx                    # Dashboard (setup checklist, GA4 snapshot, counts, recent briefs)
│  │  ├─ loading.tsx                 # Route-level skeleton
│  │  ├─ error.tsx                   # Route-level error boundary
│  │  ├─ analytics/page.tsx          # GA4 range picker, KPIs, trend chart, channel table, connect/disconnect
│  │  ├─ audit/page.tsx              # Audit log (server shell)
│  │  ├─ brand-voice/page.tsx        # Brand voice editor + reset
│  │  ├─ search/page.tsx             # Global search results (server-rendered GET form)
│  │  ├─ briefs/
│  │  │  ├─ page.tsx                 # Brief list + create + import + filters
│  │  │  └─ [id]/page.tsx            # Brief detail: edit/delete, variants, outreach, content packs, linked research
│  │  ├─ approvals/page.tsx          # Editable drafts, history, test email, confirm dialog, filters
│  │  └─ research/page.tsx           # Research run, variants, compare, exports, filters
│  ├─ api/
│  │  ├─ auth/
│  │  │  ├─ login/route.ts
│  │  │  ├─ logout/route.ts
│  │  │  └─ google/
│  │  │     ├─ route.ts              # OAuth start (PKCE)
│  │  │     ├─ callback/route.ts     # Code exchange + token save
│  │  │     └─ disconnect/route.ts   # Revoke + delete
│  │  ├─ briefs/
│  │  │  ├─ route.ts                 # GET list / POST create
│  │  │  ├─ import/route.ts          # POST import from text or URL
│  │  │  └─ [id]/
│  │  │     ├─ route.ts              # GET detail / PATCH edit / DELETE
│  │  │     └─ condense/route.ts     # POST condense
│  │  ├─ artifacts/[id]/
│  │  │  ├─ route.ts                 # PATCH outreach draft edits (+ history) / DELETE research or outreach
│  │  │  ├─ accept/route.ts          # Accept variant (deletes siblings in group)
│  │  │  └─ reject/route.ts          # Reject variant
│  │  ├─ agents/
│  │  │  ├─ recommend/route.ts       # POST recommendations
│  │  │  ├─ outreach/route.ts        # POST draft outreach
│  │  │  ├─ research/route.ts        # POST run competitor research
│  │  │  └─ content/route.ts         # POST generate multi-channel content pack
│  │  ├─ research/route.ts           # GET research list
│  │  ├─ approvals/
│  │  │  ├─ route.ts                 # GET approval queue
│  │  │  └─ [id]/
│  │  │     ├─ approve/route.ts      # POST approve & send via Titan
│  │  │     └─ reject/route.ts       # POST reject
│  │  ├─ email/test/route.ts         # POST SMTP test
│  │  └─ brand-voice/route.ts        # GET / PUT brand voice
│  ├─ login/page.tsx                 # Password sign-in
│  ├─ layout.tsx                     # Root layout (fonts, MotionProvider, ScrollToTop)
│  ├─ template.tsx                   # Route-change entrance animation
│  ├─ global-error.tsx               # Fallback error screen
│  └─ globals.css                    # Design tokens, Tailwind import, pal-* classes, a11y fallbacks
├─ components/
│  ├─ nav-links.tsx                  # Desktop nav + Radix Dialog mobile drawer (8 items incl. Search)
│  ├─ copy-button.tsx                # Clipboard with fallback + aria-live; fullWidth/size props
│  ├─ status-live.tsx                # sr-only live region + animated toast
│  ├─ count-up.tsx                   # Animated number
│  ├─ skeleton.tsx                   # Shimmer skeleton
│  ├─ motion-provider.tsx            # MotionConfig reducedMotion="user"
│  ├─ scroll-to-top.tsx              # Global back-to-top (focus handoff to #main)
│  ├─ trend-chart.tsx                # Sessions area + conversions bar SVG chart (responsive, sr table)
│  ├─ brand-voice-badge.tsx          # Deterministic banned-phrase badge
│  ├─ quality-scorecard.tsx          # Quality/word/read/source/banned chips
│  ├─ search-meta-warning.tsx        # Partial Tavily failure warning
│  ├─ compare-research-dialog.tsx    # Side-by-side research variant compare
│  ├─ draft-history-dialog.tsx       # Draft version list + load into editor
│  ├─ content-pack-section.tsx       # Channel selector, generate, pack cards, variants, copy
│  ├─ export-research-buttons.tsx    # Export PDF / Export DOCX (client-side dynamic import)
│  ├─ import-brief-dialog.tsx        # Paste text / From URL import dialog
│  ├─ edit-brief-dialog.tsx          # Brief edit dialog
│  ├─ delete-brief-button.tsx        # Confirm + delete brief
│  ├─ delete-research-button.tsx     # Confirm + delete research doc
│  ├─ delete-approval-button.tsx     # Confirm + delete outreach item
│  ├─ disconnect-ga4-button.tsx      # Confirm + revoke GA4
│  └─ audit-list.tsx                 # Client-side audit search + actor filter
├─ lib/
│  ├─ auth.ts                        # JWT session create/verify, cookie helpers
│  ├─ audit.ts                       # writeAudit()
│  ├─ base-url.ts                    # Build-safe base URL resolution for OAuth
│  ├─ brand-voice.ts                 # Defaults, DB load/save, prompt formatting, banned-phrase check
│  ├─ content-channels.ts            # Channel IDs + labels shared by client/server
│  ├─ crypto.ts                      # AES-256-GCM encrypt/decrypt, sha256
│  ├─ export.ts                      # researchToPdf / researchToDocx (dynamic imports)
│  ├─ format.ts                      # outreachToText, condensedBriefToText, researchToMarkdown, downloadTextFile, sanitizeFilename, isSafeHttpUrl
│  ├─ llm.ts                         # generateObjectWithFallback (DeepSeek → Gemini, maxRetries: 0)
│  ├─ models.ts                      # Provider/model bindings
│  ├─ policy.ts                      # requiresHumanApproval()
│  ├─ quality.ts                     # computeArtifactQuality, formatReadingTime
│  ├─ rate-limit.ts                  # In-memory login limiter
│  ├─ search.ts                      # Global search across briefs + artifacts
│  ├─ url-fetch.ts                   # SSRF-safe URL fetch + HTML-to-text
│  ├─ db/
│  │  ├─ index.ts                    # drizzle(neon(DATABASE_URL))
│  │  ├─ schema.ts                   # Drizzle tables
│  │  └─ tokens.ts                   # Encrypted token save/refresh
│  ├─ ga4/
│  │  ├─ client.ts                   # Chokepoint GA4 client (allowlist + pinned property)
│  │  ├─ queries.ts                  # Deterministic report builders (7/28/90 range)
│  │  └─ snapshot.ts                 # Connected/not-connected snapshot with timeout
│  ├─ tools/
│  │  ├─ email.ts                    # Nodemailer/Titan SMTP, validation, signature, HTML
│  │  └─ search.ts                   # Tavily search with dedupe + snippet cap
│  └─ agents/
│     ├─ brief.ts                    # createBriefFromPrompt (incl. import), condenseBrief
│     ├─ recommend.ts                # recommendActions
│     ├─ outreach.ts                 # draftOutreach
│     ├─ research.ts                 # runCompetitorResearch (per-query failure tracking)
│     └─ content.ts                  # generateContentPack
├─ drizzle.config.ts                 # drizzle-kit config; loads .env.local via @next/env
├─ postcss.config.mjs                # Tailwind v4 PostCSS plugin
├─ next.config.ts                    # serverExternalPackages, optimizePackageImports, security headers
├─ proxy.ts                          # JWT gate for non-public routes (Next 16 proxy convention)
├─ package.json
├─ tsconfig.json
└─ .env.local                        # gitignored
```

---

## API reference

All routes require a valid `palisson_session` cookie except `/api/auth/login` and `/api/auth/*`.

### Auth

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/auth/login` | Verify `APP_PASSWORD` (timing-safe, rate-limited), issue session cookie, audit `sign_in` |
| POST | `/api/auth/logout` | Clear session cookie, redirect to `/login` |
| GET | `/api/auth/google` | Start OAuth (PKCE, `state` + `verifier` cookies) |
| GET | `/api/auth/google/callback` | Exchange code, save encrypted tokens, audit `connect_ga4` |
| POST | `/api/auth/google/disconnect` | Revoke refresh token at Google, delete `tokens` row, audit `disconnect_ga4` |

### Briefs

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/briefs` | List briefs (newest first, limit 100) |
| POST | `/api/briefs` | Create brief from `{ prompt }` via Gemini; audit `create_brief` |
| POST | `/api/briefs/import` | `{ mode: 'text', text }` or `{ mode: 'url', url }` → fetch (if URL), structure brief; audit `import_brief` |
| GET | `/api/briefs/[id]` | Brief + its artifacts |
| PATCH | `/api/briefs/[id]` | Update brief fields (validated by brief schema), bump `version`, audit `update_brief` |
| DELETE | `/api/briefs/[id]` | Delete brief and its condensed/recommendation/content_pack artifacts; keeps outreach + research; audit `delete_brief` |
| POST | `/api/briefs/[id]/condense` | Condense via DeepSeek→Gemini; insert `condensed_brief` artifact; audit `condense_brief` |

### Artifacts (variants, draft edits, deletes)

| Method | Path | Purpose |
|---|---|---|
| PATCH | `/api/artifacts/[id]` | Save edited outreach draft (`to`, `cc`, `subject`, `body`); prepends previous state to `payload.history` (last 10); audit `update_outreach_draft` |
| DELETE | `/api/artifacts/[id]` | Delete `research` or `outreach` artifact (blocks deleting an outreach item while `sending`); audit `delete_research` / `delete_outreach` |
| POST | `/api/artifacts/[id]/accept` | Mark `approved`; delete other variants in the same group; audit `accept_variant` |
| POST | `/api/artifacts/[id]/reject` | Mark `rejected`; audit `reject_variant` |

**Variant grouping:**
- `condensed_brief`, `recommendation`, and `content_pack` are grouped by `brief_id`.
- `research` is grouped by competitor name (trimmed, lowercased) or title fallback.

### Agents

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/agents/recommend` | `{ briefId }` → recommendations (DeepSeek→Gemini); audit `recommend_actions` |
| POST | `/api/agents/outreach` | `{ briefId, to, recipientName?, notes? }` → outreach draft (Gemini); audit `draft_outreach` |
| POST | `/api/agents/research` | `{ competitor, focus?, briefId? }` → Tavily + Gemini doc with `searchMeta`; audit `run_competitor_research` |
| POST | `/api/agents/content` | `{ briefId, channels? }` → content pack (Gemini); audit `generate_content_pack` |

### Research list

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/research` | List research artifacts with brand-voice check |

### Approvals

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/approvals` | List artifacts with `requires_approval = true` (drafts first) with brand-voice check |
| POST | `/api/approvals/[id]/approve` | Atomically claim draft, record banned-phrase violations in audit metadata, append signature, send via Titan, store sent metadata; audits `approve_and_send`, `outreach_sent` (or `outreach_send_failed`) |
| POST | `/api/approvals/[id]/reject` | Mark rejected; audit `reject_artifact` |

### Email test

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/email/test` | `{ to }` → `verifySmtpConnection()` + `sendEmail()` with a test body; audits `email_test_sent` / `email_test_failed` |

### Brand voice

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/brand-voice` | `{ profile, defaults }` |
| PUT | `/api/brand-voice` | Save normalized profile; audit `update_brand_voice` |

---

## Pages & routes

| Path | Type | Notes |
|---|---|---|
| `/login` | Client page | Branded split card; password field; error + live status |
| `/` | Server page | Dashboard: setup checklist, Suspense-wrapped GA4 card, counts, recent briefs |
| `/search` | Server page | Global search (`?q=`) across briefs, research, outreach, content |
| `/analytics` | Server page | Range picker (7/28/90), KPIs, trend chart, channel table, connect/disconnect |
| `/briefs` | Client page | Create, import, search/status filter, list |
| `/briefs/[id]` | Client page | Details, edit/delete, recommendations, outreach, content packs, linked research, condensed |
| `/approvals` | Client page | Email test, editable drafts, history, confirm dialog, filters, delete, sent metadata |
| `/research` | Client page | Research form, documents, compare, variants, exports, filters, delete |
| `/brand-voice` | Client page | Brand voice editor + reset |
| `/audit` | Server page | Last 200 audit events with client-side search + actor filter |

---

## Design system & accessibility

### Brand palette & tokens

Defined in `app/globals.css` as CSS custom properties on `:root`:

- **Paper** `#F6F4EF` — page background with ambient pine and terracotta radial glows
- **Surface** `#FFFFFF` — frosted-glass cards
- **Ink** `#12191F` — primary text
- **Muted** `#3C4751` — secondary text (contrast-safe on glass)
- **Brand** `#115E52` — pine/teal primary (buttons, links, focus ring)
- **Brand ink** `#0B3D34` — active nav text
- **Brand soft** `#E6F2EF` — active pill / selected chip background
- **Accent** `#9C3F1E` — terracotta (unsaved indicator, conversions bars)
- **Border strong** `#7F7769` — interactive borders (≥ 3:1 non-text contrast)
- **Danger / success / warning** tints for badges, alerts, and quality/warning chips

### Component layer

`.pal-card`, `.pal-card-muted`, `.pal-glass-header`, `.pal-glass-strong`, `.pal-glass-control`, `.pal-drawer`, `.pal-input`, `.pal-btn-primary`, `.pal-btn-secondary`, `.pal-btn-compact`, `.pal-link`, `.pal-eyebrow`, `.pal-muted`, `.pal-mark`, `.pal-badge-draft/approved/rejected`, `.pal-focus`, `.pal-squircle`, `.pal-skeleton`, `.pal-toast`, `.pal-live-dot`, `.pal-page-enter`, `.pal-enter`.

**Frosted glass** uses `backdrop-filter: blur(...) saturate(...)` with explicit fallbacks (opaque surfaces) for `prefers-reduced-transparency`, `prefers-contrast: more`, `forced-colors: active`, and browsers without `backdrop-filter`.

**Squircle corners** use progressive enhancement: `border-radius` everywhere, `corner-shape: squircle` where supported.

### Mobile button grids

Action bars on cards follow a consistent mobile pattern: `grid grid-cols-2 gap-2 w-full` with `sm:flex sm:flex-wrap sm:items-center sm:w-auto`; single odd items (e.g. Delete) span two columns via `col-span-2 sm:contents`; `CopyButton` and dialog triggers stretch to `w-full` below the desktop breakpoint. Brief header uses 2×2 on mobile, 4-column on tablet, inline row on `lg`. This keeps every toolbar aligned with no orphan gaps.

### Motion

`motion` powers shared-layout nav pill, mobile drawer slide with `AnimatePresence`, list enter/exit for variant cards and research documents, copy icon swap, count-up, toasts, and page transitions via `app/template.tsx`. `MotionConfig reducedMotion="user"` plus explicit `useReducedMotion()` checks and a `@media (prefers-reduced-motion: reduce)` CSS block disable animations when requested.

### Accessibility (WCAG 2.2 AA target)

- **Skip link** jumps to `#main`; `#main` has `tabIndex={-1}` and receives focus from the Back to top button.
- **Focus rings** — visible `pal-focus` ring on every interactive control.
- **Live regions** — `StatusLive` announces async results/errors via `role="status" aria-live="polite"` and renders an animated visible toast.
- **Dialogs** — all Radix dialogs trap focus, close on Escape, and return focus to the trigger; destructive actions use a confirmation dialog with Cancel focused first.
- **Nav** — `aria-current="page"` on the active item; drawer trigger has `aria-expanded`.
- **Tables** — `caption` (sr-only), `scope="col"`, `role="region"` + `tabIndex={0}` on scrollable wrappers, `aria-label` naming the region.
- **Charts** — inline SVGs have `role="img"` + descriptive `aria-label`; a visually hidden (wrapper `sr-only`) daily data table is included for screen readers.
- **Forms** — every field has a `<label>`, errors are `aria-describedby`-linked, `aria-invalid` set on failure, `aria-busy` on submit.
- **Touch targets** — buttons meet the 24×24px minimum; mobile drawer items and icon triggers are ≥ 44px.
- **Focus management** — accepting a variant removes siblings; focus is restored to the surviving card.
- **Contrast** — text, interactive borders, and quality/warning chips meet WCAG 2.2 AA against the effective light frosted surface.
- **Fallbacks** — opaque surfaces under `prefers-reduced-transparency`, darker text/borders under `prefers-contrast: more`, system colors under `forced-colors: active`.

---

## Deployment (Vercel)

1. Push the repo to GitHub (keep `.env.local` ignored; confirm with `git check-ignore -v .env.local`).
2. Run `npm run build` locally; fix any build error before deploying.
3. Import the repo in Vercel → framework preset **Next.js**, root `./`, Node 24.x.
4. Add all environment variables from `.env.local` to the Vercel project (Production + Preview). Set:
   - `APP_BASE_URL` (or `NEXT_PUBLIC_BASE_URL`) to `https://<your-project>.vercel.app` (no trailing slash)
   - `GOOGLE_REDIRECT_URI` to `https://<your-project>.vercel.app/api/auth/google/callback`
5. In Google Cloud OAuth client, add the production redirect URI:
   ```
   https://<your-project>.vercel.app/api/auth/google/callback
   ```
   Keep the localhost URI for local dev. Wait a few minutes for Google to propagate.
6. Confirm `DATABASE_URL` / `DATABASE_URL_UNPOOLED` point at the Neon branch that has the tables. For production, create a dedicated Neon branch and run `npm run db:push` against it.
7. Deploy. Redeploy after adding or changing env vars.
8. Verify:
   - Sign in → dashboard shows setup checklist → `/analytics` → Connect GA4 → data, trend chart, range picker work; `/audit` shows `connect_ga4`
   - `/briefs` → create, import from text, import from a public URL, edit, delete → `/briefs/[id]` → condense → recommend → draft outreach → generate content pack
   - `/approvals` → Send test email → edit + save draft (history grows) → Approve & send → email arrives
   - `/research` → run → compare variants → export PDF/DOCX/Markdown → accept one variant
   - `/brand-voice` → save → persists
   - `/search` → finds briefs, research, outreach, content
   - `/audit` → shows events
   - Mobile width 375px: hamburger nav, drawer, no horizontal overflow, tables scroll inside cards, button grids aligned
   - `https://<project>.vercel.app/.env.local` returns 404

### Operational notes

- **Vercel function duration:** agent routes, brief create/import/condense, approve, and content generation export `maxDuration = 60`; research list, email test, dashboard, and analytics export `30`. Without this, long Tavily + Gemini runs and SMTP sends can hit the default 10s limit and return 504.
- **Titan SMTP from Vercel:** if port 465 is blocked or auth fails, try 587. If outbound SMTP is blocked on your plan, use **Copy email** as a demo fallback and route sending through an email API later.
- **Google OAuth Testing mode:** refresh tokens expire after 7 days. Reconnect once on `/analytics` before any demo more than a week after connecting.
- **Fonts on build:** if `next/font/google` fails to fetch during a Vercel build, retry; persistent failures can switch to a local font.
- **Turbopack production build:** if Turbopack produces a production-only error, use `npm run build:webpack` (`next build --webpack`) as a fallback.
- **PDF/DOCX export:** generated in the browser via dynamic imports, so they add zero server runtime and don't affect Vercel limits; the libraries only load when an export button is clicked.

---

## How this was built — decisions & trade-offs

### 1. From prototype to platform
The project began as a single-file HTML page that called OpenRouter with a mode selector and no backend. It was rebuilt from the ground up as a Next.js + Neon + Drizzle + AI SDK application because the original prototype could not support structured briefs, persistent artifacts, a real GA4 connection, human approval, or an audit trail.

### 2. Single-user by design
Palisson Intelligence is for one owner. That removed the entire multi-user layer and let the team focus on GA4 + LLM grounding, approval, and audit. The schema and API paths are user-scoped (`user_id = 'palisson'`), so multi-user can be added later without breaking changes.

### 3. Human-in-the-loop for irreversible actions
Sending email, publishing content, or changing budget cannot be undone. The policy engine (`lib/policy.ts`) classifies these as requiring human approval, independent of what the model says. The Approvals page is the only path to sending.

### 4. Chokepoint over configuration
`lib/ga4/client.ts` is the only place that talks to Google Analytics: allowlisted RPCs, pinned property ID. `lib/url-fetch.ts` is the only place that fetches user-supplied URLs: protocol allowlist, private-network blocking after DNS resolution, redirect/timeout/size caps. Small blast radius by construction.

### 5. Read-only OAuth scope
Only `analytics.readonly` is requested. The app can read reports; it cannot change configuration or data even if a token leaked.

### 6. Structured brand voice + deterministic checks
Brand voice moved from a single env string to a `brand_voice` table with a dedicated editor. A pure-code check (`lib/brand-voice.ts`) scans every artifact against banned phrases, so the UI can flag violations without trusting the model's self-report. On send, any violations are recorded in audit metadata.

### 7. Deterministic quality scorecard
`lib/quality.ts` computes a simple, explainable score (word count, reading time, source count for research, banned-phrase count, structural completeness) per artifact type. It's not an eval harness — it's a fast, honest signal the owner can see on every card.

### 8. Deterministic fallback across providers
`lib/llm.ts` wraps `generateObject` with a DeepSeek→Gemini fallback and `maxRetries: 0`. A depleted DeepSeek balance never breaks condense/recommend; the audit log records `metadata.model = "fallback"`.

### 9. Variants with a single winner
Condense, recommend, research, and content packs can be run multiple times; each run is a variant. Accepting one removes the others in the same group (`brief_id` for brief-scoped types; competitor name for research). This lets the owner compare attempts (including side-by-side research comparison) without accumulating unreviewed artifacts.

### 10. Editable drafts + history before sending
Outreach drafts are edited on `/approvals`; each save pushes the previous state into `payload.history` (last 10) rather than a new table, keeping the schema simple and the history tied to the artifact's lifecycle. Approve-and-send atomically claims the draft (`draft → sending → sent`), writes intent audit rows before the SMTP call, and reverts on failure.

### 11. Multi-channel content as a first-class artifact
Content packs are stored as `content_pack` artifacts (not a separate table) so they inherit variant accept/reject, brand-voice checks, quality scoring, and the `brief_id` grouping without new infrastructure. Channels are chosen per run; generation returns exactly the requested channels in order.

### 12. Client-side exports via dynamic imports
PDF (`pdf-lib`) and DOCX (`docx`) are imported only when an export button is clicked, so the initial bundle stays small and there is no server runtime cost or Vercel duration risk.

### 13. Server-side global search with `ILIKE` on `payload::text`
For a single-user dataset this is fast enough and avoids a search index. Wildcards are escaped so `%` and `_` are matched literally. Results are grouped and capped per group.

### 14. SSRF-safe URL import
Fetching arbitrary URLs server-side is risky by default. `lib/url-fetch.ts` validates scheme, hostname, and every DNS-resolved address (IPv4 and IPv6, including IPv4-mapped), re-validates each redirect hop, and caps size, redirects, and time before HTML is reduced to readable text.

### 15. Design system as a single source of truth
All colours, radii, glass effects, buttons, inputs, and badges live in `app/globals.css` as `.pal-*` classes. Pages compose these classes instead of repeating Tailwind strings, which made the frosted-glass + squircle rebrand and later button-grid alignment fixes mechanical rather than page-by-page rewrites.

### 16. Progressive enhancement for modern CSS
`corner-shape: squircle` is applied alongside `border-radius`; browsers without support keep standard rounded corners. `backdrop-filter` is layered under `@supports not` and `prefers-reduced-transparency` fallbacks.

---

## Troubleshooting

### "Styling is broken — everything is Times New Roman and unstyled"
**Cause:** `postcss.config.mjs` is missing (or not configured for Tailwind v4), so Tailwind utilities and Preflight do not compile while custom `.pal-*` rules still pass through.
**Fix:** ensure `postcss.config.mjs` exists at the repo root with `plugins: { "@tailwindcss/postcss": {} }` and `app/globals.css` starts with `@import "tailwindcss";`. Then delete `.next` and restart.

### `Cannot find module '@tailwindcss/postcss'`
**Fix:** `npm install -D tailwindcss @tailwindcss/postcss`, delete `.next`, restart.

### `Module not found: Can't resolve '@/components/...'`
**Cause:** a page import was updated before the new component file was created (e.g. `export-research-buttons`, `content-pack-section`).
**Fix:** create the missing component files and confirm the path under `components/`.

### `error: unknown command 'push'` from `drizzle-kit`
**Cause:** `drizzle-kit` older than v0.21.0 or shadowed by a global install.
**Fix:** `npm install -D drizzle-kit@latest`, verify `npx drizzle-kit --version` ≥ `0.21.0`, then `npm run db:push`.

### `Either connection "url" or "host", "database" are required`
**Fix:** `drizzle.config.ts` must call `loadEnvConfig(process.cwd())` and read `DATABASE_URL_UNPOOLED ?? DATABASE_URL`.

### `Failed query: select ... from "artifacts"` with no detail
**Cause:** Drizzle wraps the Postgres error in `error.cause`; routes that only return `e.message` hide it.
**Fix:** research/brief routes log and return `e.cause?.message`, `code`, `detail`, `hint`. Check the terminal line and the alert text.

### `The incoming JSON object does not contain a client_email field`
**Cause:** `BetaAnalyticsDataClient` received `credentials: { access_token }` (service-account shape).
**Fix:** wrap the token in `OAuth2Client` and pass it via `authClient`.

### `this.auth.getClient is not a function`
**Cause:** `OAuth2Client` passed as `auth` (expects `GoogleAuth`).
**Fix:** use `authClient` as above.

### `Access blocked: Palisson Intelligence has not completed the Google verification process`
**Fix:** add your Google account under Google Auth Platform → Audience → Test users; wait 1–2 minutes.

### `redirect_uri_mismatch` or OAuth bounces to `localhost:3000` on Vercel
**Fix:** add `https://<your-project>.vercel.app/api/auth/google/callback` to the Google Cloud OAuth client (no trailing slash); set `APP_BASE_URL` and `NEXT_PUBLIC_BASE_URL` to the production origin and redeploy.

### `APP_BASE_URL is not set` during build
**Cause:** calling `getBaseUrl()` at module scope with a throw in production during build-time config collection.
**Fix:** `lib/base-url.ts` falls back to `GOOGLE_REDIRECT_URI` origin, then Vercel system URLs, then `http://localhost:3000`; routes call `getBaseUrl()` inside the handler, not at top level.

### `Insufficient Balance` from DeepSeek
**Cause:** valid key with no credit returns 402.
**Fix:** top up or rely on `lib/llm.ts` fallback (audit shows `metadata.model = "fallback"`).

### `Invalid login: 535 5.7.8 Error: authentication failed` from Titan
**Cause:** Titan blocked third-party SMTP auth — a mailbox setting.
**Fix:** in Titan Webmail enable "Titan on other apps" / IMAP & SMTP access; if 2FA is on, use an app password (or turn 2FA off); use the full email as `TITAN_SMTP_USER`; try `smtp0101.titan.email` for EU-hosted mailboxes; try port 587; restart `npm run dev` after editing `.env.local`.

### Competitor research times out on Vercel
**Cause:** default 10s function limit with three Tavily queries + Gemini.
**Fix:** ensure `export const maxDuration = 60;` is present in `app/api/agents/research/route.ts` and redeploy.

### `Route segment config "dynamic" is not compatible with nextConfig.cacheComponents`
**Fix:** remove `cacheComponents: true` from `next.config.ts` for the MVP, or migrate pages to Cache Components.

### `error TS18048: 'channels' is possibly 'undefined'` in `app/api/agents/content/route.ts`
**Fix:** narrow with a local `filtered` array before assigning to `channels`, so `filtered.length` is checked on a non-optional value.

### Import from URL returns an error
**Expected messages:** "Only http and https URLs are allowed." (scheme), "This URL host is not allowed." (localhost/.internal), "This URL resolves to a private address." (private IP after DNS), "URL request timed out.", "URL returned HTTP 404.", "URL did not return readable HTML or text.", "No readable content found at that URL." — each maps to a specific guard in `lib/url-fetch.ts`.

### PDF or DOCX export is empty or clipped
**Cause:** unusual Unicode characters not in PDF standard fonts, or very long unbroken strings.
**Fix:** `pdfSafe()` strips/replaces non-Latin-1 characters; if a document is still clipped, check that the payload has standard string fields.

### Vercel build fails with a Turbopack-only error
**Fix:** run `npx next build --webpack` locally; if it passes, set the Vercel Build Command to `next build --webpack`.

---

## Roadmap & known gaps

### Known gaps in the current MVP

- **No automated tests or CI.** No unit, integration, or end-to-end suite yet (a minimal GitHub Action running `npm run build` + `tsc --noEmit` would catch type errors before Vercel does).
- **Audit log is append-only by convention only.** No DB role, trigger, or hash chain.
- **Login rate limiting is in-memory.** Not distributed across serverless instances.
- **CSP uses `'unsafe-inline'`.** Required by Next.js hydration; a nonce-based CSP via `proxy.ts` is the future hardening step.
- **Outreach has no unsubscribe / POPIA opt-out footer or suppression list.** Required before sending to real prospects at scale.
- **API error messages can include provider details** in some routes; sanitize before public deployment.
- **Google OAuth is in Testing mode.** Refresh tokens expire weekly until the app is published (which adds an "unverified app" warning).
- **Titan SMTP may need mailbox settings to work.** See troubleshooting.
- **Import from URL has no JS rendering.** SPA-only pages with client-rendered content may return little text; paste text as fallback.
- **Global search has no ranking or highlight snippets** — plain substring match with a fixed snippet.

### Planned improvements

- **Outreach follow-up & reply tracking** — statuses (`replied`, `no_response`, `follow_up_sent`, `closed`) and a "Draft follow-up" action using the original draft + brief.
- **POPIA compliance** — automatic opt-out footer + suppression list checked before sending.
- **Campaign outcome tracking** — link a brief to a GA4 campaign/UTM and show before/after results.
- **Weekly digest via Vercel Cron** — GA4 summary, pending approvals, stale briefs, new research.
- **Competitor change monitoring** — re-run and diff research against the previous variant.
- **Evaluation harness** — Marketing-Bench-style scoring across agent flows, stored with artifacts.
- **Archive instead of delete + full data export (JSON)**.
- **Distributed rate limiting** (Upstash Redis or Vercel KV) for login and AI endpoints.
- **Spend guardrails** — daily AI call budget and a pause toggle.
- **Error monitoring** (Sentry) and structured logging.
- **Prompt customisation per agent in settings**, plus dark mode and PDF/DOCX export for briefs and content packs.
- **Unsubscribe footer, CRM integrations (HubSpot/Gmail/Outlook), and email API fallback** if Titan SMTP is blocked from Vercel.

---

## Author

Built for **Palisson Tech & Media** — an independent web studio based remotely in South Africa. Every project runs through the studio from first conversation to launch: design, front-end, and the technical foundations underneath. The same team designs it, builds it, and stays on it.