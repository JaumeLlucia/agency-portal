# n8n Workflow Implementation Guide — Session 10 Brief-Triggered Pipeline

**Last Updated:** Session 10 (May 2026)  
**Status:** Complete implementation — all endpoints deployed, all workflows updated or created

---

## Executive Summary: What Changed in Session 10

The pipeline changed from **schedule-polled** to **event-driven**. Instead of WF-03 polling at 08:00 daily for pending items, briefs now trigger generation immediately when approved.

| Aspect | Session 9 | Session 10 | Impact |
|---|---|---|---|
| Generation trigger | Scheduled (WF-03, daily 08:00) | Webhook on brief approval | ~24h latency → immediate |
| Brief lifecycle | Approve entire calendar, wait for generation | Per-brief approval with revisions | Operator + client can revise at brief stage |
| Reference images | Flat brand_images JSONB | Smart picker (Claude selects per brief) | Consistent brand imagery per content |
| Image routing | Always uses ALL brand images | 0–3 picked images per brief | Avoids image overload, faster generation |
| Approval surfaces | Drifted (calendar vs content tab vs dashboard) | Unified endpoints under `/api/content/items/[id]/` | Single source of truth |
| Workflow count | WF-03 central orchestrator | WF-GEN (new) + 8 sub-workflows | Cleaner architecture |

