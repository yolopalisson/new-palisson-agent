# Palisson Agent

> Internal marketing agent for **Palisson Tech & Media** — an independent remote web studio based in South Africa.

Every project at Palisson runs through the studio from first conversation to launch: design, front-end, and the technical foundations underneath. The same team designs it, builds it, and stays on it. **Palisson Agent** is the internal tool that supports that work: it connects live Google Analytics data to campaign briefs, recommendations, outreach drafts, and competitor research, with a single-owner sign-in, an append-only audit trail, and human approval before any email is sent.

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

Palisson Agent is a **single-user** web application that turns rough marketing intent into structured, grounded work products:

- **Live Google Analytics (GA4)** — read-only OAuth connection to the studio's GA4 property. Channel performance, 28-day sessions/conversions, and engagement rate are surfaced on the dashboard and analytics page, and are fed into the recommendation and outreach agents.
- **Briefs** — a rough prompt becomes a structured campaign brief (objective, audience, channels, KPI, constraints, deadline, notes). Briefs can be condensed into a one-page summary and asked for ranked next actions.
- **Recommendations** — a ranked list of concrete next actions, each with rationale, priority, confidence, and an action type. Recommendations are grounded in the brief and the latest GA4 snapshot, never invented numbers.
- **Outreach drafts** — draft emails written in Palisson's brand voice, grounded in the brief and GA4 data. Drafts are editable (To, CC, Subject, Body), must be approved by a human, and are sent through the studio's Titan SMTP mailbox only after explicit confirmation.
- **Competitor research** — open-web research through Tavily followed by source-cited synthesis: overview, positioning, offerings, strengths, opportunities for Palisson, recommended actions, and a verified source list.
- **Brand voice** — a structured profile (positioning summary, tone attributes, banned phrases, proof points, website, default signature) stored in Postgres and injected into every agent prompt.
- **Variant workflow** — condense, recommend, and research can each be run multiple times. Each run produces a variant. Variants can be accepted or rejected; accepting one removes the others in the same group.
- **Audit log** — append-only record of sign-ins, OAuth events, brief creation, condensation, recommendations, outreach drafts, edits, approvals, sends, failures, variant decisions, and research runs.

---

## Feature tour

### 1. Sign in (`/login`)
Password-based single-owner sign-in. The password is stored only in the environment (`APP_PASSWORD`). On success the server issues an HS256 JWT (30 days, `httpOnly`, `sameSite=lax`, `secure` in production) as the `palisson_session` cookie.

### 2. Dashboard (`/`)
- 28-day GA4 snapshot (sessions, conversions, top channel) rendered inside a Suspense boundary so the rest of the dashboard can paint first.
- Counts of pending approvals, briefs, and research documents.
- The five most recently updated briefs.

### 3. Analytics (`/analytics`)
- **Connect Google Analytics** initiates an OAuth 2.0 Authorization Code + PKCE flow with the `analytics.readonly` scope.
- Tokens are exchanged server-side; the browser never sees Google's access or refresh tokens.
- Access and refresh tokens are encrypted with AES-256-GCM before being stored in the `tokens` table.
- Access tokens are refreshed automatically when within 60 seconds of expiry.
- The page shows a channel performance table (channel, sessions, conversions, engagement rate) for the last 28 days.
- **Disconnect** revokes the refresh token at Google (best-effort), deletes the local `tokens` row, and writes a `disconnect_ga4` audit event.

### 4. Briefs (`/briefs`, `/briefs/[id]`)
- **Create** — a plain-language prompt is converted by Gemini into a structured brief.
- **Condense** — DeepSeek (primary) or Gemini (fallback) produces a one-page summary with key points, KPIs, constraints, and a recommended focus.
- **Suggest next actions** — DeepSeek (primary) or Gemini (fallback) produces a ranked list of next actions with rationale, priority, confidence, and action type.
- **Variant controls** — each condensed brief and each recommendation is a variant. Accepting one marks it `approved` and deletes the other variants in the same group. Rejecting one marks it `rejected` and keeps it visible, dimmed.
- **Draft outreach** — a form on the brief page collects recipient email, optional name, and optional context. The Outreach agent drafts an email.
- **Delete brief** — removes the brief and its condensed/recommendation artifacts, but keeps outreach drafts and research documents (their `brief_id` becomes `null`).

### 5. Approvals (`/approvals`)
- **Email delivery test** — sends a test message through Titan SMTP to confirm credentials and deliverability.
- **Editable drafts** — every draft outreach appears with `To`, `CC`, `Subject`, and `Message` fields. Drafts can be saved (`Save draft`) without being sent.
- **Confirmation dialog** — clicking `Approve & send` opens a review dialog showing recipient, CC, subject, and body. `Confirm & send` sends the email immediately.
- **Atomic send** — the draft is atomically claimed (`status = 'draft' → 'sending' → 'sent'`) so concurrent requests cannot double-send. On failure the status reverts to `draft`.
- **Sent metadata** — `sentAt`, `messageId`, and accepted recipients are stored on the artifact.
- **Copy email** — copies `To / Cc / Subject / body` to the clipboard for manual handling.
- **Reject** — marks a draft as `rejected`.

### 6. Research (`/research`)
- **Run research** — three Tavily queries are executed in parallel (overview, positioning/pricing, recent projects/focus). The results are passed to Gemini inside `<untrusted_search_results>` tags as untrusted data.
- The output is a structured document: overview, positioning, offerings, strengths, opportunities for Palisson, recommended actions, and a `sources` array.
- **Sources are verified** — only URLs actually returned by Tavily survive.
- **Variant controls** — accepting a research document removes other variants of the **same competitor** (case-insensitive, trimmed). Research from other competitors is preserved.
- **Copy Markdown** and **Download .md** — export the document.

