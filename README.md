# Palisson Intelligence

> An AI-powered growth and operations platform that connects business data, marketing strategy and execution.

Every project at Palisson runs through the studio from first conversation to launch: design, front-end, and the technical foundations underneath. The same team designs it, builds it, and stays on it. **Palisson Intelligence** is the internal tool that supports that work: it connects live Google Analytics data to comprehensive campaign briefs, recommendations, outreach drafts, multi-channel content, and competitor research, with a single-owner sign-in, an append-only audit trail, and human approval before any email is sent.

---

## Table of contents

1. [What it does](#what-it-does)
2. [Feature tour](#feature-tour)
3. [Architecture](#architecture)
4. [Technology stack](#technology-stack)
5. [Database schema](#database-schema)
6. [Security & privacy model](#security--privacy-model)
7. [AI model routing & fallback chain](#ai-model-routing--fallback-chain)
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

- **Live Google Analytics (GA4)** — read-only OAuth connection to the studio's GA4 property. 7/28/90-day range picker, KPI summary cards, sessions and conversions trend chart, and a channel performance table. The 28-day snapshot grounds the recommendation, outreach, and content agents.
- **Comprehensive briefs** — a rough prompt, pasted text, or a fetched URL becomes a structured campaign brief with `summary`, `objective`, `audience`, `audiencePainPoints`, `offer`, `coreMessage`, `keyMessages`, `differentiators`, `callToAction`, `channels`, `kpi`, `successMetrics`, `constraints`, `risks`, `deadline`, `firstSteps`, `assumptions`, `openQuestions`, and `notes`. Briefs can be edited, deleted, scored for completeness, condensed, and asked for ranked next actions.
- **Recommendations** — ranked concrete next actions with rationale, priority, confidence, and action type, grounded in the brief, accepted competitor research, and the latest GA4 snapshot. Never invents metrics.
- **Outreach drafts** — draft emails written in Palisson's brand voice, grounded in the brief, accepted research, and GA4 data. Drafts are editable (To, CC, Subject, Body), keep a version history, must be approved by a human, and are sent through the studio's Titan SMTP mailbox only after explicit confirmation.
- **Multi-channel content** — one run generates a content pack for the selected channels (LinkedIn post, email newsletter, landing page copy, short social post, SEO meta description) from the brief, accepted research, and the saved brand voice, with per-piece copy buttons and pack-level variants.
- **Competitor research** — open-web research through Tavily followed by source-cited synthesis: overview, positioning, offerings, strengths, opportunities for Palisson, recommended actions, and a verified source list. Partial search failures are surfaced, variants can be compared side by side, accepted research feeds back into brief workflows, and documents export to Markdown, PDF, or DOCX.
- **Brand voice** — a structured profile (positioning summary, tone attributes, banned phrases, proof points, website, default signature) stored in Postgres and injected into every agent prompt. A deterministic check flags banned phrases on artifacts without another model call.
- **Brief & artifact quality checks** — deterministic quality scorecard on artifacts (quality score, word count, reading time, source count, banned phrases) and a deterministic brief completeness scorecard (0–100 score + missing-field list) shown on lists, detail, and dashboard.
- **Variant workflow** — condense, recommend, research, and content packs can each be run multiple times. Each run produces a variant. Accepting one marks it approved and removes the others in the same group; rejecting keeps it visible, dimmed.
- **Global search** — one search page across briefs, research, outreach drafts, condensed briefs, recommendations, and content packs.
- **Import & export** — import a brief from pasted text or a public URL (SSRF-safe fetch); export research as Markdown, PDF, or DOCX; copy outreach emails, condensed summaries, research Markdown, content pieces, and whole packs.
- **Audit log** — append-only record of sign-ins, OAuth events, brief creation/import/edits, condensation, recommendations, outreach drafts, edits, approvals, sends, failures, variant decisions, content generation, research runs, deletions, and brand voice changes, including which AI provider actually served each call.

---

## Feature tour

### 1. Sign in (`/login`)
Password-based single-owner sign-in. The password is stored only in the environment (`APP_PASSWORD`). On success the server issues an HS256 JWT (30 days, `httpOnly`, `sameSite=lax`, `secure` in production) as the `palisson_session` cookie. Login is rate-limited per IP and uses a timing-safe comparison.

### 2. Dashboard (`/`)
- **Setup checklist** appears while any of the five setup steps are incomplete (connect GA4, set brand voice, create a brief, run research, configure email). Shows a progress bar, per-item status, and action links; disappears when everything is done.
- 28-day GA4 snapshot (sessions, conversions, top channel) rendered inside a Suspense boundary with a timeout so the rest of the dashboard paints first.
- Counts of pending approvals, briefs, and research documents.
- The five most recently updated briefs, with `summary` preferred over `objective` for snippets and a **Brief NN/100** completeness badge.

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
- **Create** — a plain-language prompt is converted by the AI chain into a comprehensive structured brief with objective, core message, pain points, key messages, differentiators, CTA, channels, KPIs, success metrics, constraints, risks, first steps, assumptions, and open questions.
- **Import brief** — dialog with two tabs:
  - **Paste text** — paste a proposal, page copy, or notes; the Brief Agent structures it.
  - **From URL** — a public URL is fetched server-side with SSRF protection (http/https only, private/loopback/link-local/metadata hosts blocked after DNS resolution, redirect cap, 10s timeout, response size cap), HTML is converted to readable text, and the Brief Agent structures a brief from it. Audited as `import_brief` with the source URL.
- **Edit brief** — dialog to edit the full comprehensive schema (including assumptions, open questions, first steps, risks, success metrics, key messages, pain points, core message, CTA); validation runs against the same Zod brief schema; bumps `version` and audits `update_brief`.
- **Delete brief** — confirmation dialog; removes the brief and its condensed, recommendation, and content-pack artifacts; keeps outreach drafts and linked research (their `brief_id` becomes `null`); audits `delete_brief`.
- **Brief completeness scorecard** — deterministic score out of 100 with `missing` field list; shown as a badge on `/briefs`, `/briefs/[id]` header, and dashboard; the detail page shows a “Strengthen this brief” hint when gaps exist.
- **Condense** — the AI chain produces a one-page summary with key points, KPIs, constraints, and a recommended focus, using accepted research where relevant.
- **Suggest next actions** — the AI chain produces a ranked list of next actions grounded in brief + accepted research + GA4.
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
- **Run research** — three Tavily queries execute in parallel (overview, positioning/pricing, recent projects/focus). Results are passed to the AI chain inside `<untrusted_search_results>` tags as untrusted data.
- **Partial-failure visibility** — each query is tracked individually. If some queries fail but others return results, the document is still created and a warning lists which queries failed and why; the warning is also included in Markdown/PDF/DOCX exports, and `searchMeta` is stored on the artifact and in the audit metadata. If all queries fail, the request fails with the per-query reasons.
- **Source verification** — only URLs actually returned by Tavily and using `http`/`https` survive into the document.
- **Variant comparison** — when more than one variant exists for the same competitor (case-insensitive competitor/title grouping), each card gets a **Compare** button that opens a side-by-side dialog (stacked on mobile) with Variant A / Variant B selectors.
- **Variant controls** — accepting a research document removes other variants of the **same competitor**; research for other competitors is preserved. Accepted research linked to a brief automatically feeds subsequent condense, recommend, outreach, and content runs for that brief.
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
        Gemini[(Gemini 3.6 Flash)]
        Groq[(Groq: gpt-oss-120b)]
        OpenRouter[(OpenRouter free)]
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
    Agents --> Groq
    Agents --> OpenRouter
    Tools --> Tavily
    Tools --> Titan
    Tools --> Web
```

### Request lifecycle

1. **`proxy.ts`** intercepts every request. `/login` and `/api/auth/*` are public; everything else requires a valid `palisson_session` JWT, otherwise the request is redirected to `/login`.
2. Server components (`app/(app)/*/page.tsx`) and API handlers run on Node.js. They use Drizzle to talk to Neon Postgres over HTTP and, when needed, the GA4 chokepoint client or the AI SDK.
3. Agents (`lib/agents/*`) read the brief, accepted competitor research (`lib/research-context.ts`), the current GA4 snapshot, and the brand voice; call the model chain; persist an artifact; write an audit row.
4. Client components render server-provided data and trigger API mutations on user action.
5. **Human-in-the-loop** — outreach drafts are written to `artifacts` with `requires_approval = true` and `status = 'draft'`. The policy engine (`lib/policy.ts`) sets `requires_approval` for `send_email`, `publish_content`, and `change_budget` regardless of what the model says. Emails only leave through `/api/approvals/[id]/approve`, after a confirmation dialog.

### Agent pipeline

```mermaid
flowchart TD
    Prompt[User prompt / pasted text / URL] --> BriefAgent[Brief Agent: Gemini 3.6 Flash → Groq → OpenRouter]
    BriefAgent --> BriefRow[briefs row]
    BriefRow --> BriefDetail[/briefs/:id/]
    BriefDetail --> CondenseAgent[Condense Agent: model chain]
    BriefDetail --> RecommendAgent[Recommend Agent: model chain]
    BriefDetail --> OutreachAgent[Outreach Agent: model chain]
    BriefDetail --> ContentAgent[Content Agent: model chain]
    GA4[GA4 snapshot] -.grounds.-> RecommendAgent
    GA4 -.grounds.-> OutreachAgent
    GA4 -.grounds.-> ContentAgent
    Research[Accepted linked research] -.grounds.-> CondenseAgent
    Research -.grounds.-> RecommendAgent
    Research -.grounds.-> OutreachAgent
    Research -.grounds.-> ContentAgent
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

### Accepted research context

`lib/research-context.ts` loads the most recent `approved` research artifacts linked to a brief (`brief_id`, `type = 'research'`, `status = 'approved'`, limit 2) and trims each to a compact slice (competitor, title, overview, positioning, top opportunities, top recommended actions). `condenseBrief`, `recommendActions`, `draftOutreach`, and `generateContentPack` include this block in their prompts so downstream outputs are grounded in accepted competitor research without inventing extra facts.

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
| **LLM SDK** | **Vercel AI SDK** (`ai`) + `@ai-sdk/google` + `@ai-sdk/groq` + `@openrouter/ai-sdk-provider` | One typed `generateObject` interface over three providers; Zod-backed structured output; ordered fallback chain behind `lib/models.ts`. `maxRetries: 0` on calls so fallback happens fast. |
| **Primary model** | **Gemini 3.6 Flash** (`gemini-3.6-flash`) | Fast, strong structured JSON output for briefs, condensation, recommendations, outreach, content packs, and competitor synthesis. |
| **Fallback #1** | **Groq — `openai/gpt-oss-120b`** | Fast inference with reliable structured outputs; skips a dead provider immediately when Gemini hits quota or rate limits. |
| **Fallback #2** | **OpenRouter free** (default `deepseek/deepseek-chat-v3-0324:free`, configurable via `OPENROUTER_MODEL`) | Third independent provider; skipped automatically if `OPENROUTER_API_KEY` is not set. |
| **Fallback wrapper** | `lib/llm.ts` (`generateObjectWithFallback`) | Iterates the model chain with `maxRetries: 0`, returns the winning provider, and records `metadata.model` + `primaryError` in the audit log. |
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
- **No LangChain/LangGraph.** Explicit prompts and one structured-output wrapper with an ordered provider chain don't justify a graph runtime.
- **No direct DeepSeek SDK.** DeepSeek is not used directly; an OpenRouter free DeepSeek model can still be used as fallback #2 via `OPENROUTER_MODEL` if desired.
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
Comprehensive structured campaign briefs.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid (PK) | generated |
| `user_id` | text | owner |
| `title` | text | from the model |
| `payload` | jsonb | `{ title, summary, objective, audience, audiencePainPoints[], offer, coreMessage, keyMessages[], differentiators[], callToAction, channels[], kpi, successMetrics[], constraints[], risks[], deadline, firstSteps[], assumptions[], openQuestions[], notes }` |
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
| `metadata` | jsonb | model/provider used, recipient, counts, searchMeta, brand-voice violations, primaryError, error messages |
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
9. **Deterministic checks** — banned-phrase checks (`lib/brand-voice.ts`), quality scoring (`lib/quality.ts`), and brief completeness scoring are pure code, not model calls. Send metadata records any brand-voice violations at approval time.
10. **Sanitized AI errors** — routes map provider quota/billing/auth errors to short user-facing messages and log detailed provider errors server-side, avoiding leaking API URLs/keys into the UI.
11. **Secrets** — `.env.local` is gitignored and never committed. In production, environment variables are set in Vercel and encrypted at rest.
12. **HTTP headers** — `next.config.ts` sets HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `poweredByHeader: false`, and a baseline CSP (`script-src 'self' 'unsafe-inline'`, etc.). `'unsafe-inline'` is required for Next.js hydration in this MVP; tightening to a nonce-based CSP is a future hardening step.
13. **Audit trail** — every agent invocation, OAuth event, brief mutation/import, approval, send, failure, variant decision, content generation, deletion, and brand voice change writes to `audit_log` with SHA-256 input/output hashes where applicable and the winning AI provider.

### Known security gaps (acceptable for MVP, fix before real-world outreach)

- The audit log is append-only by convention; there is no DB role, trigger, or hash chain preventing edits.
- Login rate limiting is in-memory; a distributed limiter (Upstash/Vercel KV) is needed for production.
- No unsubscribe / POPIA opt-out footer or suppression list in outreach emails yet.
- No CSP nonce yet.

---

## AI model routing & fallback chain

Every agent flow uses the same ordered chain defined in `lib/models.ts`:

| Order | Provider | Default model | Env key | Notes |
|---|---|---|---|---|
| 1 (primary) | **Gemini** | `gemini-3.6-flash` | `GOOGLE_GENERATIVE_AI_API_KEY` | Fast, strong structured JSON |
| 2 (fallback #1) | **Groq** | `openai/gpt-oss-120b` (configurable via `GROQ_MODEL`) | `GROQ_API_KEY` | Fast fallback with structured output support |
| 3 (fallback #2) | **OpenRouter** | `deepseek/deepseek-chat-v3-0324:free` (configurable via `OPENROUTER_MODEL`) | `OPENROUTER_API_KEY` | Free tier; skipped automatically if key is unset |

`lib/llm.ts` (`generateObjectWithFallback`) iterates the chain with `maxRetries: 0` so a provider failure moves to the next provider immediately. The winning provider name is stored in audit metadata as `model` (and the first failure as `primaryError` when a fallback was used).

| Flow | Uses chain | Research context injected |
|---|---|---|
| Create brief | ✅ | — |
| Import brief (text / URL) | ✅ | — |
| Condense brief | ✅ | ✅ accepted linked research |
| Recommend actions | ✅ | ✅ accepted linked research + GA4 snapshot |
| Draft outreach | ✅ | ✅ accepted linked research + GA4 snapshot |
| Multi-channel content | ✅ | ✅ accepted linked research + GA4 snapshot |
| Competitor research | ✅ | — (Tavily results injected) |

If all providers fail, the route returns a sanitized message: quota, billing/credit, missing/invalid API key, or generic temporary unavailability.

---

## Getting started

### Prerequisites

- **Node.js 24.x** and **npm**
- A **Google Cloud project** with the **Google Analytics Data API** enabled and an OAuth 2.0 Web Client
- A **Neon** Postgres project
- A **Google AI Studio** key for Gemini (`GOOGLE_GENERATIVE_AI_API_KEY`)
- A **Groq** API key (`GROQ_API_KEY`) — fallback #1
- An **OpenRouter** API key (`OPENROUTER_API_KEY`) — fallback #2 (optional but recommended)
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

### 5. Set up Gemini, Groq, OpenRouter, Tavily, Titan

- **Gemini** — Google AI Studio → Get API key → `GOOGLE_GENERATIVE_AI_API_KEY`
- **Groq** — console.groq.com/keys → `GROQ_API_KEY` (optional `GROQ_MODEL`, default `openai/gpt-oss-120b`)
- **OpenRouter** — openrouter.ai/keys → `OPENROUTER_API_KEY` (optional `OPENROUTER_MODEL`, default `deepseek/deepseek-chat-v3-0324:free`)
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
| `GOOGLE_GENERATIVE_AI_API_KEY` | ✅ | Gemini API key (primary) |
| `GROQ_API_KEY` | ✅ recommended | Groq API key (fallback #1) |
| `GROQ_MODEL` | optional | Groq model ID; default `openai/gpt-oss-120b` |
| `OPENROUTER_API_KEY` | optional | OpenRouter API key (fallback #2; skipped if unset) |
| `OPENROUTER_MODEL` | optional | OpenRouter model ID; default `deepseek/deepseek-chat-v3-0324:free` |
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
│  │  │  ├─ page.tsx                 # Brief list + create + import + filters + completeness badges
│  │  │  └─ [id]/page.tsx            # Brief detail: comprehensive schema, edit/delete, variants, outreach, content packs, linked research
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
│  │  │  ├─ route.ts                 # GET list / POST create (sanitized AI errors)
│  │  │  ├─ import/route.ts          # POST import from text or URL
│  │  │  └─ [id]/
│  │  │     ├─ route.ts              # GET detail / PATCH edit (comprehensive schema) / DELETE
│  │  │     └─ condense/route.ts     # POST condense (sanitized AI errors)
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
│  ├─ brief-completeness-badge.tsx   # Brief NN/100 completeness badge
│  ├─ search-meta-warning.tsx        # Partial Tavily failure warning
│  ├─ compare-research-dialog.tsx    # Side-by-side research variant compare
│  ├─ draft-history-dialog.tsx       # Draft version list + load into editor
│  ├─ content-pack-section.tsx       # Channel selector, generate, pack cards, variants, copy
│  ├─ export-research-buttons.tsx    # Export PDF / Export DOCX (client-side dynamic import)
│  ├─ import-brief-dialog.tsx        # Paste text / From URL import dialog
│  ├─ edit-brief-dialog.tsx          # Comprehensive brief edit dialog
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
│  ├─ llm.ts                         # generateObjectWithFallback (ordered chain, maxRetries: 0, returns provider)
│  ├─ models.ts                      # Provider/model bindings + getModelChain (Gemini → Groq → OpenRouter)
│  ├─ policy.ts                      # requiresHumanApproval()
│  ├─ quality.ts                     # computeArtifactQuality, computeBriefCompleteness, formatReadingTime
│  ├─ rate-limit.ts                  # In-memory login limiter
│  ├─ research-context.ts            # Loads accepted research slices + prompt formatter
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
│     ├─ brief.ts                    # createBriefFromPrompt (incl. import), condenseBrief (research-aware)
│     ├─ recommend.ts                # recommendActions (research + GA4 aware)
│     ├─ outreach.ts                 # draftOutreach (research + GA4 aware)
│     ├─ research.ts                 # runCompetitorResearch (per-query failure tracking)
│     └─ content.ts                  # generateContentPack (research + GA4 aware)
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
| GET | `/api/briefs` | List briefs (newest first) |
| POST | `/api/briefs` | Create comprehensive brief from `{ prompt }` via model chain; audit `create_brief`; sanitized errors |
| POST | `/api/briefs/import` | `{ mode: 'text', text }` or `{ mode: 'url', url }` → fetch (if URL), structure brief; audit `import_brief` |
| GET | `/api/briefs/[id]` | Brief + its artifacts |
| PATCH | `/api/briefs/[id]` | Update comprehensive brief fields (validated by brief schema), bump `version`, audit `update_brief` |
| DELETE | `/api/briefs/[id]` | Delete brief and its condensed/recommendation/content_pack artifacts; keeps outreach + research; audit `delete_brief` |
| POST | `/api/briefs/[id]/condense` | Condense via model chain + accepted research; insert `condensed_brief` artifact; audit `condense_brief` |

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
| POST | `/api/agents/recommend` | `{ briefId }` → recommendations via model chain + research + GA4; audit `recommend_actions` |
| POST | `/api/agents/outreach` | `{ briefId, to, recipientName?, notes? }` → outreach draft via model chain + research + GA4; audit `draft_outreach` |
| POST | `/api/agents/research` | `{ competitor, focus?, briefId? }` → Tavily + model chain doc with `searchMeta`; audit `run_competitor_research` |
| POST | `/api/agents/content` | `{ briefId, channels? }` → content pack via model chain + research + GA4; audit `generate_content_pack` |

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
| `/` | Server page | Dashboard: setup checklist, Suspense-wrapped GA4 card, counts, recent briefs with completeness badges |
| `/search` | Server page | Global search (`?q=`) across briefs, research, outreach, content |
| `/analytics` | Server page | Range picker (7/28/90), KPIs, trend chart, channel table, connect/disconnect |
| `/briefs` | Client page | Create, import, search/status filter, list with completeness badges |
| `/briefs/[id]` | Client page | Comprehensive brief, completeness hint, edit/delete, recommendations, outreach, content packs, linked research, condensed |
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
- **Danger / success / warning** tints for badges, alerts, and quality/completeness chips

### Component layer

`.pal-card`, `.pal-card-muted`, `.pal-glass-header`, `.pal-glass-strong`, `.pal-glass-control`, `.pal-drawer`, `.pal-input`, `.pal-btn-primary`, `.pal-btn-secondary`, `.pal-btn-compact`, `.pal-link`, `.pal-eyebrow`, `.pal-muted`, `.pal-mark`, `.pal-badge-draft/approved/rejected`, `.pal-focus`, `.pal-squircle`, `.pal-skeleton`, `.pal-toast`, `.pal-live-dot`, `.pal-page-enter`, `.pal-enter`.

**Frosted glass** uses `backdrop-filter: blur(...) saturate(...)` with explicit fallbacks (opaque surfaces) for `prefers-reduced-transparency`, `prefers-contrast: more`, `forced-colors: active`, and browsers without `backdrop-filter`.

**Squircle corners** use progressive enhancement: `border-radius` everywhere, `corner-shape: squircle` where supported.

### Mobile button grids

Action bars on cards follow a consistent mobile pattern: `grid grid-cols-2 gap-2 w-full` with `sm:flex sm:flex-wrap sm:items-center sm:w-auto`; single odd items (e.g. Delete) span two columns via `col-span-2 sm:contents`; `CopyButton` and dialog triggers stretch to `w-full` below the desktop breakpoint. Brief header uses 2×2 on mobile, 4-column on tablet, inline row on `lg`.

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
- **Contrast** — text, interactive borders, and quality/warning/completeness chips meet WCAG 2.2 AA against the effective light frosted surface.
- **Fallbacks** — opaque surfaces under `prefers-reduced-transparency`, darker text/borders under `prefers-contrast: more`, system colors under `forced-colors: active`.

---

## Deployment (Vercel)

1. Push the repo to GitHub (keep `.env.local` ignored; confirm with `git check-ignore -v .env.local`).
2. Run `npm run build` locally; fix any build error before deploying.
3. Import the repo in Vercel → framework preset **Next.js**, root `./`, Node 24.x.
4. Add all environment variables from `.env.local` to the Vercel project (Production + Preview), including `GROQ_API_KEY`, `OPENROUTER_API_KEY`, and optional `GROQ_MODEL` / `OPENROUTER_MODEL`. Set:
   - `APP_BASE_URL` (or `NEXT_PUBLIC_BASE_URL`) to `https://<your-project>.vercel.app` (no trailing slash)
   - `GOOGLE_REDIRECT_URI` to `https://<your-project>.vercel.app/api/auth/google/callback`
5. In Google Cloud OAuth client, add the production redirect URI:
   ```
   https://<your-project>.vercel.app/api/auth/google/callback
   ```
   Keep the localhost URI for local dev. Wait a few minutes for Google to propagate.
6. Confirm `DATABASE_URL` / `DATABASE_URL_UNPOOLED` point at the Neon branch that has the tables. For production, create a dedicated Neon branch and run `npm run db:push` against it.
7. Deploy. **Redeploy after adding or changing env vars.**
8. Verify:
   - Sign in → dashboard shows setup checklist → `/analytics` → Connect GA4 → data, trend chart, range picker work; `/audit` shows `connect_ga4`
   - `/briefs` → create (comprehensive brief), import from text, import from a public URL, edit, delete; completeness badge updates → `/briefs/[id]` → condense → recommend → draft outreach → generate content pack
   - `/approvals` → Send test email → edit + save draft (history grows) → Approve & send → email arrives
   - `/research` → run → compare variants → export PDF/DOCX/Markdown → accept one variant → return to brief and condense/recommend to confirm accepted research context is used
   - `/brand-voice` → save → persists
   - `/search` → finds briefs, research, outreach, content
   - `/audit` → shows events with `model` provider recorded
   - Mobile width 375px: hamburger nav, drawer, no horizontal overflow, tables scroll inside cards, button grids aligned
   - `https://<project>.vercel.app/.env.local` returns 404

### Operational notes

- **Vercel function duration:** agent routes, brief create/import/condense, approve, and content generation export `maxDuration = 60`; research list, email test, dashboard, and analytics export `30`.
- **AI provider fallbacks on Vercel:** both `GROQ_API_KEY` and `OPENROUTER_API_KEY` must be set in the **Production** environment and you must **redeploy** for them to take effect. If Groq reports missing key, check the exact variable name and environment scope.
- **Titan SMTP from Vercel:** if port 465 is blocked or auth fails, try 587. If outbound SMTP is blocked on your plan, use **Copy email** as a demo fallback and route sending through an email API later.
- **Google OAuth Testing mode:** refresh tokens expire after 7 days. Reconnect once on `/analytics` before any demo more than a week after connecting.
- **Fonts on build:** if `next/font/google` fails to fetch during a Vercel build, retry; persistent failures can switch to a local font.
- **Turbopack production build:** if Turbopack produces a production-only error, use `npm run build:webpack` (`next build --webpack`) as a fallback.
- **PDF/DOCX export:** generated in the browser via dynamic imports, so they add zero server runtime and don't affect Vercel limits.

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
Brand voice lives in a `brand_voice` table with a dedicated editor. A pure-code check (`lib/brand-voice.ts`) scans every artifact against banned phrases, so the UI can flag violations without trusting the model's self-report. On send, any violations are recorded in audit metadata.

### 7. Deterministic quality & completeness scoring
`lib/quality.ts` computes a simple, explainable artifact score (word count, reading time, source count for research, banned-phrase count, structural completeness) and a brief completeness score (weighted checks across the comprehensive schema plus a missing-field list). It's not an eval harness — it's a fast, honest signal the owner can see on every card.

### 8. Multi-provider fallback chain
`lib/llm.ts` wraps `generateObject` with an ordered chain: Gemini 3.6 Flash → Groq (`openai/gpt-oss-120b`) → OpenRouter free, with `maxRetries: 0` so failover happens immediately. The winning provider is recorded in the audit log and mapped to short sanitized user messages on complete failure.

### 9. Variants with a single winner
Condense, recommend, research, and content packs can be run multiple times; each run is a variant. Accepting one removes the others in the same group (`brief_id` for brief-scoped types; competitor name for research). This lets the owner compare attempts (including side-by-side research comparison) without accumulating unreviewed artifacts.

### 10. Editable drafts + history before sending
Outreach drafts are edited on `/approvals`; each save pushes the previous state into `payload.history` (last 10) rather than a new table, keeping the schema simple and the history tied to the artifact's lifecycle. Approve-and-send atomically claims the draft (`draft → sending → sent`), writes intent audit rows before the SMTP call, and reverts on failure.

### 11. Comprehensive briefs grounded in accepted research
The brief schema separates business objective, core message, and call to action, and adds pain points, key messages, differentiators, success metrics, risks, first steps, assumptions, and open questions. Accepted competitor research linked to a brief is loaded by `lib/research-context.ts` and injected into condense, recommend, outreach, and content prompts so downstream work reflects real market context rather than inventing it.

### 12. Multi-channel content as a first-class artifact
Content packs are stored as `content_pack` artifacts (not a separate table) so they inherit variant accept/reject, brand-voice checks, quality scoring, and `brief_id` grouping without new infrastructure.

### 13. Client-side exports via dynamic imports
PDF (`pdf-lib`) and DOCX (`docx`) are imported only when an export button is clicked, so the initial bundle stays small and there is no server runtime cost or Vercel duration risk.

### 14. Server-side global search with `ILIKE` on `payload::text`
For a single-user dataset this is fast enough and avoids a search index. Wildcards are escaped so `%` and `_` are matched literally. Results are grouped and capped per group.

### 15. SSRF-safe URL import
Fetching arbitrary URLs server-side is risky by default. `lib/url-fetch.ts` validates scheme, hostname, and every DNS-resolved address (IPv4 and IPv6, including IPv4-mapped), re-validates each redirect hop, and caps size, redirects, and time before HTML is reduced to readable text.

### 16. Design system as a single source of truth
All colours, radii, glass effects, buttons, inputs, and badges live in `app/globals.css` as `.pal-*` classes. Pages compose these classes instead of repeating Tailwind strings, which made the frosted-glass + squircle rebrand and later button-grid alignment fixes mechanical rather than page-by-page rewrites.

### 17. Progressive enhancement for modern CSS
`corner-shape: squircle` is applied alongside `border-radius`; browsers without support keep standard rounded corners. `backdrop-filter` is layered under `@supports not` and `prefers-reduced-transparency` fallbacks.

---

## Troubleshooting

### "Styling is broken — everything is Times New Roman and unstyled"
**Cause:** `postcss.config.mjs` is missing (or not configured for Tailwind v4), so Tailwind utilities and Preflight do not compile while custom `.pal-*` rules still pass through.
**Fix:** ensure `postcss.config.mjs` exists at the repo root with `plugins: { "@tailwindcss/postcss": {} }` and `app/globals.css` starts with `@import "tailwindcss";`. Then delete `.next` and restart.

### `Cannot find module '@tailwindcss/postcss'`
**Fix:** `npm install -D tailwindcss @tailwindcss/postcss`, delete `.next`, restart.

### `Module not found: Can't resolve '@/components/...'`
**Cause:** a page import was updated before the new component file was created (e.g. `export-research-buttons`, `content-pack-section`, `brief-completeness-badge`).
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

### All AI models failed / quota reached / Groq API key missing
**Cause:** Gemini free-tier quota exhausted (`generate_content_free_tier_requests` daily limit), and fallback provider key missing or out of quota in the environment actually serving the app (usually Vercel Production).
**Fix:**
- Add `GROQ_API_KEY` and `OPENROUTER_API_KEY` in **Vercel → Settings → Environment Variables → Production** and **redeploy**.
- Confirm `GROQ_MODEL` (default `openai/gpt-oss-120b`) and `OPENROUTER_MODEL` (default `deepseek/deepseek-chat-v3-0324:free`) are compatible with structured output; if Groq fails on schema, try `GROQ_MODEL=llama-3.3-70b-versatile`.
- Routes now return short sanitized messages; check Vercel Logs for the detailed per-provider failure line.

### `error TS18048: 'channels' is possibly 'undefined'` in `app/api/agents/content/route.ts`
**Fix:** narrow with a local `filtered` array before assigning to `channels`, so `filtered.length` is checked on a non-optional value.

### Import from URL returns an error
**Expected messages:** "Only http and https URLs are allowed." (scheme), "This URL host is not allowed." (localhost/.internal), "This URL resolves to a private address." (private IP after DNS), "URL request timed out.", "URL returned HTTP 404.", "URL did not return readable HTML or text.", "No readable content found at that URL." — each maps to a specific guard in `lib/url-fetch.ts`.

### PDF or DOCX export is empty or clipped
**Cause:** unusual Unicode characters not in PDF standard fonts, or very long unbroken strings.
**Fix:** `pdfSafe()` strips/replaces non-Latin-1 characters; if a document is still clipped, check that the payload has standard string fields.

### Vercel build fails with a Turbopack-only error
**Fix:** run `npx next build --webpack` locally; if it passes, set the Vercel Build Command to `next build --webpack`.

### Existing briefs look sparse or score low on completeness
**Cause:** older briefs were created with the earlier flat 8-field schema before the comprehensive brief update.
**Fix:** open **Edit brief** and fill missing fields (summary, core message, pain points, first steps, etc.); the completeness badge updates immediately on save.

---

## Roadmap & known gaps

### Known gaps in the current MVP

- **No automated tests or CI.** No unit, integration, or end-to-end suite yet (a minimal GitHub Action running `npm run build` + `tsc --noEmit` would catch type errors before Vercel).
- **Audit log is append-only by convention only.** No DB role, trigger, or hash chain.
- **Login rate limiting is in-memory.** Not distributed across serverless instances.
- **CSP uses `'unsafe-inline'`.** Required by Next.js hydration; a nonce-based CSP via `proxy.ts` is the future hardening step.
- **Outreach has no unsubscribe / POPIA opt-out footer or suppression list.** Required before sending to real prospects at scale.
- **Google OAuth is in Testing mode.** Refresh tokens expire weekly until the app is published (which adds an "unverified app" warning).
- **Titan SMTP may need mailbox settings to work.** See troubleshooting.
- **Import from URL has no JS rendering.** SPA-only pages with client-rendered content may return little text; paste text as fallback.
- **Global search has no ranking or highlight snippets** — plain substring match with a fixed snippet.

### Planned improvements

- **Stale artifact badges** — store `briefVersion` on artifacts; show “Brief edited since generated” + Regenerate on condensed/recommendations/content packs.
- **Recommendation action buttons** — “Do this” routing to outreach/content/research + done/todo checklist state.
- **Brief version history** — snapshot previous brief payloads on edit with diff + Load into editor.
- **Brief templates & duplicate brief** — quick-start prompts and one-click duplicate.
- **Campaign one-pager export** — brief + accepted condensed + recommendations + linked research as Markdown/PDF/DOCX.
- **Outreach follow-up & reply tracking** — statuses (`replied`, `no_response`, `follow_up_sent`, `closed`) and a “Draft follow-up” action.
- **POPIA compliance** — automatic opt-out footer + suppression list checked before sending.
- **Campaign outcome tracking** — link a brief to a GA4 campaign/UTM and show before/after results.
- **Weekly digest via Vercel Cron** — GA4 summary, pending approvals, stale briefs, new research.
- **Competitor change monitoring** — re-run and diff research against the previous variant.
- **Evaluation harness** — golden fixture comparisons across Gemini/Groq/OpenRouter scoring schema validity, grounding, brand-voice adherence, and completeness.
- **Archive instead of delete + full data export (JSON)**.
- **Distributed rate limiting** (Upstash Redis or Vercel KV) for login and AI endpoints.
- **Error monitoring** (Sentry) and structured logging.

---

## Author

Built for **Palisson Tech & Media** — an independent web studio based remotely in South Africa. Every project runs through the studio from first conversation to launch: design, front-end, and the technical foundations underneath. The same team designs it, builds it, and stays on it.