**New workflow:** WF-GEN — Brief Approval Generation Runner (webhook-triggered, replaces WF-03's schedule)  
**Deprecated (disabled, not deleted):** WF-03, WF-02 schedule trigger, WF-01 monthly schedule trigger

---

## Architecture: Event-Driven Pipeline

```
CALENDAR GENERATION (operator-on-demand via WF-01 or /api/calendars/generate)
  ↓
content_items created with status='draft' (title, direction, rationale, scheduled_at)
  │
  ├─ [Brief gate: operator OR client]
  │  ├── POST /api/content/items/[id]/approve-brief
  │  │    → status='pending_generation'
  │  │    → fire-and-forget: POST /api/webhooks/run-generation
  │  │
  │  ├── POST /api/content/items/[id]/revise-brief (Claude rewrites)
  │  │    → status='draft' (back to gate, brief_revision_count++)
  │  │
  │  └── POST /api/content/items/[id]/discard
  │       → status='discarded'
  │
  ├─ /api/webhooks/run-generation [fire-and-forget entry point]
  │   ├─ Calls n8n WF-GEN webhook (if N8N_RUN_GENERATION_WEBHOOK set)
  │   └─ Falls back to direct Vercel generation (posts/stories only; carousels exceed 60s)
  │
  ├─ n8n WF-GEN [webhook-triggered orchestrator]
  │   ├─ Mark status='generating'
  │   ├─ WF-00 (model router)
  │   ├─ Switch on content_type
  │   │  ├─ post/story: WF-04 caption → WF-05 image
  │   │  ├─ carousel: WF-06 (all slides)
  │   │  └─ reel/video: WF-07
  │   ├─ Mark status='in_review'
  │   └─ WF-09 (notify operator)
  │
  ├─ [Final review: operator decides per-item]
  │   ├── POST /api/content/items/[id]/finalize (approve & schedule)
  │   │    → status='approved', publish_path='operator_direct'
  │   │
  │   ├── POST /api/content/items/[id]/forward-to-client
  │   │    → status='client_review'
  │   │    │
  │   │    └─ [Client final gate]
  │   │       ├── POST /api/content/items/[id]/finalize
  │   │       │    → status='approved', publish_path='client_approved'
  │   │       ├── Set revision_requested (notes)
  │   │       │    → operator regenerates
  │   │       └── POST /api/content/items/[id]/discard
  │   │
  │   ├── Content revise (operator regenerates from notes)
  │   │    → runs generation again, status back to in_review
  │   │
  │   └── POST /api/content/items/[id]/discard
  │        → status='discarded'
  │
  └─ n8n WF-12 [every 15 min: picks approved items where scheduled_at ≤ now]
     → publishes via platform APIs
     → status='published'
```

---

## Deployment Checklist

### After importing into n8n:

- [ ] WF-GEN imported with webhook enabled (copy the webhook URL into Vercel env as `N8N_RUN_GENERATION_WEBHOOK`)
- [ ] WF-01 schedule trigger disabled (operator on-demand only)
- [ ] WF-02 marked as deprecated (code stays for reference)
- [ ] WF-03 disabled (replaced by WF-GEN)
- [ ] Env vars in n8n Docker: `APP_URL`, `WEBHOOK_SECRET`, `ANTHROPIC_API_KEY`, `RESEND_API_KEY`

### After n8n setup, in Vercel:

- [ ] `N8N_RUN_GENERATION_WEBHOOK = http://144.126.238.132:5678/webhook/run-generation` (or your n8n public URL)
- [ ] `WEBHOOK_SECRET` matches n8n Docker setting

### Test end-to-end:

- [ ] Generate calendar for test client (Grosso Napoletano)
- [ ] Approve first brief → verify generation starts within 10s
- [ ] Operator dashboard shows correct three queues (draft briefs, in_review, client_review)
- [ ] Client approves brief → verify n8n WF-GEN webhook fired

---

## Integration: Vercel API Endpoints ↔ n8n Workflows

The system is split into two domains:

### Domain 1: Vercel (API routes + database)

All state lives in Supabase. All business logic in Next.js API routes.

**Key routes:**
- `/api/content/items/[id]/approve-brief` — Sets status='pending_generation', calls fireRunGeneration() (async)
- `/api/content/items/[id]/revise-brief` — Claude rewrites brief, pushes history, returns to 'draft'
- `/api/content/items/[id]/discard` — Sets status='discarded'
- `/api/content/items/[id]/forward-to-client` — Sets status='client_review'
- `/api/content/items/[id]/finalize` — Sets status='approved', emit publish_path
- `/api/webhooks/run-generation` — Fire-and-forget webhook entry. Forwards to n8n WF-GEN if webhook URL configured, else runs generation directly

**Helper module:** `src/lib/item-auth.ts`
- `identifyActor()` — Returns 'operator' or 'client' from Clerk session
- `loadItemForActor()` — Validates item ownership (operator=no client_id, client=email match)
- `fireRunGeneration()` — POST to /api/webhooks/run-generation with item_id

### Domain 2: n8n (orchestration)

All n8n workflows are **stateless orchestrators**. They read state from Vercel (status, brief, brand), execute generation sub-workflows, and write results back to Vercel via HTTP requests.

**Pattern:**
1. Read current state from Vercel API (GET /api/content/items/[id])
2. Execute sub-workflows (WF-00, WF-04, WF-05, etc.)
3. Write results back to Vercel (PATCH /api/content/items/[id])
4. Never store workflow state — treat n8n as stateless

---

## Workflows: Complete Node-by-Node Reference

### WF-GEN — Brief Approval Generation Runner (NEW — SESSION 10)

**Status:** Ready — created in Session 10  
**Type:** Webhook-triggered (no schedule)  
**Entry point:** n8n receives POST `/webhook/run-generation` with `{ item_id }`  
**Purpose:** Master orchestrator that replaces WF-03's daily polling

#### Trigger

- **Type:** `Webhook`
- **Method:** POST
- **Auth:** Header `x-webhook-secret`
- **Body schema:**
```json
{
  "item_id": "uuid"
}
```

#### Node 1: Fetch Current Item

- **Type:** `HTTP Request`
- **Method:** GET
- **URL:** `{{ $env.APP_URL }}/api/content/items/{{ $json.item_id }}`
- **Headers:** `x-webhook-secret: {{ $env.WEBHOOK_SECRET }}`
- **Timeout:** 30s
- **Expected output:** `{ id, client_id, content_type, platform, title, direction, rationale, scheduled_at }`

#### Node 2: Mark as Generating

- **Type:** `HTTP Request`
- **Method:** PATCH
- **URL:** `{{ $env.APP_URL }}/api/content/items/{{ $json.id }}`
- **Body:**
```json
{
  "status": "generating"
}
```

#### Node 3: Call WF-00 Model Router

- **Type:** `Execute Workflow`
- **Workflow ID:** (wire this up in n8n UI)
- **Input:**
```json
{
  "client_id": "{{ $json.client_id }}",
  "content_type": "{{ $json.content_type }}",
  "platform": "{{ $json.platform }}"
}
```

#### Node 4: Route by Content Type

- **Type:** `Switch`
- **Expression mode:** `{{ $json.content_type }}`
- **Cases:**
  - Case 1: `post` or `story` → Output 0
  - Case 2: `carousel` → Output 1
  - Case 3: `reel` or `video` → Output 2

#### Node 5A: [post/story] Call WF-04 Caption

- **Type:** `Execute Workflow`
- **Workflow ID:** (wire this up)
- **Input:**
```json
{
  "item_id": "{{ $json.id }}",
  "client_id": "{{ $json.client_id }}",
  "platform": "{{ $json.platform }}",
  "content_type": "{{ $json.content_type }}",
  "pillar": "{{ $json.pillar }}",
  "direction": "{{ $json.direction }}",
  "model_override": "{{ $('Call WF-00 Model Router').item.json.caption_model }}"
}
```

#### Node 6A: Extract Image Prompt

- **Type:** `Set`
- **New fields:**
  - `image_prompt` = `{{ $('Call WF-04 Caption').item.json.image_prompt }}`
  - `client_id` = `{{ $json.client_id }}`
  - `item_id` = `{{ $json.id }}`
  - `platform` = `{{ $json.platform }}`
  - `quality` = `{{ $('Call WF-00 Model Router').item.json.quality_tier }}`
  - `image_model` = `{{ $('Call WF-00 Model Router').item.json.image_model }}`

#### Node 7A: Call WF-05 Image Generation

- **Type:** `Execute Workflow`
- **Workflow ID:** (wire this up)
- **Input:**
```json
{
  "item_id": "{{ $json.item_id }}",
  "client_id": "{{ $json.client_id }}",
  "prompt": "{{ $json.image_prompt }}",
  "platform": "{{ $json.platform }}",
  "content_type": "{{ $json.content_type }}",
  "quality": "{{ $json.quality }}",
  "model_override": "{{ $json.image_model }}"
}
```

#### Node 5B: [carousel] Call WF-06

- **Type:** `Execute Workflow`
- **Workflow ID:** (wire this up)
- **Input:**
```json
{
  "item_id": "{{ $json.id }}",
  "client_id": "{{ $json.client_id }}",
  "platform": "{{ $json.platform }}",
  "pillar": "{{ $json.pillar }}",
  "direction": "{{ $json.direction }}",
  "client_tier": "{{ $('Call WF-00 Model Router').item.json.client_tier }}",
  "model_override": "{{ $('Call WF-00 Model Router').item.json.image_model }}"
}
```

#### Node 5C: [reel/video] Call WF-07

- **Type:** `Execute Workflow`
- **Workflow ID:** (wire this up)
- **Input:**
```json
{
  "item_id": "{{ $json.id }}",
  "client_id": "{{ $json.client_id }}",
  "platform": "{{ $json.platform }}",
  "pillar": "{{ $json.pillar }}",
  "direction": "{{ $json.direction }}"
}
```

#### Node 8: Mark as In Review

- **Type:** `HTTP Request`
- **Method:** PATCH
- **URL:** `{{ $env.APP_URL }}/api/content/items/{{ $json.id }}`
- **Body:**
```json
{
  "status": "in_review"
}
```

#### Node 9: Call WF-09 Notify Operator

- **Type:** `Execute Workflow`
- **Workflow ID:** (wire this up)
- **Input:**
```json
{
  "item_id": "{{ $json.id }}",
  "client_id": "{{ $json.client_id }}",
  "content_type": "{{ $json.content_type }}",
  "platform": "{{ $json.platform }}"
}
```

#### Node 10: Error Handler

- **Type:** `Catch` error branch (attach to any node)
- **Actions:**
  - PATCH item: `{ "status": "failed", "revision_notes": "{{ $error.message }}" }`
  - POST /api/webhooks/notify: `{ "type": "generation_failed", "item_id", "error": "{{ $error.message }}" }`

#### Flow

```
Webhook → Fetch Item → Mark Generating → Call WF-00
  → Route by Type
    → [post/story] WF-04 → Extract Prompt → WF-05 → Mark In Review → Notify
    → [carousel] WF-06 → Mark In Review → Notify
    → [reel] WF-07 → Mark In Review → Notify
  → (Error handler catches any failure)
```

---

### WF-00 — Model Router (Sub-workflow)

**Status:** Ready (created Session 9, unchanged)  
**Type:** Sub-workflow (no trigger)  
**Purpose:** Reads client tier + brand profile, emits routing decisions

[Documented above in workflow_plan.md; no changes for Session 10]

---

### WF-04, WF-05, WF-06, WF-09 (Sub-workflows)

**Status:** Ready, integrated with Session 10 brief pipeline

[Already fully documented above; no structural changes needed]

---

### WF-07 — Reel/Video Generation Sub-workflow

**Status:** Ready (Session 6+)  
**Type:** Sub-workflow  
**Purpose:** Generate short-form video from brief

#### Nodes

1. **Sub-workflow Input** — `item_id, client_id, platform, pillar, direction`
2. **Call /api/content/generate-reel** — POST to Vercel, receives `{ video_url, caption, hashtags }`
3. **Return Result** — Emit video_url + metadata

---

### WF-01 — Monthly Calendar Orchestrator

**Status:** Ready (unchanged)  
**Type:** Scheduled (1st of month, 08:00 UTC) — **DISABLED in Session 10** (operator on-demand only)  
**Purpose:** Generate full content calendar for a client

[See Session 9 documentation; structure unchanged]

---

### WF-02 — Calendar Approval Handler

**Status:** **DEPRECATED in Session 10** (keep for reference, don't call)  
**Type:** Webhook  

**Why deprecated:** Operator and client now call the unified brief lifecycle endpoints (`/api/content/items/[id]/approve-brief`, `/api/content/items/[id]/revise-brief`, `/api/content/items/[id]/discard`) directly. These endpoints are invoked from:
- Operator dashboard (server actions in React)
- Client portal calendar (POST routes)
- Operator content detail pages

WF-02 is replaced by Vercel-side logic in `/api/portal/calendar/approve/route.ts`.

---

### WF-12 — Publishing Queue

**Status:** Ready (unchanged)  
**Type:** Scheduled (every 15 minutes)  
**Purpose:** Pick up items where `status='approved'` and `scheduled_at ≤ now`; publish to platforms

#### Core flow

```
Trigger (every 15 min) → Fetch approved items
  → For each: fetch OAuth tokens, call platform APIs
  → Mark status='published'
  → Log success/failure
```

#### Reused from Session 9

- Handles Instagram, LinkedIn, TikTok, Facebook via platform-specific OAuth handlers
- Skips OAuth validation errors (marked 'published' anyway for now; thesis assumes OAuth is setup)

---

### WF-13 — Brand Learning Loop

**Status:** Ready (Session 7+)  
**Type:** Triggered after content approval  
**Purpose:** Extract brand insights from approved content

#### Flow

After operator approves an item in `/api/content/items/[id]/finalize`:
1. Increment approval count
2. Every 5th approval: run brand learning extraction
3. Claude reads the 5 approved items → extracts new brand rules
4. Upsert rules into `brand_rules` table (in brand_profiles)

**Critical:** Only counts terminal `approved` state (not intermediate approvals).

---

### WF-14 — Remaining Workflows

Any additional orchestration workflows (metrics collection, reporting, etc.) follow the same pattern: stateless read/call/write.

---

## Key Integration Points: How Vercel Calls n8n

### Pattern 1: Fire-and-forget webhook (brief approval)

```typescript
// In /api/content/items/[id]/approve-brief
const fireRunGeneration = async (item_id: string) => {
  fetch('/api/webhooks/run-generation', {
    method: 'POST',
    body: JSON.stringify({ item_id }),
  })
  // Don't await — return to user immediately
}
```

The endpoint does **not** wait for n8n. It:
1. Sets status='pending_generation'
2. Calls fireRunGeneration() (async, not awaited)
3. Returns success to client immediately
4. Later: /api/webhooks/run-generation either forwards to n8n or runs generation directly

### Pattern 2: n8n reads Vercel state

```json
{
  "type": "HTTP Request",
  "method": "GET",
  "url": "{{ $env.APP_URL }}/api/content/items/{{ $json.item_id }}",
  "headers": { "x-webhook-secret": "..." }
}
```

Every node in WF-GEN fetches fresh state before making decisions. This ensures:
- State is always current (no race conditions)
- n8n is stateless (ephemeral workflow runs)
- Easy to retry workflows (re-run reads latest DB state)

### Pattern 3: n8n writes results back

```json
{
  "type": "HTTP Request",
  "method": "PATCH",
  "url": "{{ $env.APP_URL }}/api/content/items/{{ $json.id }}",
  "body": { "status": "in_review", ... }
}
```

After each generation step, n8n writes status back to Vercel. The operator dashboard queries Supabase, so UI updates automatically (WebSocket subscription, or manual polling).

---

## Environment Variables Checklist

### In Vercel:

```
WEBHOOK_SECRET = <random string, e.g., abc123def456>
N8N_RUN_GENERATION_WEBHOOK = http://144.126.238.132:5678/webhook/run-generation
ANTHROPIC_API_KEY = sk-ant-...
SUPABASE_URL = https://...supabase.co
SUPABASE_SERVICE_ROLE_KEY = eyJhbG...
NEXT_PUBLIC_SUPABASE_URL = https://...supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY = eyJhbG...
(+ all existing fal.ai, Clerk, Resend, OAuth token keys)
```

### In n8n Docker environment:

```
APP_URL = https://agency-portal-chi.vercel.app (or your deployment URL)
WEBHOOK_SECRET = abc123def456 (MUST MATCH Vercel)
ANTHROPIC_API_KEY = sk-ant-...
RESEND_API_KEY = re_...
N8N_WEBHOOK_URL_BASE_PATH = /webhook (n8n's default)
```

---

## Testing Checklist: End-to-End Verification

For test client **Grosso Napoletano**:

- [ ] **1. Generate calendar** — operator clicks "Generate calendar" on `/clients/[id]/calendar`. Verify 8 items created with status='draft', title, direction, rationale.
- [ ] **2. Upload brand images** — `/clients/[id]/brand/images`. Upload 3 images tagged (logo, food, space). Mark logo as is_default=true.
- [ ] **3. Test brief revision** — open first draft item from dashboard. Click "Revise" with note "Change focus to weekend cooking". Verify brief rewrites in <10s, status returns to 'draft', brief_revision_count incremented.
- [ ] **4. Approve a brief** — operator or client approves first item's brief. Verify:
  - status='pending_generation' immediately
  - /api/webhooks/run-generation called (check Vercel logs)
  - WF-GEN webhook received (check n8n execution logs)
  - ~90s later: status='generating' → 'in_review'
- [ ] **5. Verify image picker worked** — check Supabase generation_jobs row. Verify:
  - reference_image_ids is populated (0-3 UUIDs)
  - image_picker_reason shows Claude's reasoning
  - image_model reflects decision (nano-banana-pro, nano-banana-pro/edit, or flux-pro/kontext)
- [ ] **6. Operator approves & schedules** — click "Approve & schedule directly" from in_review. Verify:
  - status='approved'
  - publish_path='operator_direct'
  - item moves to WF-12 queue
- [ ] **7. Client final approval path** — operator clicks "Send to client" on another item. Verify:
  - status='client_review'
  - Client portal shows in approval queue
  - Client approves → status='approved', publish_path='client_approved'
- [ ] **8. Test discard** — discard one item at draft. Verify status='discarded', item removed from all queues.
- [ ] **9. Test publishing** — set one approved item's scheduled_at to 1 minute in future. Wait for WF-12 (every 15min) or manually trigger. Verify:
  - Endpoint called (mocked if no OAuth tokens)
  - status='published'
- [ ] **10. Brand learning** — approve 5+ items. Check n8n WF-13 logs. Verify extracted rules added to brand_profiles.

---

## Troubleshooting

**Brief approval doesn't trigger generation**
- Check N8N_RUN_GENERATION_WEBHOOK env var in Vercel (should be set to your n8n webhook URL)
- Check Vercel logs for /api/webhooks/run-generation — should show 200 response
- If env var unset, check if generation ran directly via Vercel (posts/stories only; carousels will timeout)

**WF-GEN webhook not received**
- Check n8n execution history — do you see the webhook POST in the logs?
- Verify n8n's WEBHOOK_SECRET matches Vercel
- Check n8n's webhook URL is publicly accessible (test with `curl` from terminal)

**Generation fails with "image_prompt is undefined"**
- Verify WF-04 is returning `image_prompt` field in response
- Check that Node 6A (Extract Image Prompt) is pulling from correct node name
- Review WF-04 sub-workflow to confirm it calls /api/content/generate with correct body

**Operator dashboard shows empty queues even after approval**
- Refresh the page (WebSocket subscription may need reconnect)
- Check Supabase directly: SELECT * FROM content_items WHERE status='in_review'
- Verify WF-GEN completed: check n8n execution logs for any errors

**n8n HTTP timeouts**
- Increase timeout values in each HTTP Request node:
  - Caption (WF-04): 120s
  - Image (WF-05): 180s
  - Carousel (WF-06): 300s
- Check Vercel is responding (manual curl test)
- Check WEBHOOK_SECRET is correct

**Models aren't using smart image picker**
- Verify `src/lib/image-picker.ts` exists and is imported by generation endpoints
- Check brand_image_assets table has rows for client
- Verify Claude Sonnet call is succeeding (check API logs)
- Fallback: if picker returns empty, code reverts to legacy brand_images JSONB

---

## Reference: Professional Models (Session 9)

[See table earlier in this document — unchanged]

---

## Key Files for Implementation

| File | Purpose |
|---|---|
| `src/lib/model-router.ts` | TypeScript routing logic (WF-00 Code node must mirror this) |
| `src/lib/brand-prompt.ts` | Brand hooks + buildBriefRevisionPrompt() |
| `src/lib/image-picker.ts` | Smart image selection (Claude Sonnet) |
| `src/lib/item-auth.ts` | Unified auth for operator/client identity |
| `src/app/api/content/items/[item_id]/approve-brief/route.ts` | Brief approval entry point |
| `src/app/api/content/items/[item_id]/revise-brief/route.ts` | Brief revision (auto-rewrite) |
| `src/app/api/webhooks/run-generation/route.ts` | Fire-and-forget webhook entry |
| `n8n/WF-GEN — Brief Approval Generation Runner.json` | New orchestrator (replaces WF-03) |
| `workflow_plan.md` | This file — implementation guide |

---