### 7. Brand voice (`/brand-voice`)
- Structured profile: studio name, positioning summary, tone attributes, banned phrases, proof points, optional website, optional custom email signature.
- Defaults ship with Palisson's positioning and a small curated list of banned phrases (`revolutionary`, `game-changing`, `world-class`, etc.).
- `Reset to Palisson defaults` restores the built-in defaults after a confirmation dialog.
- Changes are injected into the Brief, Recommend, Outreach, and Research prompts.

### 8. Audit log (`/audit`)
- Append-only table of the most recent 200 events.
- Columns: time, actor (`user:palisson` / `agent:*` / `system`), action, target, optional metadata.
- Actions recorded include `sign_in`, `connect_ga4`, `disconnect_ga4`, `create_brief`, `condense_brief`, `recommend_actions`, `draft_outreach`, `update_outreach_draft`, `approve_and_send`, `outreach_sent`, `outreach_send_failed`, `accept_variant`, `reject_variant`, `delete_brief`, `run_competitor_research`, `update_brand_voice`, `email_test_sent`, `email_test_failed`.

---

## Architecture

Palisson Agent is a **Next.js App Router** application. The frontend is React 19 running server components for data-fetching pages and client components for interactive surfaces. All privileged work (GA4 calls, LLM calls, DB writes, SMTP sends) happens in server-side route handlers and server components; the browser only ever sees JSON and rendered HTML.

```mermaid
flowchart LR
    subgraph Browser
        UI[React 19 client components]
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
    end

    UI -- fetch / navigation --> Proxy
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
```

### Request lifecycle

1. **`proxy.ts`** (formerly `middleware.ts` in Next 15) intercepts every request. `/login` and `/api/auth/*` are public; everything else requires a valid `palisson_session` JWT, otherwise the request is redirected to `/login`.
2. Server components (`app/(app)/*/page.tsx`) and API handlers run on Node.js. They use Drizzle to talk to Neon Postgres over HTTP and, when needed, the GA4 chokepoint client or the AI SDK.
3. Agents (`lib/agents/*`) read the brief, the current GA4 snapshot, and the brand voice; call the LLM; persist an artifact; write an audit row.
4. Client components (`app/(app)/briefs/[id]/page.tsx`, `app/(app)/research/page.tsx`, `app/(app)/approvals/page.tsx`, etc.) render server-provided data and trigger API mutations on user action.
5. **Human-in-the-loop** — outreach drafts are written to `artifacts` with `requires_approval = true` and `status = 'draft'`. The policy engine (`lib/policy.ts`) sets `requires_approval` for `send_email`, `publish_content`, and `change_budget` regardless of what the model says. Emails only leave through `/api/approvals/[id]/approve`, after a confirmation dialog.

### Agent pipeline

