# n8n Workflow Setup Guide — AI Content Agency Portal
**Session 10 Brief-Triggered Pipeline — Manual Implementation**

## Pipeline shape (Session 10 redesign)

```
Calendar generation
  → content_items: status='draft' (one per scheduled date, with title + direction + rationale)
       │
       ▼  [Brief gate: operator OR client can act]
       ├── Approve  → POST /api/content/items/[id]/approve-brief
       │              → status='pending_generation' → /api/webhooks/run-generation
       │              → fires n8n WF-GEN immediately (no daily polling)
       ├── Revise   → POST /api/content/items/[id]/revise-brief (Claude rewrites brief)
       │              → status='draft' (back to gate, brief_revision_count++)
       └── Discard  → POST /api/content/items/[id]/discard → status='discarded'
       │
       ▼  WF-GEN: status='generating' → WF-00 router → WF-04+05/WF-06/WF-07
       │  → status='in_review'  → WF-09 notify operator
       │
       ▼  [Final review: operator decides per-item]
       ├── Approve & schedule directly → /finalize → status='approved' (publish_path='operator_direct')
       ├── Send to client              → /forward-to-client → status='client_review'
       │       │
       │       ▼  [Client final gate]
       │       ├── Approve → /finalize → status='approved' (publish_path='client_approved')
       │       ├── Revise content → status='revision_requested' (operator regen path)
       │       └── Discard → status='discarded'
       ├── Revise content (notes) → /api/content/generate* with feedback
       └── Discard → status='discarded'
       │
       ▼  WF-12 publishing queue (every 15 min): publishes 'approved' items where scheduled_at ≤ now
       │
       ▼  status='published'
```

## Prerequisites

- All API routes deployed (Vercel live)
- SQL migration run in Supabase (Session 10 block — see context.md)
- n8n instance running (144.126.238.132:5678)
- env vars in Vercel: `WEBHOOK_SECRET`, `N8N_RUN_GENERATION_WEBHOOK` (the n8n WF-GEN webhook URL)
- env vars in n8n Docker: `APP_URL`, `WEBHOOK_SECRET`, `ANTHROPIC_API_KEY`, `RESEND_API_KEY` (optional)

---

## Session 10 changes — what to import / disable

**NEW workflow to import:**
- `WF-GEN — Brief Approval Generation Runner.json` — webhook-triggered (no schedule), replaces WF-03

