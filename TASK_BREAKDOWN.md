# Task Breakdown: Carousel Publishing Fix + Brand Context Audit
**Team:** carousel-publish-audit
**Created:** 2026-05-06
**Status:** Ready for execution

---

## Overview

Two parallel workstreams:
1. **Carousel Publishing Bug (Critical)** — Fix Instagram API integration
2. **Brand Context Audit (Strategic)** — Verify brand data flows end-to-end

These are independent. Publishing fix can be deployed separately while audit continues. Audit results inform long-term pipeline improvements.

---

## Workstream A: Carousel Publishing Bug Fix

### Root Cause Analysis
**File:** `src/app/api/publish/instagram/route.ts` (lines 119-128)

**Problem:** Carousels publish as single-slide images instead of multi-slide carousels.

**Root Cause Identified:**
Lines 126-128 use `URLSearchParams.append('children', id)` which is correct API syntax, BUT:
- The URLSearchParams object is built correctly
- Each media ID is appended as a separate `children` parameter (proper format)
- The issue is likely:
  1. **Instagram Graph API version mismatch** — v21.0 may have stricter validation than previous versions
  2. **Missing media container finalization** — slides may not be in terminal state before carousel grouping
  3. **Missing `is_carousel_container: true`** flag in carousel request body
  4. **Timing issue** — carousel may be created before individual slides fully propagate

**Secondary Issues in Current Code:**
- No logging of individual slide creation responses (line 100) — can't diagnose slide creation failures
- Fallback to single image hides the root cause instead of surfacing it
- No validation that all slides were created successfully before carousel grouping

### Tasks

#### A1: Debug Instagram API Carousel Endpoint
**Owner:** TBD
**Estimated time:** 90 minutes
**Dependencies:** None (parallel)

**Actions:**
1. Read Instagram Graph API v21.0 carousel documentation
   - Link: https://developers.facebook.com/docs/instagram-api/reference/ig-user/media#creating-carousel-items
   - Verify exact parameter format for `children[]` vs `children`
   - Check if `is_carousel_container: true` is required
   - Confirm media container state requirements (must be in CREATION state before grouping?)

2. Create test console endpoint for manual carousel creation
   - Endpoint: `POST /api/test/carousel-debug`
   - Accept: `{ client_id, slide_image_urls[] }`
   - Log EVERY API call: request body, full response, status code, headers
   - Create 2-3 dummy slides via Instagram test token
   - Log individual slide creation responses (especially `id` and `media_product_type`)
   - Attempt carousel grouping with different parameter formats:
     - `children: [id1, id2, id3]` (array)
     - `children.0=id1&children.1=id2` (query param style)
     - `is_carousel_container: true` flag + same formats
   - Document which format succeeds

3. Compare against working Instagram API implementations
   - Search GitHub: "instagram graph api carousel nodejs" / "typescript"
   - Examine 2-3 working codebases for exact carousel creation pattern
   - Note any middleware/utility they use

4. **Output:** Detailed API comparison document with proposed fix

#### A2: Fix Carousel Publishing Code
**Owner:** TBD
**Estimated time:** 60 minutes
**Dependencies:** A1 complete

**Actions:**
1. Implement fix based on A1 findings:
   - Update URLSearchParams format if needed (A1 will identify)
   - Add `is_carousel_container: true` if required
   - Improve error handling for individual slide creation
   - Add detailed logging at each step

2. Code changes in `src/app/api/publish/instagram/route.ts`:
   - Line 91-111 (carousel slide loop): Add response logging + validation
   ```typescript
   // Log and validate each slide creation
   if (!slideContainer.id) {
     console.error(`Slide ${slide.slide_number} creation returned no ID:`, slideContainer)
     // Don't silently fail — this is the bug
   }
   ```
   - Line 119-128 (carousel container): Update based on A1 findings
   - Add new validation before carousel grouping:
   ```typescript
   if (mediaIds.length < 2) throw new Error('Need at least 2 slides')
   if (mediaIds.some(id => !id)) throw new Error('Some slides failed to create')
   ```

