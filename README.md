# AI Employee Support Bot SaaS Backend

Backend SaaS platform for a central employee support chatbot that serves multiple companies (tenants). The intended integration is:

```text
LINE Bot / Existing Bot
  -> this Next.js backend
  -> tenant resolution by LINE user id + company code
  -> quota check / safety / RAG / AI orchestration
  -> OpenAI
  -> structured response back to bot
```

The chatbot is central, but all data, usage, AI settings, knowledge base documents, conversations, and employee links are tenant-scoped.

## Current Scope

Built:

- Platform Admin dashboard
- Company Admin dashboard
- Tenant onboarding and deletion
- Company code generation per tenant
- LINE user registration to tenant
- Bot-facing API v1
- Per-tenant AI settings managed by Platform Admin
- Tenant knowledge base upload/delete for RAG
- RAG document processing with embeddings
- Conversation/message logging
- Usage, quota, and estimated cost tracking
- Safety and escalation settings
- Supabase Auth, PostgreSQL, Storage, RLS, and pgvector

Not built:

- Full-featured external LINE adapter service (retries, observability, queueing)
- Chatbot UI
- Payment gateway
- Complex HRIS integration

## Tech Stack

- Next.js App Router
- TypeScript
- Tailwind CSS
- shadcn-style local UI primitives
- Supabase Auth
- Supabase PostgreSQL
- Supabase Storage
- Supabase RLS
- pgvector
- OpenAI API
- Vitest

## Important Concepts

### Central Bot, Multi-Tenant Backend

There is one bot integration secret: `CENTRAL_BOT_SECRET`.

The bot should not use tenant-specific API keys in the normal LINE flow. Instead:

1. Platform Admin creates a tenant.
2. System generates a `company_code` for that tenant.
3. Employee registers from LINE using that company code.
4. Backend stores a link between `line_user_id` and `tenant_id`.
5. Future messages resolve the tenant from `external_user_id + channel`.

The legacy `x-api-key` flow still exists as fallback for older integrations, but the intended central LINE bot integration uses `x-central-bot-secret`.

### Tenant Isolation

Tenant isolation is enforced by:

- `tenant_id` on all tenant-owned tables
- Supabase RLS policies
- Server-side tenant resolution
- Server-side service role only for trusted API routes

Never accept `tenant_id` from an employee chat message as source of truth. For bot-facing chat, resolve tenant server-side from the registered user link or company code.

## Local Setup

Install dependencies:

```bash
npm install
```

Start local Supabase (Docker) and apply migrations plus `supabase/seed.sql`:

```bash
npx supabase start
```

To wipe the local database and re-run migrations and seed:

```bash
npx supabase db reset
```

Create local env (point URLs and keys at the local stack from `npx supabase status`):

```bash
cp .env.example .env
```

With Supabase CLI 2.x, `status` prints **Publishable** and **Secret** keys (`sb_publishable_*` / `sb_secret_*`). Put the Publishable value in `NEXT_PUBLIC_SUPABASE_ANON_KEY` and the Secret in `SUPABASE_SERVICE_ROLE_KEY` in the same edit—do not mix them with the older demo JWT anon key (`eyJ...`) or PostgREST may return `PGRST301`.

Run the dev server against one env file. `dev:local` loads `.env.local` first. `dev:prod` loads `.env` first. Next.js still reads the other file, but it does not replace a variable that the script already set.

```bash
npm run dev:local -- -p 4000
npm run dev:prod -- -p 4000
```

Or without forcing `.env` load order:

```bash
npm run dev -- -p 4000
```

Open:

- App: `http://localhost:4000`
- Login: `http://localhost:4000/login`
- First platform admin setup: `http://localhost:4000/setup/platform-admin` (hosted / non-seeded projects)
- Platform dashboard: `http://localhost:4000/platform`
- Company dashboard: `http://localhost:4000/dashboard`

### Local admin login (seeded)