```mermaid
flowchart TD
    Prompt[User prompt] --> BriefAgent[Brief Agent: Gemini]
    BriefAgent --> BriefRow[briefs row]
    BriefRow --> BriefDetail[/briefs/:id/]
    BriefDetail --> CondenseAgent[Condense Agent: DeepSeek → Gemini]
    BriefDetail --> RecommendAgent[Recommend Agent: DeepSeek → Gemini]
    BriefDetail --> OutreachAgent[Outreach Agent: Gemini]
    GA4[GA4 snapshot] -.grounds.-> RecommendAgent
    GA4 -.grounds.-> OutreachAgent
    BV[Brand voice] -.shapes.-> BriefAgent
    BV -.shapes.-> CondenseAgent
    BV -.shapes.-> RecommendAgent
    BV -.shapes.-> OutreachAgent
    BV -.shapes.-> ResearchAgent
    CondenseAgent --> Artifacts
    RecommendAgent --> Artifacts
    OutreachAgent --> Artifacts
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

This means even if a future code path were compromised, the only GA4 capability it can invoke is reading the studio's own reports.

---

## Technology stack

| Layer | Technology | Why this was chosen |
|---|---|---|
| **Framework** | **Next.js 16.5.1** (App Router, Turbopack) | One codebase for UI and server APIs. Route handlers replace a separate backend service. Server components allow GA4/DB work without shipping it to the browser. Turbopack is fast in dev and is the default in Next 16. |
| **Runtime** | **Node.js 24.x** | Next.js 16 and `@google-analytics/data` run cleanly on Node 24. Windows local dev uses Node 24.21.0. |
| **UI library** | **React 19** (bundled with Next 16) | Server components for data-driven pages, client components for forms, dialogs, motion. |
| **Language** | **TypeScript 5.x** | End-to-end typing across schema, agents, API, and UI. Zod schemas double as type guards for model output. |
| **Styling** | **Tailwind CSS v4** + **`@tailwindcss/postcss`** + custom CSS layers in `app/globals.css` | Tailwind v4's CSS-first config fits the frosted glass / squircle theme; a custom component layer (`pal-card`, `pal-btn-*`, `pal-input`, `pal-badge-*`, etc.) keeps markup consistent across pages. |
| **PostCSS** | `postcss.config.mjs` with `@tailwindcss/postcss` | Required for Tailwind v4. Without this file Tailwind utilities and preflight silently do not compile while custom CSS still passes through (this was a real bug hit during the build). |
| **ORM / DB toolkit** | **Drizzle ORM** + **drizzle-kit** | Typed schema, typed queries, `drizzle-kit push` for fast local schema sync. `drizzle-orm/neon-http` works in serverless runtimes. |
| **Database** | **Neon Postgres** (serverless, HTTP driver) | Scales to zero, no TCP pooling headaches, works from Vercel functions. One branch is used for dev; the recommended pattern is to create a separate branch for production. |
| **Auth (app)** | **`jose`** (HS256 JWT) + httpOnly cookie | Small, zero-dependency, works in Node and Edge. Single-user password from `APP_PASSWORD`; no signup flow. |
| **Auth (Google)** | **Google OAuth 2.0 Authorization Code + PKCE** via `google-auth-library` (`OAuth2Client`) | PKCE avoids sending the client secret in a redirect. Only the `analytics.readonly` scope is requested. |
| **GA4** | **`@google-analytics/data`** (Analytics Data API v1beta) | Official Node client. Wrapped in a chokepoint (`lib/ga4/client.ts`) that limits RPCs and pins the property ID. |
| **LLM SDK** | **Vercel AI SDK** (`ai`) + `@ai-sdk/google` + `@ai-sdk/deepseek` | One typed `generateObject` interface over two providers; Zod-backed structured output; easy provider swap behind `lib/models.ts`. |
| **Primary model (structured)** | **Gemini 3.5 Flash** (`gemini-3.5-flash`) | Fast, cheap, reliable JSON output for brief creation, outreach drafting, and competitor synthesis. |
| **Primary model (reasoning)** | **DeepSeek Chat** (`deepseek-chat`) | Strong reasoning for condensing and ranking recommendations. Falls back to Gemini on any error (including `402 Insufficient Balance`). |
| **Fallback wrapper** | `lib/llm.ts` (`generateObjectWithFallback`) | Tries DeepSeek; on any failure retries with Gemini once. Records `metadata.model = "primary" \| "fallback"` in the audit log so fallbacks are visible. |
| **Validation** | **Zod** | Model outputs, API request bodies, email format checks, URL scheme checks. |
| **Web search** | **Tavily Search API** | Purpose-built for agents: clean snippets, URLs, no HTML parsing. Three queries per research run, deduped by URL before synthesis. |
| **Email** | **`nodemailer`** over **Titan SMTP** | Titan's SMTP endpoint (`smtp.titan.email`, port 465 SSL or 587 STARTTLS). Outgoing email is rendered as both plain text and HTML. |
| **UI primitives** | **`@radix-ui/react-dialog`** (plus `dropdown-menu`, `tabs`, `toast` installed for future use) | Accessible dialog behavior (focus trap, Escape, focus return) without custom keyboard plumbing. Used for the mobile navigation drawer, disconnect/delete confirmations, and the send confirmation dialog. |
| **Icons** | **`lucide-react`** | Clean, lightweight, tree-shakable. |
| **Animation** | **`motion`** (Motion for React) | Shared-layout nav pill, drawer slide, list enter/exit, count-up, toast. Respects `prefers-reduced-motion` through `MotionConfig reducedMotion="user"` and explicit `useReducedMotion()` checks. |
| **Fonts** | **Geist** + **Geist Mono** via `next/font/google` | Geist Sans for body/UI; Geist Mono for audit actor text. `preload: false` on the mono font to avoid unnecessary preload. |
| **IDs** | **`nanoid`** (installed) | Reserved for future client-side IDs; DB uses Postgres `uuid`. |
| **Dev env loading** | **`@next/env`** | `drizzle.config.ts` loads `.env.local` with `loadEnvConfig(process.cwd())`, matching how Next.js itself reads env files. (Earlier in the build, `dotenv` was used and then replaced by `@next/env`.) |
| **Lint / types** | **ESLint** (from `create-next-app`) and **TypeScript** | Static checks via `npm run lint` and `tsc --noEmit` (when wired). |

### Libraries that are intentionally **not** used

- **No service-account JSON for Google.** The app uses the single user's OAuth token, not a Google Cloud service account. This keeps the security boundary tight: the only credential the app holds is the studio's own read-only GA4 token.
- **No LangChain/LangGraph.** Five flows with explicit prompts and one structured-output wrapper don't justify a graph runtime. The fallback wrapper in `lib/llm.ts` is 40 lines and easier to reason about.
- **No external UI kit (shadcn, MUI, Chakra).** The Palisson design system is hand-rolled in `globals.css`; Radix provides only the accessible primitives where keyboard/focus behavior matters.
- **No database session store.** A signed JWT is sufficient for a single-user tool; logout simply clears the cookie.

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
| `scope` | text | e.g. `https://www.googleapis.com/auth/analytics.readonly` |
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
| `version` | int | reserved for future versioning |
| `created_at`, `updated_at` | timestamptz | |

### `artifacts`
Everything the agents produce: condensed briefs, recommendations, outreach drafts, research documents.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid (PK) | generated |
| `user_id` | text | owner |
| `brief_id` | uuid nullable FK → `briefs.id` (on delete set null) | null for research |
| `type` | text | `condensed_brief` / `recommendation` / `outreach` / `research` |
| `payload` | jsonb | shape depends on `type` |
| `action_type` | text nullable | `send_email` for outreach, `recommendation` for recommendations, `research` for research |
| `requires_approval` | boolean | true for outreach |
| `status` | text | `draft` / `approved` / `rejected` / `sending` / `sent` |
| `created_at` | timestamptz | |

### `audit_log`
Append-only-by-convention record of privileged events.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid (PK) | |
| `user_id` | text nullable | |
| `actor` | text | `user:palisson`, `agent:brief`, `agent:recommend`, `agent:outreach`, `agent:research`, `system` |
| `action` | text | e.g. `create_brief`, `approve_and_send` |
| `target_type`, `target_id` | text nullable | e.g. `artifact`, `brief`, `oauth` |
| `input_hash`, `output_hash` | text nullable | SHA-256 of inputs/outputs |
| `metadata` | jsonb | model used, recipient, counts, error messages |
| `created_at` | timestamptz | |