3. Test locally with test carousel endpoint (A1 output)

4. **Output:** Updated route.ts + detailed comment block explaining fix

#### A3: Test Carousel Publishing
**Owner:** TBD
**Estimated time:** 45 minutes
**Dependencies:** A2 complete

**Actions:**
1. Use test Instagram account / demo client (Grosso test)
   - Verify test token has carousel permissions
   - Call `POST /api/content/generate-carousel` for Grosso client
   - Generate carousel with 5 slides (visual_series_anchor + per-slide images)

2. Call `POST /api/publish/instagram` with carousel item_id

3. Verify Instagram post:
   - Navigate to test account's Instagram feed
   - Check: Does post show all 5 slides in carousel format?
   - Not: Single image with fallback message?

4. If success: document test steps for regression testing
   If failure: Capture error logs, escalate to A1 for deeper debugging

5. **Output:** Test report + screenshot of working carousel post

---

## Workstream B: Brand Context Audit

### Objective
Map brand intelligence flow: Does brand context from `brand_profiles` reach every generation endpoint with 100% completeness?

**Key Question:** When we generate a carousel for a client, are we using:
- ✅ Brand DNA Card (voice, pillars, constraints, learned preferences)?
- ✅ Visual mood board (color story, lighting, photographic reference)?
- ✅ Approved examples (few-shot learning)?
- ✅ Brand images uploaded as visual assets?
- ✅ Learned preferences (extracted from approval history)?
- ✅ All of the above in EVERY generation call?

### Tasks

#### B1: Audit Brand Data Completeness in Database
**Owner:** TBD
**Estimated time:** 45 minutes
**Dependencies:** None (parallel)

**Actions:**
1. Connect to Supabase and inspect Grosso Napoletano client:
   ```sql
   SELECT id, tagline, mission, brand_voice, content_pillars, 
          visual_style, primary_color, secondary_color, 
          learned_preferences, approved_examples, brand_images
   FROM brand_profiles
   WHERE client_id = '...' -- Grosso's client_id
   ```

2. Document completeness checklist:
   - [ ] brand_voice: array of adjectives populated?
   - [ ] content_pillars: array populated?
   - [ ] visual_style: non-null?
   - [ ] primary_color, secondary_color: valid hex codes?
   - [ ] learned_preferences: non-null text field (shows learning has run)?
   - [ ] approved_examples: jsonb array with 3+ items?
   - [ ] brand_images: jsonb array with analysis field populated?

3. If any gaps: Note which fields are missing/empty — this is a blocker for complete context

4. **Output:** Completeness checklist + SQL query results

#### B2: Trace Brand Context Through `/api/content/generate`
**Owner:** TBD
**Estimated time:** 75 minutes
**Dependencies:** B1 complete

**Actions:**
1. Read endpoint code: `src/app/api/content/generate/route.ts`
   - Trace: client_id param → Supabase fetch → buildSystemPrompt call
   - Check: Are ALL brand_profiles fields being passed to buildSystemPrompt?
   - Check: Are brand_images being included? (line 100-130 approx)
   - Check: Is learned_preferences being passed? (should be in buildBrandDNACard)

2. Verify brand-prompt.ts is being used correctly:
   - Confirm buildSystemPrompt is called once per request
   - Confirm buildBrandDNACard receives complete brand object
   - Trace each section: DNA card → visual mood board → platform rules → content type guidance

3. **Audit Checklist:**
   - [ ] brand_profiles SELECT includes all fields (not SELECT *)
   - [ ] Complete brand object passed to buildSystemPrompt
   - [ ] brandImageUrls passed to Claude for vision context (if applicable)
   - [ ] Response includes: caption, hashtags, image_prompt, pillar
   - [ ] Error handling doesn't silently drop fields

4. **Output:** Code audit report + identified gaps