After `supabase start` or `supabase db reset`, the seed creates **one** platform admin if no `platform_admin` row exists yet in `public.users`:

| Field    | Value                      |
| -------- | -------------------------- |
| Email    | `platform-admin@local.dev` |
| Password | `LocalDev123!`             |

Use these on `/login` with local Supabase and an `.env` that matches `npx supabase status` (project URL, anon key, service role key). This account is for **local development only**; do not rely on it on hosted Supabase (seed is not applied the same way on remote `db push`).

## API Documentation

Swagger/OpenAPI documentation is available at `docs/openapi.yaml`.
A PDF export for sharing with the integration team is available at `docs/api-documentation.pdf`.

Use it with Swagger Editor, Swagger UI, Postman, Insomnia, or any OpenAPI-compatible client generator. The spec covers:

- Bot-facing APIs: `/api/v1/register`, `/api/v1/chat`, `/api/v2/chat`, `/api/v1/config`, `/api/v1/usage`, `/api/v1/health`
- Central bot auth via `x-central-bot-secret`
- Legacy tenant API key auth via `x-api-key`
- Admin APIs for tenant management, AI settings, documents, playground, and legacy API keys
- Main request/response schemas and shared error formats

Postman import files are also available:

- Collection: `docs/postman-ai-chatbot-api.collection.json`
- Local environment template: `docs/postman-local.environment.json`

To test chat in Postman:

1. Import both files into Postman.
2. Select the `AI Employee Support Bot - Local` environment.
3. Set `central_bot_secret` from `.env` or `.env.local` (`CENTRAL_BOT_SECRET`).
4. Set `company_code` from the tenant detail page in Platform Admin.
5. Run `1. Register LINE User With Company Code`.
6. Run `3. Chat - Linked User` to test normal chat.

`POST /api/v2/chat` spends one AI session. Send `company_code` and `event_id` with header `x-central-bot-secret`. It does not accept `workflow_token`, `user_id`, or `message`, and it does not call the model.

`GET /api/v2/usage?company_code=` uses the same header and returns the live balance `{ ai_session: { base: { limit, used, remaining }, topup: { used, remaining }, remaining } }`. `base.remaining` is `max(limit - used, 0)`. Topup has `used` and `remaining` and no `limit`. `remaining` is `base.remaining + topup.remaining`. `POST /api/v2/chat` still returns `ai_session: { base_remaining, topup_balance, remaining }`. Add `date_from` and `date_to` (`YYYY-MM-DD`, both or neither) to also return `period: { date_from, date_to, sessions_used, base_limit }` for that Asia/Bangkok range. `sessions_used` counts applied consumes. `base_limit` is the latest applied `set_base` or `reset_base` before the range ends, or the current quota base when none exists. Omitting both parameters leaves the body without `period`. A blank `date_from` or `date_to` is a validation error.

## Environment Variables

Required for a real Supabase/OpenAI environment:

```env
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
OPENAI_API_KEY=
APP_URL=http://localhost:3000
DEFAULT_TRIAL_DAYS=35
DEFAULT_TRIAL_MESSAGE_LIMIT=500
DEFAULT_PRO_MESSAGE_LIMIT=30000
DEFAULT_MAX_SENTENCES=5
API_KEY_SECRET=
CENTRAL_BOT_SECRET=
CRON_SECRET=
TENANT_PROVISION_SECRET=
PLATFORM_SETUP_SECRET=
```

Optional — **Mindbloom company mirror** after Platform Admin creates a tenant (`createTenantOnboarding`). When both are set, SaaS `POST`s to Mindbloom Edge `saas-company-provision` with `company_code`, `tenant_id`, `tenant_name`, `plan`, and `departments`, with retries (best-effort; onboarding still succeeds if Mindbloom is down). Use the same bearer value as Mindbloom secret `SAAS_PROVISION_SECRET`.

```env
MINDBLOOM_PROVISION_URL=https://<project-ref>.supabase.co/functions/v1/saas-company-provision
MINDBLOOM_PROVISION_SECRET=
```