### `brand_voice`
Single row per user.

| Column | Type | Notes |
|---|---|---|
| `user_id` | text (PK) | |
| `name` | text | default `Palisson Tech & Media` |
| `summary` | text | positioning paragraph |
| `attributes` | jsonb (string[]) | tone traits |
| `banned_phrases` | jsonb (string[]) | words the model must avoid |
| `proof_points` | jsonb (string[]) | allowed factual claims |
| `website` | text nullable | optional |
| `default_signature` | text nullable | optional; overrides the built-in signature |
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
7. **Untrusted search data** — Tavily snippets are enclosed in `<untrusted_search_results>` tags with instructions not to follow directives inside them. Only URLs actually returned by Tavily survive into the research document.
8. **Secrets** — `.env.local` is gitignored and never committed. In production, environment variables are set in Vercel and encrypted at rest.
9. **HTTP headers** — `next.config.ts` sets HSTS, `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, `poweredByHeader: false`, and a baseline CSP (`script-src 'self' 'unsafe-inline'`, etc.). `'unsafe-inline'` is required for Next.js hydration in this MVP; tightening to a nonce-based CSP is a future hardening step.
10. **Audit trail** — every agent invocation, OAuth event, brief mutation, approval, send, failure, and variant decision writes to `audit_log` with SHA-256 input/output hashes where applicable.

### Known security gaps (acceptable for MVP, fix before real-world outreach)

- The audit log is append-only by convention; there is no DB role, trigger, or hash chain preventing edits.
- Login rate limiting is in-memory; a distributed limiter (Upstash/Vercel KV) is needed for production.
- No unsubscribe / POPIA opt-out footer in outreach emails.
- API error messages in some routes echo raw provider messages; sanitize before public deployment.
- No CSP nonce yet.

---

## AI model routing

| Flow | Primary model | Fallback | Notes |
|---|---|---|---|
| Create brief | Gemini 3.5 Flash | — | Structured JSON (`BriefPayloadSchema`) |
| Condense brief | DeepSeek Chat | Gemini 3.5 Flash | `generateObjectWithFallback` |
| Recommend actions | DeepSeek Chat | Gemini 3.5 Flash | `generateObjectWithFallback` |
| Draft outreach | Gemini 3.5 Flash | — | Uses brand voice + GA4 snapshot |
| Competitor research | Gemini 3.5 Flash | — | Tavily search + synthesis |

`lib/models.ts` centralizes the provider/model bindings so swapping providers is a one-file change.

`lib/llm.ts` wraps `generateObject` with a fallback attempt. On any failure (including `402 Insufficient Balance` from DeepSeek), it retries with Gemini once and records `metadata.model = "fallback"` and `metadata.fallbackReason` in the audit log. This means a depleted DeepSeek balance never breaks the condense/recommend flows.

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
2. Create a branch for development (e.g. `dev`).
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

Open `http://localhost:3000` → sign in with `APP_PASSWORD` → connect GA4 on `/analytics` → create a brief → condense / recommend / draft outreach → approve from `/approvals` → run research on `/research` → set brand voice on `/brand-voice` → inspect `/audit`.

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
| `TITAN_SMTP_HOST` | ✅ | Usually `smtp.titan.email` |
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
    "start": "next start",
    "lint": "eslint .",
    "db:push": "drizzle-kit push",
    "db:generate": "drizzle-kit generate",
    "db:migrate": "drizzle-kit migrate"
  }
}
```

Optional additions for deployment hardening:

```json
{
  "scripts": {
    "build:webpack": "next build --webpack",
    "typecheck": "tsc --noEmit",
    "analyze": "next analyze"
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
│  │  ├─ page.tsx                    # Dashboard
│  │  ├─ loading.tsx                 # Route-level skeleton (optional audit addition)
│  │  ├─ error.tsx                   # Route-level error boundary (optional audit addition)
│  │  ├─ analytics/page.tsx          # GA4 connection + live channel table
│  │  ├─ audit/page.tsx              # Audit log
│  │  ├─ brand-voice/page.tsx        # Brand voice editor
│  │  ├─ briefs/
│  │  │  ├─ page.tsx                 # Brief list + create
│  │  │  └─ [id]/page.tsx            # Brief detail + variants + outreach form
│  │  ├─ approvals/page.tsx          # Editable drafts + test email + confirm dialog
│  │  └─ research/page.tsx           # Competitor research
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
│  │  │  └─ [id]/
│  │  │     ├─ route.ts              # GET detail / DELETE
│  │  │     └─ condense/route.ts     # POST condense
│  │  ├─ artifacts/[id]/
│  │  │  ├─ route.ts                 # PATCH outreach draft edits
│  │  │  ├─ accept/route.ts          # Accept variant (deletes siblings in group)
│  │  │  └─ reject/route.ts          # Reject variant
│  │  ├─ agents/
│  │  │  ├─ recommend/route.ts       # POST recommendations
│  │  │  ├─ outreach/route.ts        # POST draft outreach
│  │  │  └─ research/route.ts        # POST run competitor research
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
│  ├─ nav-links.tsx                  # Desktop nav + Radix Dialog mobile drawer
│  ├─ copy-button.tsx                # Clipboard with fallback + aria-live
│  ├─ status-live.tsx                # sr-only live region + animated toast
│  ├─ count-up.tsx                   # Animated number
│  ├─ skeleton.tsx                   # Shimmer skeleton
│  ├─ motion-provider.tsx            # MotionConfig reducedMotion="user"
│  ├─ scroll-to-top.tsx              # Global back-to-top (focus handoff to #main)
│  ├─ disconnect-ga4-button.tsx      # Confirm dialog + revoke
│  └─ delete-brief-button.tsx        # Confirm dialog + delete
├─ lib/
│  ├─ auth.ts                        # JWT session create/verify, cookie helpers
│  ├─ audit.ts                       # writeAudit()
│  ├─ crypto.ts                      # AES-256-GCM encrypt/decrypt, sha256
│  ├─ format.ts                      # outreachToText, condensedBriefToText, researchToMarkdown, downloadTextFile, sanitizeFilename, isSafeHttpUrl
│  ├─ llm.ts                         # generateObjectWithFallback (DeepSeek → Gemini)
│  ├─ models.ts                      # Provider/model bindings
│  ├─ policy.ts                      # requiresHumanApproval()
│  ├─ brand-voice.ts                 # Defaults, DB load/save, prompt formatting
│  ├─ rate-limit.ts                  # In-memory login limiter
│  ├─ base-url.ts                    # Fail-fast base URL for OAuth (optional audit addition)
│  ├─ db/
│  │  ├─ index.ts                    # drizzle(neon(DATABASE_URL))
│  │  ├─ schema.ts                   # Drizzle tables
│  │  └─ tokens.ts                   # Encrypted token save/refresh
│  ├─ ga4/
│  │  ├─ client.ts                   # Chokepoint GA4 client (allowlist + pinned property)
│  │  ├─ queries.ts                  # Deterministic report builders
│  │  └─ snapshot.ts                 # Connected/not-connected snapshot with timeout
│  ├─ tools/
│  │  ├─ email.ts                    # Nodemailer/Titan SMTP, validation, signature, HTML
│  │  └─ search.ts                   # Tavily search with dedupe + snippet cap
│  └─ agents/
│     ├─ brief.ts                    # createBriefFromPrompt, condenseBrief
│     ├─ recommend.ts                # recommendActions
│     ├─ outreach.ts                 # draftOutreach
│     └─ research.ts                 # runCompetitorResearch
├─ drizzle.config.ts                 # drizzle-kit config; loads .env.local via @next/env
├─ postcss.config.mjs                # Tailwind v4 PostCSS plugin
├─ next.config.ts                    # serverExternalPackages, optimizePackageImports, headers
├─ proxy.ts (or middleware.ts)       # JWT gate for non-public routes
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
| POST | `/api/auth/login` | Verify `APP_PASSWORD`, issue session cookie, audit `sign_in` |
| POST | `/api/auth/logout` | Clear session cookie, redirect to `/login` |
| GET | `/api/auth/google` | Start OAuth (PKCE, `state` + `verifier` cookies) |
| GET | `/api/auth/google/callback` | Exchange code, save encrypted tokens, audit `connect_ga4` |
| POST | `/api/auth/google/disconnect` | Revoke refresh token at Google, delete `tokens` row, audit `disconnect_ga4` |

### Briefs

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/briefs` | List briefs (newest first, limit 100) |
| POST | `/api/briefs` | Create brief from `{ prompt }` via Gemini; audit `create_brief` |
| GET | `/api/briefs/[id]` | Brief + its artifacts |
| DELETE | `/api/briefs/[id]` | Delete brief and its condensed/recommendation artifacts; audit `delete_brief` |
| POST | `/api/briefs/[id]/condense` | Condense via DeepSeek→Gemini; insert `condensed_brief` artifact; audit `condense_brief` |

### Artifacts (variants, draft edits)

| Method | Path | Purpose |
|---|---|---|
| PATCH | `/api/artifacts/[id]` | Save edited outreach draft (`to`, `cc`, `subject`, `body`); audit `update_outreach_draft` |
| POST | `/api/artifacts/[id]/accept` | Mark `approved`; delete other variants in the same group; audit `accept_variant` |
| POST | `/api/artifacts/[id]/reject` | Mark `rejected`; audit `reject_variant` |

**Variant grouping:**
- `condensed_brief` and `recommendation` are grouped by `brief_id`.
- `research` is grouped by competitor name (trimmed, lowercased) or title fallback.

### Agents

| Method | Path | Purpose |
|---|---|---|
| POST | `/api/agents/recommend` | `{ briefId }` → recommendations (DeepSeek→Gemini); audit `recommend_actions` |
| POST | `/api/agents/outreach` | `{ briefId, to, recipientName?, notes? }` → outreach draft (Gemini); audit `draft_outreach` |
| POST | `/api/agents/research` | `{ competitor, focus?, briefId? }` → Tavily + Gemini doc; audit `run_competitor_research` |

### Research list

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/research` | List research artifacts for the user |

### Approvals

| Method | Path | Purpose |
|---|---|---|
| GET | `/api/approvals` | List artifacts with `requires_approval = true` (drafts first) |
| POST | `/api/approvals/[id]/approve` | Atomically claim draft, append signature, send via Titan, store sent metadata; audits `approve_and_send`, `outreach_sent` (or `outreach_send_failed`) |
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
| `/` | Server page | Dashboard with Suspense-wrapped GA4 card |
| `/analytics` | Server page | Connect/disconnect GA4, KPI cards, channel table |
| `/briefs` | Client page | Create + list |
| `/briefs/[id]` | Client page | Details, variant sections (recommendations, condensed), outreach form + cards |
| `/approvals` | Client page | Email test, editable drafts, confirm dialog, sent metadata |
| `/research` | Client page | Research form, documents, variant controls, Markdown export |
| `/brand-voice` | Client page | Brand voice editor + reset |
| `/audit` | Server page | Last 200 audit events |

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
- **Brand soft** `#E6F2EF` — active pill background
- **Accent** `#9C3F1E` — terracotta (unsaved indicator)
- **Border strong** `#7F7769` — interactive borders (≥ 3:1 non-text contrast)
- **Danger / success / warning** tints for badges and alerts

### Component layer

`.pal-card`, `.pal-card-muted`, `.pal-glass-header`, `.pal-glass-strong`, `.pal-glass-control`, `.pal-drawer`, `.pal-input`, `.pal-btn-primary`, `.pal-btn-secondary`, `.pal-btn-compact`, `.pal-link`, `.pal-eyebrow`, `.pal-muted`, `.pal-mark`, `.pal-badge-draft/approved/rejected`, `.pal-focus`, `.pal-squircle`, `.pal-skeleton`, `.pal-toast`, `.pal-live-dot`, `.pal-page-enter`, `.pal-enter`.

**Frosted glass** uses `backdrop-filter: blur(...) saturate(...)` with explicit fallbacks (opaque surfaces) for `prefers-reduced-transparency`, `prefers-contrast: more`, `forced-colors: active`, and browsers without `backdrop-filter`.

**Squircle corners** use progressive enhancement: `border-radius` everywhere, `corner-shape: squircle` where supported. Browsers without support fall back to standard rounded corners with no layout or focus impact.

### Motion

`motion` powers:

- Shared-layout active pill on the desktop nav
- Slide-in/out mobile drawer with `AnimatePresence`
- List enter/exit for variant cards and research documents (including `mode="popLayout"` for variant deletion)
- Copy icon swap, send dialog, toast
- Count-up for dashboard and analytics numbers
- Page transitions via `app/template.tsx`

`MotionConfig reducedMotion="user"` plus explicit `useReducedMotion()` checks ensure animations are disabled when the OS setting is on. CSS also has a `@media (prefers-reduced-motion: reduce)` block that zeroes out animations and transitions.

### Accessibility (WCAG 2.2 AA target)

- **Skip link** at the top of `app/(app)/layout.tsx` jumps to `#main`.
- **Focus rings** — visible `pal-focus` ring (2px paper gap + 4px pine ring) on every interactive control.
- **Live regions** — `StatusLive` announces async results/errors via `role="status" aria-live="polite"`, and renders an animated visible toast bottom-right.
- **Nav** — `aria-current="page"` on the active item; Radix Dialog traps focus in the mobile drawer and returns focus on close; drawer trigger has `aria-expanded`.
- **Tables** — `caption` (sr-only), `scope="col"` on headers, `role="region"` + `tabIndex={0}` on scrollable wrappers, `aria-label` naming the region.
- **Forms** — every field has a `<label>`, errors are `aria-describedby`-linked, `aria-invalid` set on failure, `aria-busy` on submit.
- **Touch targets** — buttons and compact actions meet the 24×24px minimum; mobile drawer items are 44px.
- **Focus management** — accepting a variant removes siblings; focus is restored to the surviving card (`id` + `tabIndex={-1}` + `element.focus()`).
- **Contrast** — text and interactive borders meet WCAG 2.2 AA against the effective light frosted surface.
- **Scroll to top** — bottom-left, 44px on mobile, visible focus, returns focus to `#main` on activation, respects reduced motion, hidden in print.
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
6. Confirm `DATABASE_URL` / `DATABASE_URL_UNPOOLED` point at the Neon branch that has the tables. For a demo, the dev branch is fine; for production, create a dedicated Neon branch and run `npm run db:push` against it.
7. Deploy. Redeploy after adding or changing env vars.
8. Verify:
   - Sign in → `/` loads
   - `/analytics` → Connect GA4 → data appears; `/audit` shows `connect_ga4`
   - `/briefs` → create → condense → recommend → draft outreach
   - `/approvals` → Send test email → Approve & send → email arrives
   - `/research` → run → accept one variant → only same-competitor siblings removed
   - `/brand-voice` → save → persists
   - Mobile width 375px: hamburger nav, drawer, no horizontal overflow, tables scroll inside cards
   - `https://<project>.vercel.app/.env.local` returns 404

### Operational notes

- **Vercel function duration:** add `export const maxDuration = 60` to agent routes, brief create, condense, and approve; `30` to email test, dashboard, and analytics. Without this, long Tavily + Gemini runs and SMTP sends can hit the default 10s limit and return 504.
- **Titan SMTP from Vercel:** if port 465 is blocked or auth fails, try 587. If outbound SMTP is blocked on your plan, use **Copy email** as a demo fallback and route sending through an email API later.
- **Google OAuth Testing mode:** refresh tokens expire after 7 days. Reconnect once on `/analytics` before any demo more than a week after connecting.
- **Fonts on build:** if `next/font/google` fails to fetch during a Vercel build, retry; persistent failures can switch to a local font.
- **Turbopack production build:** if Turbopack produces a production-only error, use `npm run build:webpack` (`next build --webpack`) as a fallback.

---

## How this was built — decisions & trade-offs

### 1. From prototype to platform
The project began as a single-file HTML page that called OpenRouter with a mode selector and no backend. It was rebuilt from the ground up as a Next.js + Neon + Drizzle + AI SDK application because the original prototype could not support: structured briefs, persistent artifacts, a real GA4 connection, human approval, or an audit trail.

### 2. Single-user by design
Palisson Agent is for one owner. That removed the entire multi-user layer (signup, RBAC, tenant isolation, delegation) and let the team focus on:
- Getting GA4 and LLM grounding right
- Making approval and audit airtight
- Shipping a working MVP fast

The database schema and API paths are still user-scoped (`user_id = 'palisson'`), so multi-user can be added later without breaking changes.

### 3. Human-in-the-loop for irreversible actions
Sending email, publishing content, or changing budget cannot be undone. The policy engine (`lib/policy.ts`) classifies these actions as requiring human approval, independent of what the model says. The Outreach agent always sets `requires_approval = true`, and the Approvals page is the only path to sending.

### 4. Chokepoint over configuration
`lib/ga4/client.ts` is the only place in the codebase that talks to Google Analytics. It allowlists RPC methods and pins the property ID server-side. This is a deliberate simplicity-over-flexibility trade: it makes the blast radius of any future bug bounded.

### 5. Read-only OAuth scope
Only `analytics.readonly` is requested. The app can read reports; it cannot change configuration or data even if a token leaked.

### 6. Structured brand voice in the database, not in a prompt
The brand voice was originally a single env string (`BRAND_VOICE`). It was promoted to a `brand_voice` table with a dedicated editor (`/brand-voice`) because:
- Tone attributes, banned phrases, and proof points are real data the studio will tune over time.
- Every agent should read the same source.
- Resetting to defaults should be one action.

### 7. Deterministic fallback across providers
`lib/llm.ts` wraps `generateObject` with a DeepSeek→Gemini fallback. DeepSeek's pay-as-you-go balance can hit zero between runs; when it does, condense and recommend silently fall back to Gemini and the audit log records `metadata.model = "fallback"`.

### 8. Variants with a single winner
Condense, recommend, and research can be run multiple times. Each run creates a variant. Accepting one removes the others in the same group:
- `condensed_brief` / `recommendation` → grouped by `brief_id`
- `research` → grouped by competitor (case-insensitive)
This lets the owner compare attempts and keep one, without accumulating unreviewed artifacts.

### 9. Editable drafts before sending
The Outreach agent produces a draft; the owner can edit `To`, `CC`, `Subject`, and `Message` on `/approvals`, save the draft without sending, and only then confirm the send. The `approve_and_send` audit row is written before the SMTP call, so an interrupted send still leaves a record of intent.

### 10. Atomic send claim
`/api/approvals/[id]/approve` transitions the artifact from `draft` to `sending` in a single `UPDATE ... WHERE status = 'draft'`. If the update hits zero rows (concurrent request, or the draft was already sent), the request returns 409. This prevents double-sends from accidental double clicks.

### 11. Design system as a single source of truth
All colours, radii, glass effects, buttons, inputs, and badges live in `app/globals.css` as `.pal-*` classes. Pages compose these classes instead of repeating Tailwind strings, which made the frosted-glass + squircle rebrand a small, mechanical change rather than a page-by-page rewrite.

### 12. Progressive enhancement for modern CSS
- `corner-shape: squircle` is applied alongside `border-radius`. Browsers that support it render true squircles; browsers that don't keep standard rounded corners.
- `backdrop-filter` is layered under `@supports not` and `prefers-reduced-transparency` fallbacks, so the app remains usable and legible on any browser or OS setting.

---

## Troubleshooting

### "Styling is broken — everything is Times New Roman and unstyled"
**Cause:** `postcss.config.mjs` is missing (or not configured for Tailwind v4), so Tailwind utilities and Preflight do not compile while custom `.pal-*` rules still pass through.
**Fix:** ensure `postcss.config.mjs` exists at the repo root:

```js
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};
export default config;
```

Ensure `app/globals.css` starts with `@import "tailwindcss";`. Then delete `.next` and restart `npm run dev`.

### `Cannot find module '@tailwindcss/postcss'`
**Cause:** Tailwind v4 plugin not installed.
**Fix:**

```cmd
npm install -D tailwindcss @tailwindcss/postcss
rmdir /s /q .next
npm run dev
```

### `error: unknown command 'push'` from `drizzle-kit`
**Cause:** the local `drizzle-kit` is older than v0.21.0 (or shadowed by a stale global install).
**Fix:**

```cmd
npm install -D drizzle-kit@latest
npx drizzle-kit --version   # must be >= 0.21.0
npm run db:push
```

### `Either connection "url" or "host", "database" are required`
**Cause:** `drizzle-kit` does not automatically load `.env.local`.
**Fix:** ensure `drizzle.config.ts` loads it:

```ts
import { loadEnvConfig } from '@next/env';
import { defineConfig } from 'drizzle-kit';

loadEnvConfig(process.cwd());

const url = process.env.DATABASE_URL_UNPOOLED ?? process.env.DATABASE_URL;
if (!url) throw new Error('DATABASE_URL / DATABASE_URL_UNPOOLED missing in .env.local');

export default defineConfig({
  schema: './lib/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  dbCredentials: { url },
});
```

### `The incoming JSON object does not contain a client_email field`
**Cause:** `BetaAnalyticsDataClient` received `credentials: { access_token }`. That option expects a service account JSON, not a user OAuth token.
**Fix:** wrap the token in `OAuth2Client` and pass it via `authClient`:

```ts
const authClient = new OAuth2Client();
authClient.setCredentials({ access_token: accessToken });
const client = new BetaAnalyticsDataClient({ authClient });
```

(If your version of the library rejects `authClient` in the constructor type, `as any` is used at the call site; `auth: GoogleAuth` is the alternative but requires a `GoogleAuth` instance, not `OAuth2Client`.)

### `this.auth.getClient is not a function`
**Cause:** `OAuth2Client` was passed as `auth`. The `auth` option expects `GoogleAuth` (which has `getClient()`), not `OAuth2Client`.
**Fix:** use `authClient` as above.

### `Access blocked: Palisson agent has not completed the Google verification process`
**Cause:** the OAuth consent screen is in Testing mode and the signed-in Google account is not on the Test users list.
**Fix:** Google Auth Platform → Audience → Test users → add the Google account that owns the GA4 property. Wait 1–2 minutes.

### `redirect_uri_mismatch` or OAuth bounces to `localhost:3000` on Vercel
**Cause:** `GOOGLE_REDIRECT_URI` and the Vercel app origin don't match the Google Cloud redirect URI exactly, or `APP_BASE_URL` / `NEXT_PUBLIC_BASE_URL` is not set on Vercel.
**Fix:**
- Add `https://<your-project>.vercel.app/api/auth/google/callback` to the Google Cloud OAuth client (no trailing slash).
- Set `APP_BASE_URL` to `https://<your-project>.vercel.app` in Vercel and redeploy.
- Wait a few minutes for Google to propagate.

### `Insufficient Balance` from DeepSeek
**Cause:** DeepSeek is pay-as-you-go; a valid key with no credit returns 402.
**Fix:** either top up DeepSeek, or rely on the automatic fallback in `lib/llm.ts` (condense and recommend fall back to Gemini). Check `/audit` for `metadata.model = "fallback"`.

### `Invalid login: 535 5.7.8 Error: authentication failed` from Titan
**Cause:** Titan blocked third-party SMTP auth. This is a mailbox setting, not an app bug.
**Fix:**
- In Titan Webmail → Settings → enable "Titan on other apps" / IMAP & SMTP access.
- If 2FA is on, create an app password; or turn 2FA off for SMTP to work.
- Use the full email address as `TITAN_SMTP_USER`.
- Try `smtp0101.titan.email` if `smtp.titan.email` returns 535 (EU-hosted mailboxes).
- Try port 587 (STARTTLS) if 465 is blocked.
- Restart `npm run dev` after editing `.env.local`.

### `Research failed` with no details
**Cause:** the route's catch block previously returned only `e.message` (`Failed query: select ...`), hiding the PostgreSQL cause inside `e.cause`.
**Fix:** the updated research routes log `e.cause?.message`, `code`, `detail`, `hint` and surface them in development. Check the terminal for `GET /api/research failed:` and the browser alert for the real message.

### `Route segment config "dynamic" is not compatible with nextConfig.cacheComponents`
**Cause:** Next.js 16 enables Cache Components by default, which conflicts with `export const dynamic = 'force-dynamic'` on pages.
**Fix:** remove `cacheComponents: true` from `next.config.ts` (for the MVP) or migrate pages to Cache Components with `<Suspense>` and `connection()`.

### `The "middleware" file convention is deprecated. Please use "proxy" instead.`
**Cause:** Next.js 16 renamed the file convention.
**Fix:** rename `middleware.ts` → `proxy.ts` and the exported function `middleware` → `proxy`. Or run:

```cmd
npx @next/codemod@canary middleware-to-proxy .
```

### OAuth callback errors after adding the disconnect route
`/api/auth/google/disconnect` is intentionally outside `/api/auth/google`'s public prefix? No — it is **not** public: `PUBLIC_PREFIXES` includes `/api/auth`, so disconnect is accessible without a session cookie check in `proxy.ts`. Since the app is single-user and the UI is behind sign-in, this is acceptable for MVP, but if you want to harden it later, add a session check inside the disconnect route handler itself.

---

## Roadmap & known gaps

### Known gaps in the current MVP

- **No automated tests or CI.** No unit, integration, or end-to-end test suite is in place.
- **Audit log is append-only by convention only.** No DB role, trigger, or hash chain prevents modification.
- **Login rate limiting is in-memory.** Not distributed across serverless instances.
- **CSP uses `'unsafe-inline'`.** Required by Next.js hydration in this MVP; a nonce-based CSP via `proxy.ts` is the future hardening step.
- **Outreach has no unsubscribe / POPIA opt-out footer.** Required before sending to real prospects at scale.
- **API error messages can include provider details.** Sanitize before public deployment.
- **Google OAuth is in Testing mode.** Refresh tokens expire weekly until the app is published (which adds an "unverified app" warning).
- **Titan SMTP may need mailbox settings to work.** See troubleshooting.
- **Turbopack production builds occasionally fail with a `.nft.json` trace error.** `npm run build:webpack` is the fallback.

### Planned improvements

- **Evaluation harness** — a small Marketing-Bench-style suite scoring factuality, consistency, coherence, structure, and brand-voice adherence on each agent flow.
- **Persistent per-competitor research timeline** — scheduled re-runs and change detection.
- **CRM / email-provider integrations** — HubSpot, Gmail, Outlook, or an email API if Titan SMTP is blocked from Vercel.
- **Unsubscribe + suppression list** for outreach.
- **Date-range picker on `/analytics`** and additional GA4 reports.
- **Brief editing** UI (currently create + delete only).
- **PDF / DOCX export** for research documents in addition to Markdown.
- **Dark mode** with the same WCAG contrast guarantees.
- **Structured logging** (e.g. Sentry) and route-level `error.tsx` / `loading.tsx` polish.
- **Distributed rate limiting** (Upstash Redis or Vercel KV) for login and AI endpoints.
- **Nonce-based CSP** with `proxy.ts`.

---

## Author

Built for **Palisson Tech & Media** — an independent web studio based remotely in South Africa. Every project runs through the studio from first conversation to launch: design, front-end, and the technical foundations underneath. The same team designs it, builds it, and stays on it.