#### B3: Trace Brand Context Through `/api/content/generate-carousel`
**Owner:** TBD
**Estimated time:** 60 minutes
**Dependencies:** B1 complete (parallel with B2)

**Actions:**
1. Read endpoint code: `src/app/api/content/generate-carousel/route.ts`
   - Trace brand fetch → buildCarouselSystemPrompt call
   - Check: All brand fields passed?
   - Check: visual_series_anchor logic correct?

2. Verify buildCarouselSystemPrompt includes:
   - [ ] Brand DNA Card (should be present)
   - [ ] Visual mood board with color story
   - [ ] Platform rules
   - [ ] Carousel-specific slide structure guidance
   - [ ] JSON schema with visual_series_anchor field

3. Per-slide image generation:
   - Are image_prompts enhanced with buildCarouselSlidePrompt?
   - Is series_anchor passed to each slide generation?

4. **Output:** Code audit report + carousel context flow diagram

#### B4: Trace Brand Context Through `/api/content/generate-image`
**Owner:** TBD
**Estimated time:** 45 minutes
**Dependencies:** B1 complete (parallel with B2/B3)

**Actions:**
1. Read endpoint code: `src/app/api/content/generate-image/route.ts`
   - For carousel images: buildCarouselSlidePrompt should be used
   - For regular posts: buildBrandedImagePrompt should be used
   - Check: Which path is taken? Is it correct?

2. Verify both paths include:
   - [ ] Color toning from primary/secondary color
   - [ ] Lighting from visual_style
   - [ ] Negative prompt from buildNegativePrompt
   - [ ] Platform framing applied

3. Check fal.ai request:
   - [ ] Prompt properly formatted?
   - [ ] Negative prompt included?
   - [ ] Guidance scale correct (3.5 for Pro)?
   - [ ] Model correct (Flux Pro or Schnell)?

4. **Output:** Code audit report + image generation context flow diagram

#### B5: Trace Brand Context Through `/api/content/generate-script` & `/api/content/generate-video`
**Owner:** TBD
**Estimated time:** 45 minutes
**Dependencies:** B1 complete (parallel)

**Actions:**
1. Read `/api/content/generate-script/route.ts`:
   - Trace: Does it use buildVideoScriptSystemPrompt?
   - Does it include brand DNA card + platform rules?

2. Read `/api/content/generate-video/route.ts`:
   - For each shot: Is buildBrandedImagePrompt being used?
   - Is brand context passed for visual direction?

3. **Output:** Code audit report + video pipeline context flow diagram

#### B6: Verify Learning Loop Integration
**Owner:** TBD
**Estimated time:** 45 minutes
**Dependencies:** B1-B5 complete (summary task)

**Actions:**
1. Trace approval flow: `PATCH /api/content/items/[item_id]`
   - Does approval trigger `/api/brand/extract-learnings`?
   - Does learning run every 5 approvals?
   - Is extracted text written back to `brand_profiles.learned_preferences`?

2. Verify extract-learnings logic:
   - Fetches last 10 approved items ✓
   - Sends to Claude for rule extraction ✓
   - Writes rules back to learned_preferences ✓
   - Updates approved_examples with recent posts ✓

3. Verify these learned_preferences then flow into next generation:
   - buildBrandDNACard includes learned_preferences section ✓
   - Next carousel generation reads updated brand_profiles ✓

4. **Output:** Learning loop validation report

#### B7: Create Brand Context Flow Diagram
**Owner:** TBD
**Estimated time:** 60 minutes
**Dependencies:** B2-B5 complete

**Actions:**
1. Create diagram showing:
   - brand_profiles → each generation endpoint
   - Which brand fields used by which endpoint
   - Which functions (brand-prompt.ts) called
   - Which API parameters passed to Claude/fal.ai

2. Mark:
   - ✅ Complete paths (all brand fields properly used)
   - ⚠️ Partial paths (some fields missing)
   - ❌ Broken paths (field read but not used in prompt)