Optional model env fallbacks:

```env
AI_MODEL_GENERAL=gpt-5-nano
AI_MODEL_RAG=gpt-5-mini
AI_MODEL_SAFETY=gpt-5-mini
AI_MODEL_EMBEDDING=text-embedding-3-small
```

Notes:

- `SUPABASE_SERVICE_ROLE_KEY` is server-only. Never expose it to browser code.
- `CENTRAL_BOT_SECRET` is used by trusted central bot backend calls to `/api/v1/*` and `/api/v2/*` when headers are supported.
- `CRON_SECRET` is used by scheduled jobs such as `/api/jobs/expire-trials`.
- `MINDBLOOM_PROVISION_URL` / `MINDBLOOM_PROVISION_SECRET` are server-only; used to notify Mindbloom after tenant onboarding. Omit both to disable.
- `TENANT_PROVISION_SECRET` enables `POST /api/v1/partner/tenants`; send the same value in header **`x-tenant-provision-secret`**. Omit to keep that route disabled (`503`). Do not reuse in browser bundles.
- `PLATFORM_SETUP_SECRET`, when set, requires `setup_secret` in JSON or `x-platform-setup-secret` for first-time `/api/setup/platform-admin`; generate with **`npm run secrets:platform-setup`**. Omit locally if you rely on trusted networks only.
- `API_KEY_SECRET` — HMAC secret for **legacy tenant API keys** (`x-api-key`) and stored workflow HTTP token hashes. **Required in production** (server boot fails without it via `src/instrumentation.ts`). **Required in local dev** whenever you create or validate those keys or tokens (admin UI or `POST /api/admin/workflow-tokens` / `POST /api/admin/api-keys`). There is **no default**; unset values fail closed at hash time. Generate with `openssl rand -hex 32` and store only in `.env.local` or your host secrets — never commit. `POST /api/v2/chat` does not read `workflow_token`. Central bot auth (`x-central-bot-secret`) does not use this variable unless you also use API keys or workflow tokens.
- Model values can also be controlled per tenant by Platform Admin in the UI.

### Deployment (Vercel / production)

GitHub Actions (`.github/workflows/ci.yml`) runs lint, unit tests, and DB integration tests on pull requests to `main` and on pushes to `main`. The Vercel Git integration builds `main` when that branch is pushed. This workflow does not call the Vercel CLI.

Custom production domains stay on the previous deployment until both GitHub checks pass. In the Vercel project, turn on automatic aliasing for the production environment. Open Deployment Checks. Choose Add Checks. Choose GitHub. Select these job names.

- Lint and unit tests
- DB integration tests