**Disable in n8n UI** (don't delete — switch off the active toggle):
- `WF-03 — Daily Generation Queue` — replaced by WF-GEN
- `WF-01 — Monthly Calendar Orchestrator` schedule trigger — calendar generation moves to operator-on-demand only (the workflow itself stays for any manual run)

**Deprecated (no longer called by anything):**
- `WF-02 — Calendar Approval Handler` — operator dashboard server actions and `/api/portal/calendar/approve` now talk to the brief lifecycle endpoints directly. The workflow file stays for reference; remove it from the active list.
- `/api/webhooks/process-queue` — kept as an emergency manual "kick" endpoint, but no longer on the critical path.
- `/api/webhooks/due-items` — kept for any out-of-band tooling.

**Unchanged:** WF-00, WF-04, WF-05, WF-06, WF-07, WF-09, WF-12, WF-13, WF-14.

**After Vercel deploy, set in Vercel env:**
```
N8N_RUN_GENERATION_WEBHOOK = http://144.126.238.132:5678/webhook/run-generation
```
If this env var is missing, `/api/webhooks/run-generation` falls back to running generation directly via Vercel functions (works for posts/stories; carousels/reels will exceed the 60s timeout).

---

## Import Order (legacy — pre-Session 10)

1. **WF-00 — Model Router** (new sub-workflow, no trigger) — all other workflows will call this
2. **WF-04, WF-05, WF-06, WF-07, WF-09** (sub-workflows, no trigger)
3. **~~WF-03~~** ← **DEPRECATED in Session 10. Replace with WF-GEN.**
4. **WF-01** (manual run only — schedule disabled)
5. **~~WF-02~~** ← **DEPRECATED in Session 10**
6. **WF-08, WF-10, WF-11, WF-12, WF-13, WF-14** (remaining workflows)

---

# WF-00 — Model Router (NEW)

**Status:** Ready — created in Session 9
**Type:** Sub-workflow (no trigger)
**Purpose:** Fetches client tier + brand profile, outputs routing decisions for caption/image/video models

## Nodes

### Node 1: Sub-workflow Input

- **Type:** `Execute Workflow Trigger` (n8n's sub-workflow entry point)
- **Fields to declare:**
  - `client_id` (string)
  - `content_type` (string: post, carousel, reel, story, video)
  - `platform` (string: instagram, linkedin, tiktok, facebook)

### Node 2: Fetch Client

- **Type:** `HTTP Request`
- **Method:** GET
- **URL:** `{{ $env.APP_URL }}/api/clients/{{ $json.client_id }}`
- **Headers:** `x-webhook-secret: USE_HEADER_AUTH_CREDENTIAL`
- **Output:** `{ id, name, tier, industry }`

### Node 3: Fetch Brand Profile

- **Type:** `HTTP Request`
- **Method:** GET
- **URL:** `{{ $env.APP_URL }}/api/clients/{{ $json.client_id }}/brand`
- **Headers:** `x-webhook-secret: USE_HEADER_AUTH_CREDENTIAL`
- **Output:** `{ brand_images[], tier, platform_notes, cta_preferences[] }`

### Node 4: Compute Model Routing

- **Type:** `Code` (JavaScript)
- **Code:**

```javascript
// Mirrors src/lib/model-router.ts logic — MUST stay in sync
const clientItem = $('Fetch Client').item.json;
const brandItem = $('Fetch Brand Profile').item.json;
const inputItem = $('Sub-workflow Input').item.json;

const tier = clientItem.tier || 'starter';
const contentType = inputItem.content_type || 'post';
const platform = inputItem.platform || 'instagram';

const brandImages = Array.isArray(brandItem.brand_images) ? brandItem.brand_images : [];
const brandImageCount = brandImages.length;

// TEXT MODEL SELECTION
let textModel = 'claude-sonnet-4-6';
if (platform === 'linkedin' || contentType === 'carousel' || contentType === 'article' || contentType === 'newsletter') {
  textModel = 'claude-opus-4-7';
} else if (tier === 'starter' && platform === 'instagram' && contentType === 'post') {
  textModel = 'deepseek-chat';
}

// IMAGE MODEL SELECTION (decision tree)
let imageModel = 'fal-ai/nano-banana-pro'; // DEFAULT
let imageMode = 'text-to-image';

if (brandImageCount >= 2 && (tier === 'growth' || tier === 'pro')) {
  imageModel = 'fal-ai/flux-pro/kontext';
  imageMode = 'reference-composite';
} else if (brandImageCount === 1 && (tier === 'growth' || tier === 'pro')) {
  imageModel = 'fal-ai/nano-banana-pro/edit';
  imageMode = 'reference-edit';
}

// VIDEO MODEL SELECTION
let videoModel = 'bytedance/seedance-2.0/text-to-video';
let videoMode = 'text-to-video';

const qualityTier = tier === 'starter' ? 'schnell' : 'pro';

return [{{
  json: {{
    client_id: inputItem.client_id,
    content_type: contentType,
    platform: platform,
    client_tier: tier,
    caption_model: textModel,
    image_model: imageModel,
    image_mode: imageMode,
    video_model: videoModel,
    video_mode: videoMode,
    quality_tier: qualityTier,
    routing_reason: `tier=${{tier}} type=${{contentType}} images=${{brandImageCount}}`
  }}
}}];
```

- **Output:** `{ caption_model, image_model, image_mode, quality_tier, routing_reason }`

## Connections

```
Sub-workflow Input → Fetch Client → Fetch Brand Profile → Compute Routing
                                 ↓
                        Output (routing decisions)
```

---

# WF-03 — Daily Generation Queue (UPDATED)

**Status:** Ready — updated in Session 9
**Type:** Scheduled (daily 08:00)
**Purpose:** Fetch due items, call WF-00 for routing, dispatch to generation sub-workflows

## Critical Change from Session 9

**Before:** WF-05 was called with empty `{}` body — image_prompt never reached fal.ai.
**After:** WF-03 now extracts `image_prompt` from WF-04 response and passes correct parameters to WF-05.

## Nodes

### Node 1: Schedule Trigger

- **Type:** `Schedule Trigger`
- **Cron:** `0 8 * * *` (daily 08:00 UTC)

### Node 2: Fetch Due Items

- **Type:** `HTTP Request`
- **Method:** GET
- **URL:** `{{ $env.APP_URL }}/api/webhooks/due-items`
- **Headers:** `x-webhook-secret: USE_HEADER_AUTH_CREDENTIAL`
- **Output:** `[{ id, client_id, content_type, platform, pillar, direction, scheduled_at }]`

### Node 3: Check If Empty

- **Type:** `If`
- **Condition:** `{{ $json.items.length > 0 }}`
- **False path:** Log and exit (Set node)

### Node 4: Split Items

- **Type:** `Split In Batches`
- **Batch size:** 1 (sequential for cost control)
- **Input:** items array

### Node 5: Mark as Pending Generation

- **Type:** `HTTP Request`
- **Method:** PATCH
- **URL:** `{{ $env.APP_URL }}/api/content/items/{{ $json.id }}`
- **Body:** `{ "status": "pending_generation" }`

### Node 6: Call WF-00 Model Router

- **Type:** `Execute Workflow`
- **Workflow:** WF-00 Model Router
- **Input:** 
```json
{
  "client_id": "{{ $json.client_id }}",
  "content_type": "{{ $json.content_type }}",
  "platform": "{{ $json.platform }}"
}
```

### Node 7: Route by Content Type

- **Type:** `Switch`
- **Rules:**
  - `{{ $json.content_type }}` equals `post` or `story` → Output 0
  - `{{ $json.content_type }}` equals `carousel` → Output 1
  - `{{ $json.content_type }}` equals `reel` or `video` → Output 2

### Node 8A: [post/story] Call WF-04 Caption Generation

- **Type:** `Execute Workflow`
- **Workflow:** WF-04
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

### Node 9A: [post/story] Extract Image Prompt

- **Type:** `Set` (data merger)
- **Fields:**
  - `image_prompt`: `{{ $('Call WF-04 Caption Generation').item.json.image_prompt }}`
  - `client_id`: `{{ $json.client_id }}`
  - `item_id`: `{{ $json.id }}`
  - `platform`: `{{ $json.platform }}`
  - `quality`: `{{ $('Call WF-00 Model Router').item.json.quality_tier }}`
  - `model_override`: `{{ $('Call WF-00 Model Router').item.json.image_model }}`

### Node 10A: [post/story] Call WF-05 Image Generation

- **Type:** `Execute Workflow`
- **Workflow:** WF-05
- **Input:**
```json
{
  "item_id": "{{ $json.item_id }}",
  "client_id": "{{ $json.client_id }}",
  "prompt": "{{ $json.image_prompt }}",
  "platform": "{{ $json.platform }}",
  "content_type": "{{ $json.content_type }}",
  "quality": "{{ $json.quality }}",
  "model_override": "{{ $json.model_override }}"
}
```

### Node 8B: [carousel] Call WF-06 Carousel Generation

- **Type:** `Execute Workflow`
- **Workflow:** WF-06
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

### Node 8C: [reel/video] Call WF-07 Reel Generation

- **Type:** `Execute Workflow`
- **Workflow:** WF-07
- **Input:**
```json
{
  "item_id": "{{ $json.id }}",
  "client_id": "{{ $json.client_id }}",
  "platform": "{{ $json.platform }}",
  "pillar": "{{ $json.pillar }}",
  "direction": "{{ $json.direction }}",
  "video_style": "artistic"
}
```

### Node 11: Mark as In Review

- **Type:** `HTTP Request`
- **Method:** PATCH
- **URL:** `{{ $env.APP_URL }}/api/content/items/{{ $json.id }}`
- **Body:** `{ "status": "in_review" }`

### Node 12: Call WF-09 Notify Operator

- **Type:** `Execute Workflow`
- **Workflow:** WF-09
- **Input:**
```json
{
  "item_id": "{{ $json.id }}",
  "client_id": "{{ $json.client_id }}",
  "content_type": "{{ $json.content_type }}",
  "platform": "{{ $json.platform }}"
}
```

### Node 13: Error Catch

- **Type:** `If` (error branch from any generation step)
- **Action:**
  - PATCH item: `{ "status": "failed", "revision_notes": error message }`
  - POST notify: `{ "type": "generation_failed", "item_id", "error" }`

## Connections

```
Schedule → Fetch Due Items → Check If Empty
  → Split Items → Mark Pending → Call WF-00
    → Route by Type
      → [post/story] WF-04 → Extract Prompt → WF-05 → Mark In Review → Notify
      → [carousel] WF-06 → Mark In Review → Notify
      → [reel] WF-07 → Mark In Review → Notify
```

---

# WF-04 — Caption Generation Sub-Workflow (UPDATED)

**Status:** Ready
**Type:** Sub-workflow
**Change:** Now accepts `model_override` from WF-00

## Nodes

### Node 1: Sub-workflow Input

- **Type:** `Execute Workflow Trigger`
- **Fields:** `item_id, client_id, platform, content_type, pillar, direction, model_override`

### Node 2: Call Caption API

- **Type:** `HTTP Request`
- **Method:** POST
- **URL:** `{{ $env.APP_URL }}/api/content/generate`
- **Headers:** `x-webhook-secret: USE_HEADER_AUTH_CREDENTIAL`
- **Body:**
```json
{
  "client_id": "{{ $json.client_id }}",
  "item_id": "{{ $json.item_id }}",
  "platform": "{{ $json.platform }}",
  "content_type": "{{ $json.content_type }}",
  "pillar": "{{ $json.pillar }}",
  "direction": "{{ $json.direction }}",
  "model_override": "{{ $json.model_override }}",
  "triggered_by": "n8n"
}
```
- **Timeout:** 120s

### Node 3: Check Response

- **Type:** `If`
- **Condition:** `{{ $json.error === undefined && $json.caption !== undefined }}`

### Node 4: Return Result

- **Type:** `Set`
- **Fields:** `item_id, caption, hashtags, image_prompt, model_used, estimated_cost_eur`

## Connections

```
Input → Call Caption API → Check Response → Return Result
```

---

# WF-05 — Image Generation Sub-Workflow (UPDATED)

**Status:** Ready
**Type:** Sub-workflow
**Change:** Now accepts `quality` and `model_override` parameters

## Nodes

### Node 1: Sub-workflow Input

- **Type:** `Execute Workflow Trigger`
- **Fields:** `item_id, client_id, prompt, platform, content_type, quality, model_override`

### Node 2: Call Image Generation API

- **Type:** `HTTP Request`
- **Method:** POST
- **URL:** `{{ $env.APP_URL }}/api/content/generate-image`
- **Headers:** `x-webhook-secret: USE_HEADER_AUTH_CREDENTIAL`
- **Body:**
```json
{
  "client_id": "{{ $json.client_id }}",
  "item_id": "{{ $json.item_id }}",
  "prompt": "{{ $json.prompt }}",
  "platform": "{{ $json.platform }}",
  "content_type": "{{ $json.content_type }}",
  "quality": "{{ $json.quality }}",
  "model_override": "{{ $json.model_override }}",
  "triggered_by": "n8n"
}
```
- **Timeout:** 180s (fal.ai can take 15-45s)

### Node 3: Verify Image URL

- **Type:** `If`
- **Condition:** `{{ $json.image_url !== null && $json.image_url !== undefined }}`

### Node 4: Return Result

- **Type:** `Set`
- **Fields:** `item_id, image_url, model_used, mode_used, reference_image_used`

## Connections

```
Input → Call Image API → Verify URL → Return Result
```

---

# WF-06 — Carousel Generation Sub-Workflow (UPDATED)

**Status:** Ready
**Type:** Sub-workflow
**Change:** Now accepts `client_tier` and `model_override`

## Nodes

### Node 1: Sub-workflow Input

- **Type:** `Execute Workflow Trigger`
- **Fields:** `item_id, client_id, platform, pillar, direction, client_tier, model_override`

### Node 2: Call Carousel API

- **Type:** `HTTP Request`
- **Method:** POST
- **URL:** `{{ $env.APP_URL }}/api/content/generate-carousel`
- **Headers:** `x-webhook-secret: USE_HEADER_AUTH_CREDENTIAL`
- **Body:**
```json
{
  "client_id": "{{ $json.client_id }}",
  "item_id": "{{ $json.item_id }}",
  "platform": "{{ $json.platform }}",
  "pillar": "{{ $json.pillar }}",
  "direction": "{{ $json.direction }}",
  "client_tier": "{{ $json.client_tier }}",
  "model_override": "{{ $json.model_override }}",
  "content_type": "carousel",
  "triggered_by": "n8n"
}
```
- **Timeout:** 300s (5 slides × 30s + Claude)

### Node 3: Check Result

- **Type:** `If`
- **Condition:** `{{ $json.slides && $json.slides.length > 0 }}`

### Node 4: Return Carousel Result

- **Type:** `Set`
- **Fields:** `item_id, slides, visual_series_anchor, caption, hashtags, cost_eur`

## Connections

```
Input → Call Carousel API → Check Result → Return Result
```

---

# WF-09 — Content Review Notifier

**Status:** Ready
**Type:** Sub-workflow
**Purpose:** Notify operator when content is ready for review

## Nodes

### Node 1: Sub-workflow Input

- **Type:** `Execute Workflow Trigger`
- **Fields:** `item_id, client_id, content_type, platform`

### Node 2: Create Notification

- **Type:** `HTTP Request`
- **Method:** POST
- **URL:** `{{ $env.APP_URL }}/api/webhooks/notify`
- **Headers:** `x-webhook-secret: USE_HEADER_AUTH_CREDENTIAL`
- **Body:**
```json
{
  "type": "content_ready_for_review",
  "item_id": "{{ $json.item_id }}",
  "client_id": "{{ $json.client_id }}",
  "message": "New {{ $json.content_type }} for {{ $json.platform }} ready for review",
  "link": "{{ $env.APP_URL }}/dashboard"
}
```

### Node 3: Get Pending Count

- **Type:** `HTTP Request`
- **Method:** GET
- **URL:** `{{ $env.APP_URL }}/api/webhooks/pending-review-count`
- **Output:** `{ count }`

### Node 4: Should Send Email?

- **Type:** `If`
- **Condition:** `{{ $json.count >= 5 }}`

### Node 5: [yes] Send Email Summary

- **Type:** `HTTP Request`
- **Method:** POST
- **URL:** `https://api.resend.com/emails`
- **Headers:** `Authorization: Bearer {{ $env.RESEND_API_KEY }}`
- **Body:** Email with pending items list
- **neverError:** true (don't fail workflow if email fails)

## Connections

```
Input → Create Notification → Get Pending Count → Should Email? → Send Email
```

---

# WF-01 — Monthly Calendar Orchestrator

**Status:** Ready (unchanged from context)
**Type:** Scheduled (1st of month, 08:00)

[See full node spec in original — no changes needed for Session 9]

---

# WF-02 — Calendar Approval Handler

**Status:** Ready (unchanged from context)
**Type:** Webhook

[See full node spec in original — no changes needed for Session 9]

---

# WF-07 / WF-08 / WF-10 / WF-11 / WF-12 / WF-13 / WF-14

[Import as-is from JSON files — no Session 9 changes]

---

## Testing Checklist

After importing all workflows:

- [ ] Run WF-01 manually (or wait for 1st of month) — verify calendar generated
- [ ] Approve calendar in dashboard — verify WF-02 creates draft items
- [ ] Wait for 08:00 or trigger WF-03 manually — verify items move through generation pipeline
- [ ] Check Supabase `generation_jobs` table:
  - `image_model` column should be populated (e.g., `fal-ai/nano-banana-pro`)
  - `image_mode` should show routing decision (e.g., `text-to-image`)
  - `routing_reason` should explain the decision
- [ ] Approve a generated post — verify status changes to `approved`
- [ ] Check WF-13 logs (learning extraction) — should show extracted rules after 5 approvals
- [ ] Test WF-12 publishing when OAuth tokens are ready

---

## Troubleshooting

**WF-00 returns undefined values**
- Check that Fetch Client and Fetch Brand Profile are returning valid data
- Verify `x-webhook-secret` header is set to `USE_HEADER_AUTH_CREDENTIAL`
- Check n8n Header Auth credential is configured in Settings

**WF-03 to WF-05 has no image prompt**
- Verify Node 9A (Extract Image Prompt) is pulling correctly from WF-04 response
- Check WF-04 is returning `image_prompt` field (not `prompt`)
- Verify WF-05 is receiving the extracted prompt in its input

**Images aren't being generated with correct model**
- Check `model_override` is being passed through the chain (WF-00 → WF-03 → WF-05)
- Verify Goikogrill's tier in database matches expected routing (tier=growth should use Kontext if 2+ brand images)
- Check `/api/content/generate-image` logs for actual model used

**n8n HTTP requests timeout**
- Increase timeout values (especially for carousel: 300s, image: 180s, caption: 120s)
- Check Vercel deployment is responding (test endpoint manually in browser)
- Verify `WEBHOOK_SECRET` env var in n8n Docker matches Vercel

---

## Reference: Professional fal.ai Models (Session 9)

| Model | fal.ai ID | Use Case |
|---|---|---|
| Nano Banana Pro | `fal-ai/nano-banana-pro` | Default: 4K, character consistency, fast |
| Nano Banana Edit | `fal-ai/nano-banana-pro/edit` | Single reference image editing |
| Kontext | `fal-ai/flux-pro/kontext` | Multi-reference composite (2+ images) |
| Ideogram V3 | `fal-ai/ideogram/v3` | Text overlay in images |
| FLUX.2 Pro | `fal-ai/flux-2-pro` | Photorealism |
| HappyHorse | `alibaba/happy-horse/text-to-video` | Lip-sync video from text |
| HappyHorse Ref | `alibaba/happy-horse/reference-to-video` | Lip-sync video from image reference |
| Seedance 2.0 | `bytedance/seedance-2.0/text-to-video` | Artistic video (default) |
| Seedance 2.0 Ref | `bytedance/seedance-2.0/reference-to-video` | Artistic video with reference |
| LTX 2.0 Pro | `fal-ai/ltx-2/image-to-video` | Image-to-video (product showcase) |

---

## Key Files for Reference

- `src/lib/model-router.ts` — TypeScript routing logic (WF-00 Code node must mirror this exactly)
- `src/lib/brand-prompt.ts` — Brand hooks injection (used by all generation endpoints)
- Session 9 memory: `session_9_complete_work.md`, `brand_context_architecture.md`