3. Document each gap with:
   - File + line number
   - Expected field
   - Current behavior
   - Proposed fix

4. **Output:** Visual diagram (ASCII or markdown table) + comprehensive gap list

#### B8: Identify and Prioritize Gaps
**Owner:** TBD
**Estimated time:** 45 minutes
**Dependencies:** B7 complete

**Actions:**
1. Review all audit findings (B2-B7)

2. Categorize gaps:
   - **Critical:** Brand voice/pillars/constraints missing from generation prompts
   - **High:** Visual mood board incomplete (missing color story, lighting, reference)
   - **Medium:** Learned preferences not flowing to subsequent generations
   - **Low:** Brand image analysis missing from carousel context
   - **Nice-to-have:** Approved examples not being used as few-shot learning

3. For each gap:
   - Root cause
   - Impact (how does this affect content quality?)
   - Effort to fix (1-4 hours)
   - Proposed fix (code location + change description)

4. **Output:** Prioritized gap list with fix proposals

---

## Integration & Testing

### Integration Tests (After both workstreams)

#### T1: End-to-End Carousel Test
**Owner:** TBD
**Estimated time:** 90 minutes
**Dependencies:** A3 complete, B8 complete (gaps identified)

**Actions:**
1. For Grosso Napoletano client:
   - Call `/api/content/generate-carousel` with direction
   - Verify output includes:
     - Visual series anchor with brand colors, lighting, style
     - 5 slides with distinct images but cohesive visual world
     - Carousel caption in brand voice
     - Hashtags appropriate to brand

2. Publish carousel to Instagram (test account)
   - Verify all 5 slides appear as carousel (not fallback single image)
   - Verify carousel looks visually cohesive
   - Verify caption displays correctly

3. Document:
   - Screenshot of published carousel
   - Test passed/failed
   - Any visual quality issues

#### T2: Brand Learning Loop Test
**Owner:** TBD
**Estimated time:** 60 minutes
**Dependencies:** A3 complete, B8 complete

**Actions:**
1. Approve 5 carousel items for Grosso client
2. On 5th approval, verify:
   - `/api/brand/extract-learnings` is called
   - learned_preferences updated with new rules
3. Generate new carousel
4. Verify new carousel reflects learned preferences

---

## Deliverables Summary

### From Workstream A (Publishing)
- [ ] Instagram API carousel debugging report (A1)
- [ ] Updated route.ts with fix (A2)
- [ ] Test results + screenshot (A3)
- [ ] Deployment-ready code

### From Workstream B (Audit)
- [ ] Brand data completeness checklist (B1)
- [ ] Generate endpoint audit (B2)
- [ ] Generate-carousel endpoint audit (B3)
- [ ] Generate-image endpoint audit (B4)
- [ ] Video endpoints audit (B5)
- [ ] Learning loop validation (B6)
- [ ] Brand context flow diagram (B7)
- [ ] Prioritized gap list with fixes (B8)

### Testing
- [ ] Carousel end-to-end test (T1)
- [ ] Learning loop test (T2)

---

## Execution Order

**Parallel Track 1 (Publishing Fix):**
- A1 → A2 → A3

**Parallel Track 2 (Brand Audit):**
- B1 → B2, B3, B4, B5 (all parallel) → B6 → B7 → B8

**Integration:**
- T1, T2 (after both tracks complete, can run in parallel)

**Estimated Total Time:**
- A1-A3: 3 hours
- B1-B8: 5 hours
- T1-T2: 2.5 hours
- **Total: ~10.5 hours** (5.5 hours if full parallelization)

---

## Success Criteria

1. **Carousel Publishing:** Multi-slide carousel publishes to Instagram correctly (not single image fallback)
2. **Brand Context:** All brand fields (DNA, visual, learned, examples) flow into every generation endpoint
3. **Diagram:** Clear visual showing what brand context flows to which endpoint
4. **Gaps:** Comprehensive list of any missing context + proposed fixes
5. **Tests:** End-to-end carousel and learning loop both pass