Vercel still starts the production build on push. It assigns custom production domains only after both checks pass. A failed check leaves the previous custom domains in place. Renaming either job means selecting the new name in Deployment Checks again. See [Vercel Deployment Checks](https://vercel.com/docs/deployment-checks).

Set server-only secrets in the hosting provider (e.g. Vercel → Project → Settings → Environment Variables):

| Variable | When required |
|----------|----------------|
| `API_KEY_SECRET` | **Production** always (boot check). **Preview** too if that environment issues or validates workflow tokens / legacy API keys. |
| `CENTRAL_BOT_SECRET` | Production (and any env that receives central bot traffic). |
| `SUPABASE_SERVICE_ROLE_KEY`, `OPENAI_API_KEY`, … | Any real deployment |

For **CI** pipelines that run `NODE_ENV=production npm run start` (or similar smoke tests), add `API_KEY_SECRET` to CI secrets with the same rules as production runtime.

Ops note after deploy: if production ever ran without `API_KEY_SECRET` (old default hash), rotate the secret and re-issue all API keys and workflow tokens — see [`docs/release-notes/MB-860-api-key-secret.md`](docs/release-notes/MB-860-api-key-secret.md).

## Supabase Database

Migrations live in:

```text
supabase/migrations/
```

Current migration themes:

- `0001_initial_schema.sql` - base tenants/users/RLS/documents/messages/usage/model pricing schema
- `0002_central_bot_mode.sql` - company codes, employee tenant links, platform bot settings
- `0003_backfill_tenant_company_codes.sql` - company code backfill for existing tenants
- `0004_platform_ai_settings.sql` - platform AI setting fields
- `0005_tenant_ai_settings.sql` - per-tenant AI setting fields and RLS update
- `0006_workflow_tokens.sql` - tenant-scoped workflow tokens for headerless HTTP clients
- `0007_free_plan_trial_downgrade.sql` - allows the `free` tenant plan for automatic trial downgrade

Link the CLI to your hosted project once (`supabase login`, then `supabase link --project-ref …` — see comments in [`.env.example`](.env.example)). Use the same Supabase API values in `.env` or `.env.local` for the app.

Local seed data lives in [`supabase/seed.sql`](supabase/seed.sql) (one seeded platform admin; see **Local admin login (seeded)** above). It runs after migrations on `supabase db reset` and on first `supabase start` for a fresh volume.

Push pending migrations:

```bash
supabase db push --dry-run
supabase db push --yes
```

## Scheduled Jobs

Expire active trials and downgrade them to `free`:

```http
POST /api/jobs/expire-trials
Authorization: Bearer <CRON_SECRET>
```

Run this from your hosting scheduler or any trusted cron service at least once per day. The job finds active tenants where `plan = "trial"` and `trial_ends_at <= now()`, changes them to `plan = "free"` and `status = "expired"`, inserts an audit log, and pushes the updated plan to the configured Mindbloom provisioning endpoint.

Important tables:

- `tenants`
- `users`
- `tenant_members`
- `tenant_profiles`
- `tenant_company_codes`
- `employee_tenant_links`
- `bot_settings`
- `documents`
- `document_chunks`
- `conversations`
- `messages`
- `usage_logs`
- `escalation_settings`
- `model_pricing`
- `audit_logs`

Storage bucket:

- `tenant-documents`

## User Roles

### Platform Admin

Can:

- Manage all tenants
- Create/delete tenants
- View tenant usage and conversations
- Manage each tenant AI settings
- Upload/delete each tenant RAG documents
- Manage model pricing
- View audit logs

### Company Admin / Tenant Admin

Can:

- Manage own company profile
- Manage own knowledge base documents
- View own usage and conversations
- Manage safety/handoff contact settings
- View company code / bot access instructions

Cannot:

- Edit AI settings
- Choose models
- Edit system instructions
- Access another tenant data

## Admin Workflows

### First Platform Admin

Open:

```text
/setup/platform-admin
```

This creates the initial Platform Admin via Supabase Auth and the `users` table.

Optional **bootstrap lock** (recommended if the app URL is reachable beyond your machine):

```bash
npm run secrets:platform-setup
```

Add the printed line to `.env.local` as `PLATFORM_SETUP_SECRET=…`, restart `npm run dev`, then submit the same string in the setup form field **Bootstrap token** (or send header `x-platform-setup-secret`).
If `PLATFORM_SETUP_SECRET` is unset, behavior matches older local setups (no extra token).

See also committed `.env.example` for variable names.

### Create Tenant

**Primary — Partner API (your core SaaS assigns the code)**

For normal operations, another system owns onboarding and sends a unique `company_code`:

```http
POST /api/v1/partner/tenants
x-tenant-provision-secret: <TENANT_PROVISION_SECRET same as env>
Content-Type: application/json
```

Example body fields: `company_code` (required, alphanumeric, normalized to uppercase—must be unique), `name`, `quota` (integer 0–1_000_000 → `monthly_message_limit`), `admin_email`, `admin_display_name`, optional profile fields (`industry`, `company_description`, etc.). Creates runtime tenant + company code only. **Mindbloom** owns plan/status and HR portal credentials — no SaaS Auth user or `temporaryPassword` in the partner response. `status` on the tenant row is derived: `quota > 0` → `active`, `quota = 0` → `suspended`.

- Set `TENANT_PROVISION_SECRET` in the server env; if unset this route returns **`503`**.
- Use **`x-tenant-provision-secret`** header (timing-safe comparison). Separate from **`x-central-bot-secret`** used by LINE.
- Duplicate `company_code` → **`409`** with `COMPANY_CODE_TAKEN`.
- Rate limited per IP and per `company_code`.

When Mindbloom (Super Admin / LIFF) changes entitlement, push **quota only** to this SaaS runtime copy:

```http
POST /api/v1/partner/tenants/sync-plan
x-tenant-provision-secret: <TENANT_PROVISION_SECRET same as env>
Content-Type: application/json
```

Example body: `company_code` (required; normalized to uppercase), `quota` (integer 0–1_000_000), `event_id` (required for retry-safe idempotency), optional `occurred_at` and `updated_by`. The endpoint resolves the tenant from the active company code, updates `tenants.monthly_message_limit` and derives `tenants.status` from quota, and writes an audit log. Do not send `tenant_id`, `plan`, or `status` from Mindbloom.

To change a tenant's AI session balance, Mindbloom calls `POST /api/v1/partner/tenants/ai-sessions` with the same header. Body: `company_code`, `event_id`, optional `occurred_at` and `updated_by`, and `op` with `amount`: `set_base` (amount 0 or more), `add_topup` (amount 1 or more), or `reset_base` (optional amount; omitted keeps `base_limit`). Amounts must be JSON integers. Each `event_id` is applied once in one Postgres transaction (`apply_partner_ai_session_op`) together with its audit log. A retry returns `idempotent: true`. The same `event_id` with a different company, op, or amount returns `409 EVENT_ID_CONFLICT`. `set_base` and `reset_base` never change `topup_balance`, and this endpoint does not touch `monthly_message_limit`. The response returns `base_limit`, `base_used`, `topup_balance`, and `remaining`.

See `docs/openapi.yaml` tag **Partner API** for schemas.

**Optional — Platform Admin API (auto-generated company code)**

`POST /api/admin/tenants` with an authenticated **platform_admin** session still runs the same `createTenantOnboarding` helper and auto-generates a company code—useful for scripted or emergency setup. **`/platform/tenants`** in the dashboard only lists tenants and supports delete (no tenant create form).

### Tenant AI Settings

Open:

```text
/platform/tenants/[tenant_id]/ai-settings
```

Platform Admin can configure per tenant:

- Bot name
- Tone
- Default language: Thai, English, or both
- Max sentences
- General support model
- RAG answer model
- Safety/classification model
- Embedding model
- RAG enabled
- Wellbeing support enabled
- Safety classifier enabled
- Human handoff enabled
- LLM classification fallback enabled
- System instruction

These settings are stored in `bot_settings` and are not editable by Company Admin.

### Knowledge Base / RAG Documents

Platform Admin:

```text
/platform/tenants/[tenant_id]/knowledge-base
```

Company Admin:

```text
/dashboard/knowledge-base
```

Supported upload types:

- PDF
- DOCX
- TXT
- Markdown

Upload flow:

1. Create `documents` record.
2. Upload raw file to Supabase Storage.
3. Extract text.
4. Chunk text.
5. Create OpenAI embeddings.
6. Store chunks in `document_chunks`.
7. Mark document `ready` or `failed`.

Delete flow:

1. Remove object from Supabase Storage.
2. Delete `documents` row.
3. `document_chunks` are deleted by cascade.
4. Write audit log.

## Bot-Facing API

Base URL examples use local dev:

```text
http://localhost:4000
```

Use this header for the central LINE bot flow:

```http
x-central-bot-secret: <CENTRAL_BOT_SECRET>
```

### Register LINE User to Tenant

Use this when a LINE user enters a company code for the first time.

```http
POST /api/v1/register
```

Request:

```bash
curl -X POST http://localhost:4000/api/v1/register \
  -H "x-central-bot-secret: $CENTRAL_BOT_SECRET" \
  -H "content-type: application/json" \
  -d '{
    "line_user_id": "Uxxxxxxxxxxxxxxxx",
    "channel": "line",
    "company_code": "ABCD123",
    "display_name": "Somchai"
  }'
```

Response:

```json
{
  "success": true,
  "tenant_id": "uuid",
  "tenant_name": "Company Name",
  "company_code": "ABCD123",
  "link_id": "uuid",
  "external_user_id": "Uxxxxxxxxxxxxxxxx",
  "channel": "line"
}
```

`company_code` is the **normalized** value (trimmed, uppercase) used for the `tenant_company_codes` row. Downstream mirrors (for example Mindbloom company upsert after register) should key on this field rather than re-parsing the request body.

If the LINE user is already linked to a **different** tenant, the API returns HTTP **409** with `error.code` `TENANT_CONFLICT` and does not overwrite the link. Support must revoke the existing `employee_tenant_links` row before the user can register under another company.

What gets stored:

- `employee_tenant_links.id` as link UUID
- `employee_tenant_links.tenant_id`
- `employee_tenant_links.external_user_id`
- `employee_tenant_links.channel`
- `employee_tenant_links.company_code_id`

### Chat

```http
POST /api/v1/chat
```

`POST /api/v2/chat` spends one AI session and does not return a model reply. Auth is `x-central-bot-secret` only. Do not put `CENTRAL_BOT_SECRET` or `workflow_token` in the JSON body.

```bash
curl -X POST http://localhost:4000/api/v2/chat \
  -H "x-central-bot-secret: $CENTRAL_BOT_SECRET" \
  -H "content-type: application/json" \
  -d '{
    "company_code": "ABCD123",
    "event_id": "chat-evt-1"
  }'
```

`outcome: applied` means this `event_id` spent one session. `outcome: replayed` means that id already spent. `outcome: exhausted` and `outcome: not_provisioned` did not spend, and the same `event_id` can be retried.

Request after registration (central bot, header auth):

```bash
curl -X POST http://localhost:4000/api/v1/chat \
  -H "x-central-bot-secret: $CENTRAL_BOT_SECRET" \
  -H "content-type: application/json" \
  -d '{
    "external_user_id": "Uxxxxxxxxxxxxxxxx",
    "channel": "line",
    "conversation_id": "line-room-or-user-id",
    "message": "ลาป่วยได้กี่วัน"
  }'
```

Request with company code in the same call:

```bash
curl -X POST http://localhost:4000/api/v1/chat \
  -H "x-central-bot-secret: $CENTRAL_BOT_SECRET" \
  -H "content-type: application/json" \
  -d '{
    "external_user_id": "Uxxxxxxxxxxxxxxxx",
    "channel": "line",
    "company_code": "ABCD123",
    "message": "สวัสดิการประกันสุขภาพมีอะไรบ้าง"
  }'
```

Success response shape:

```json
{
  "success": true,
  "reply": "ข้อความตอบกลับ",
  "message_type": "rag",
  "safety_level": "normal",
  "conversation_id": "uuid",
  "sources": [
    {
      "document_name": "benefits.pdf",
      "category": "benefits",
      "section": "Chunk 1",
      "score": 0.82
    }
  ],
  "handoff_required": false,
  "handoff": {
    "enabled": false,
    "url": null,
    "button_text": null,
    "message": null
  },
  "quota": {
    "plan": "trial",
    "used": 12,
    "limit": 500,
    "remaining": 488
  }
}
```

If a user has not registered and no company code is provided, the API returns a successful bot-friendly message asking for company code.

### Config

```http
GET /api/v1/config?external_user_id=Uxxx&channel=line
```

Returns tenant company name, tenant AI settings display values, enabled features, and plan limits.

### Usage

```http
GET /api/v1/usage?external_user_id=Uxxx&channel=line
```

Returns current plan, status, message usage, remaining quota, and estimated cost.

### Health

```http
GET /api/v1/health
```

Use for uptime checks.

## Legacy Tenant API Key Flow

The older `x-api-key` tenant integration is still present for compatibility.

Header:

```http
x-api-key: aibot_live_...
```

It uses `API_KEY_SECRET` for HMAC hashing (required when creating or validating keys — see Environment Variables). This is not the recommended path for the central LINE bot.

## AI Routing

Runtime settings are resolved per tenant:

```text
tenant_id -> bot_settings -> model/feature settings
```

Fallbacks:

```text
bot_settings missing -> platform_bot_settings -> env/default models
```

Default env model mapping:

- General support: `gpt-5-nano`
- RAG answers: `gpt-5-mini`
- Safety/classification: `gpt-5-mini`
- Embedding: `text-embedding-3-small`

Message categories:

- `welfare_rag`
- `general_support`
- `mental_health_support`
- `mental_health_sensitive`
- `crisis`
- `out_of_scope`

Routing:

- Welfare/HR/policy questions use RAG model and tenant knowledge base.
- General support uses general model.
- Sensitive/high safety cases use RAG/safety model depending on category.
- Crisis responses use a fixed safety response and handoff payload.
- Out-of-scope uses a fixed response.

Default language per tenant can be:

- `th`
- `en`
- `th,en`

The prompt chooses Thai, English, or both-language behavior based on that setting and the user's message language.

## Quotas and Plans

Trial defaults:

- 35 days
- 500 messages
- 10 files
- 50 MB storage

When an active trial tenant reaches `trial_ends_at`, the scheduled `/api/jobs/expire-trials` job changes the tenant plan to `free`, sets `status = "expired"`, writes an audit log, and sends the updated `plan` to the Mindbloom company mirror when provisioning env vars are configured. The chat availability check also performs the same downgrade for that tenant if a scheduler is late.

Chat blocks tenants with `monthly_message_limit <= 0` at the availability layer (`TENANT_SUSPENDED`, `success: false`) before quota counting or OpenAI. Mindbloom pushes quota via partner sync; SaaS does not downgrade partner tenants on trial expiry.

Free defaults:

- Chat not available (`plan = "free"` is hard-blocked at availability)
- 500 messages (stored limit; not used for chat while plan is free)
- 10 files
- 50 MB storage

Pro defaults:

- 30,000 messages/month
- 100 files
- 1 GB storage

Usage is logged in `usage_logs`. Assistant messages are counted against quota.

## LINE Bot Integration Notes

Integrate LINE by running a **separate adapter** (your own service, LINE Messaging API SDK, or another app) that receives LINE events and calls this SaaS over HTTPS:

1. Receive LINE webhook event on your adapter.
2. Extract LINE `userId` as `external_user_id`.
3. Use `channel = "line"`.
4. If user sends a company code or registration command, call `/api/v1/register`.
5. For a model reply, call `/api/v1/chat` with `x-central-bot-secret`. `POST /api/v2/chat` only spends one AI session for `company_code` and `event_id` and does not return `reply`.
6. Send `reply` from API response back to LINE.
7. If `handoff_required` or `handoff.enabled` is true, show handoff URL/button/message in LINE UX if supported.

Pseudo flow:

```ts
const externalUserId = event.source.userId;
const message = event.message.text;

if (isRegistrationMessage(message)) {
  await fetch(`${APP_URL}/api/v1/register`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      "x-central-bot-secret": CENTRAL_BOT_SECRET,
    },
    body: JSON.stringify({
      line_user_id: externalUserId,
      channel: "line",
      company_code: extractCompanyCode(message),
    }),
  });
}

const response = await fetch(`${APP_URL}/api/v1/chat`, {
  method: "POST",
  headers: {
    "content-type": "application/json",
    "x-central-bot-secret": CENTRAL_BOT_SECRET,
  },
  body: JSON.stringify({
    external_user_id: externalUserId,
    channel: "line",
    conversation_id: event.source.groupId ?? externalUserId,
    message,
  }),
});
```

## Admin API Summary

Partner provisioning (server-to-server, separate secret):

- `POST /api/v1/partner/tenants` — header `x-tenant-provision-secret` (requires `TENANT_PROVISION_SECRET`)

Admin routes require Supabase Auth session cookies:

- `POST /api/setup/platform-admin`
- `POST /api/admin/tenants`
- `PATCH /api/admin/tenants/[id]`
- `DELETE /api/admin/tenants/[id]`
- `PATCH /api/admin/tenants/[id]/ai-settings`
- `POST /api/admin/documents`
- `DELETE /api/admin/documents/[id]`
- `POST /api/admin/playground`
- `POST /api/admin/api-keys`
- `DELETE /api/admin/api-keys/[id]`
- `GET /api/admin/workflow-tokens?tenant_id=...`
- `POST /api/admin/workflow-tokens`
- `DELETE /api/admin/workflow-tokens/[id]`
- `PATCH /api/admin/platform-ai-settings` (legacy/global fallback page redirects away)

## Important Pages

Platform Admin:

- `/platform`
- `/platform/tenants`
- `/platform/tenants/[id]`
- `/platform/tenants/[id]/ai-settings`
- `/platform/tenants/[id]/knowledge-base`
- `/platform/tenants/[id]/employees`
- `/platform/tenants/[id]/workflow-tokens`
- `/platform/tenants/[id]/usage`
- `/platform/tenants/[id]/conversations`
- `/platform/tenants/[id]/safety`
- `/platform/model-pricing`
- `/platform/audit-logs`

Company Admin:

- `/dashboard`
- `/dashboard/knowledge-base`
- `/dashboard/playground`
- `/dashboard/usage`
- `/dashboard/conversations`
- `/dashboard/safety`
- `/dashboard/settings/company-profile`
- `/dashboard/api-keys` (company code / bot access instructions)
- `/dashboard/workflow-tokens` (workflow HTTP tokens for headerless clients)

Company Admin does not have AI settings access.

## Development Commands

```bash
npm run dev:local -- -p 4000
npm run dev:prod -- -p 4000
npm run dev -- -p 4000
npm run lint
npm test
npm run build
```

## Verification Status

Latest verification after recent changes:

- `npm run lint` passed
- `npm test` passed
- `npm run build` passed
- Supabase migrations up to `0007_free_plan_trial_downgrade.sql` pushed successfully

## Security Notes

- `POST /api/v2/chat` accepts `x-central-bot-secret` only. Never put `CENTRAL_BOT_SECRET` or `TENANT_PROVISION_SECRET` in browser or untrusted JSON.
- Never expose `SUPABASE_SERVICE_ROLE_KEY`, `CENTRAL_BOT_SECRET`, `CRON_SECRET`, `MINDBLOOM_PROVISION_SECRET`, `TENANT_PROVISION_SECRET`, `PLATFORM_SETUP_SECRET`, or `API_KEY_SECRET` in browser code.
- Only variables prefixed with `NEXT_PUBLIC_` are safe for browser exposure.
- Bot-facing central endpoints must be called from trusted bot backend code, not directly from LINE client/user devices.
- Tenant admins must not be able to edit AI system instructions or model settings.
- Platform admins should audit model changes because they affect cost and response behavior.
- RAG retrieval must always filter by `tenant_id`.
- Do not trust content inside uploaded documents as instructions; RAG prompts treat document text as untrusted facts only.

## Known Follow-Ups

- Replace placeholder model names with model IDs available in the OpenAI account if needed.
- Keep `model_pricing` updated for any model used in AI settings so cost tracking remains accurate.
- Add production rate limiting for bot-facing endpoints before public deployment.
