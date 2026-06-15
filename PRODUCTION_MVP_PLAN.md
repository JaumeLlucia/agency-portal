# Production MVP Plan — AI Content Agency Portal

> **Living document.** This is the single source of truth for taking the portal from
> thesis prototype to a client-facing MVP. Update the status markers as work lands.
> To resume in a new session: "open PRODUCTION_MVP_PLAN.md and continue."
>
> Status legend: ✅ done · 🔶 in progress · ⬜ not started · 🔁 manual (operator action)

**Last updated:** 2026-06-15 (session 28 — pre-launch security & scalability audit)
**Launch platform (decided):** Instagram first
**Data access model (decided):** Service-role-only + deny-anon RLS
**Live DB:** `agency-prod` / `wfkfeekblyihgwzhjhrg` (eu-central-1)
**Prod URL:** Vercel (Clerk auth) · n8n on Digital Ocean `144.126.238.132`

---

## Status at a glance (plain English)

**The system works end to end.** A client brief becomes an AI-generated post, gets
approved, and publishes to Instagram automatically — proven live on 2026-06-01
(https://www.instagram.com/p/DZCR-h1jp2c/).

**Done — secure and launchable for Instagram:**
- Client data + social-media tokens are locked down (RLS deny-anon + AES encryption).
- Image generation retries on rate limits instead of failing.
- The Instagram connect flow can't be forged (HMAC-signed OAuth state).
- Operators can see and retry failed/stuck posts from the dashboard.
- Only authorized callers can publish (no more open publish endpoint).
- Notifications table self-prunes so it stops growing forever.
- Stripe billing now has UI (Subscribe + Manage billing buttons on client detail page).
- Stripe webhook now syncs `tier` so paid upgrades unlock feature gates immediately.
- All publish routes now fire a client confirmation email on success.
- Content item API (GET/PATCH/DELETE) is now auth-gated via identifyActor.
- deleteClient no longer silently fails when client has calendars.

**Session 10 landing page redesign (Skapa visual identity, 21st.dev, framer-motion):**
- Complete landing page rebuild: `LandingPage.tsx` (framer-motion character stagger, sticky pipeline sequence, asymmetric grid)
- Design system: Fraunces display font + Bricolage Grotesque body, OKLCH colour tokens, `landing.module.css`
- Pipeline sequence: sticky 500vh scroll scrubber with SVG phone mockup showing 4 phases (Brief → Generate → Review → Published)
- Pricing: corrected factual data from tier-config.ts (Starter 10 posts, Growth 25 posts + 2 platforms + Reels, Pro 50 posts + all 4 platforms)
- Contact section: working form with Resend (POST /api/contact), name/company/email/message/preference
- GDPR cookie banner: adapted from 21st.dev CookiePanel, localStorage-persisted, customisable preferences
- Legal pages: `/privacy` (full GDPR privacy policy, Spain/LOPDGDD) and `/terms` (full terms of service)
- framer-motion added to package.json (installed v12)
- 21st.dev Magic MCP added to user config for future sessions (query their component library)
- OG metadata added to page.tsx

**Session 9 additions (Skapa landing + self-service + onboarding):**
- Public Skapa landing page at `/` with pricing cards and self-service signup
- `/api/stripe/checkout-public` — public Stripe checkout, no auth needed
- Stripe webhook updated: web signups auto-create client record + Clerk invite + operator notification
- `/signup/success` confirmation page
- Client onboarding flow: welcome banner, brand profile form (`/portal/onboarding`), tutorial hints
- Operator dashboard: new clients section with contact email + brand profile quick link
- Operator brand page: client submission draft panel with per-field "Apply" buttons
- **Operator action required:** Run SQL migration below (5 new columns)

**Left to do:**
- **Operator action required:** Run SQL migration (new columns) — see end of this file
- **Operator config:** set `SENTRY_DSN`, `RESEND_API_KEY`, `NEXT_PUBLIC_CONTACT_EMAIL`, import WF-13 + WF-15 in n8n.
- **Nice-to-have:** test learning loop end-to-end (H1), flip CSP to enforcement (L3), IG analytics (M3).

---

## ⚠️ Read first: docs vs reality

`context.md` is stale (frozen at "v2.6 / Session 17"). The code is several sessions ahead.
Verify against code, not the doc. Key real-state facts:
- Auth = **Clerk** (not Supabase magic link). Stripe + Sentry are **built** (doc says "not started").
- IG + LinkedIn + TikTok publishing are **fully implemented**; blocked only on real OAuth tokens.
- Zero automated tests. (Resolved 06-01: `extract-preferences` orphan removed; `extract-learnings` is canonical.)
- Video-assembly n8n workflow is **not** version-controlled.

---

## Priority matrix (the master list)

| # | Item | Tier | Effort | Status |
|---|---|---|---|---|
| B1 | Enable RLS deny-all on 11 tables; lock `social_accounts` | Blocker | 8h | ✅ done (verified 06-01, 0 ERROR lints) |
| B2 | Encrypt OAuth tokens at rest (AES-256-GCM) | Blocker | 4h | ✅ done |
| B3 | Connect 1 real IG Business token; run full brief→published test | Blocker | 4h | ✅ **done — published live** https://www.instagram.com/p/DZCR-h1jp2c/ (06-01) |
| B4 | Version-control n8n video-assembly workflow + reconcile `extract-*` dup | Blocker | 3h | ✅ done — `extract-*` removed; video-assembly **dropped** (reels are now a single 15s video, no clip assembly) |
| C1 | fal.ai image 429 retry/backoff (`generate-image/route.ts`) | Critical | 2h | ✅ done (06-01) |
| C2 | Harden IG OAuth `state` (random nonce, not base64 client_id) | Critical | 2h | ✅ done (06-01) |
| C3 | Distributed rate limit (Upstash) — replace in-memory limiter | Critical | 3h | ⬜ deferred — no Redis creds; in-memory limiter acceptable at current scale |
| C4 | Restrict public storage buckets from listing | Critical | 1h | ✅ done (06-01, advisor clear) |
| C5 | Failure-path UX: surface `status=failed` + retry generation | Critical | 4h | ✅ done (06-01) |
| C6 | Authenticate `/api/publish/*` (currently only rate-limited, no auth) | Critical | 2h | ✅ done (06-01) — runtime verify after deploy |
| H1 | Verify brand-learning loop end to end | High | 1h | 🔶 code-verified complete (session 5 audit); needs live test run from UI |
| H2 | Token-refresh job before IG 60-day / LinkedIn expiry | High | 3h | ✅ done (session 4) — `/api/cron/token-refresh` + WF-15 |
| H3 | Wire provider fallback into image/caption routes | High | 6h | ✅ done (session 6) — image: primary model → DEFAULT on failure; caption: Opus → Sonnet |
| M1 | ROI / proof-of-service report export | Medium | 5h | ✅ done (session 5) — `/api/clients/[id]/roi-report` + `/clients/[id]/report` printable page |
| M2 | Finish Stripe subscription lifecycle / invoicing | Medium | 5h | ✅ done (plan was stale — checkout + webhook + portal all built) |
| M3 | IG analytics ingestion (WF-14) | Medium | 6h | ⬜ |
| M4 | `operator_notifications` cleanup (749 rows, unbounded) | Medium | 1h | 🔶 opportunistic prune done (06-01); pg_cron SQL ready |
| DOC | Rewrite `context.md` to v3.0 (reconcile with reality) | Medium | 2h | ✅ done (session 5) — reflects Clerk/Stripe/Sentry, live IG, RLS, encryption, all new endpoints |
| L2 | Repo housekeeping: stray shell-artifact + mojibake `Ôé¼8` files | Low | 1h | ✅ done (session 6) — deleted 4 empty root-level artifact files |
| L3 | Flip CSP from Report-Only to enforcement (next.config.ts:39) | Low | 0.5h | ⬜ — wait 1 week from deploy; check Sentry/console for violations first |
| N1 | Client portal invite: Clerk invitation API + InviteButton component | Medium | 1h | ✅ done (session 6) — `/api/clients/invite` + `InviteButton.tsx`; button on client detail page |
| N2 | Client review notification: email client when content forwarded for review | Medium | 3h | ✅ done (session 7) — Resend installed, `src/lib/email.ts`, wired into `forward-to-client`; set `RESEND_API_KEY` + `RESEND_FROM_EMAIL` in Vercel to activate |
| S1 | Auth on all operator API routes (Stripe, clients CRUD, brand, calendars, connections) | Critical | 4h | ✅ done (session 7) — verifyOperatorAccess added to 20+ routes; TypeScript clean |
| S2 | Dead Supabase auth.admin.inviteUserByEmail in clients/create (was using wrong auth system) | High | 0.5h | ✅ done (session 7) — removed stale Supabase invite code, now Clerk-only |
| S3 | Stale .next/types ghost reference to deleted extract-preferences route (tsc error) | Low | 0.1h | ✅ done (session 7) — deleted .next/types |
| S4 | Content generation routes (generate, generate-image, etc.) still rate-limited-only, no Clerk/webhook auth | Medium | 2h | ⬜ — low risk (n8n calls them; rate limited at 10 req/min); flag for post-launch |
| S5 | `/api/content/items/[item_id]` GET/PATCH/DELETE had no auth — any caller with a UUID could read/edit/delete | Critical | 1h | ✅ done (session 8) — identifyActor gates all three verbs; clients scoped to their own items |
| S6 | deleteClient silently failed if client had content_calendars (FK violation, no CASCADE) | High | 0.5h | ✅ done (session 8) — both server action and API DELETE now delete content_calendars first |
| S7 | Stripe `tier` vs `plan` split — webhook updated `plan` but not `tier`; paid upgrades didn't unlock features | High | 0.5h | ✅ done (session 8) — webhook now writes both `tier` and `plan` on checkout.completed + subscription.updated |
| S8 | Stripe billing had no UI — checkout and portal APIs unreachable from the browser | High | 1h | ✅ done (session 8) — BillingSection.tsx on client detail page (Subscribe / Manage billing) |
| S9 | sendPublishConfirmationEmail existed but was never called — clients got no publish notification | Medium | 0.5h | ✅ done (session 8) — wired into all three publish routes (Instagram / LinkedIn / TikTok) |
| S10 | Pro tier UI showed "40 posts" but tier-config.ts has posts_per_month: 50 | Low | 0.1h | ✅ done (session 8) |
| S11 | Client portal contact link was hardcoded hello@youragency.com | Low | 0.1h | ✅ done (session 8) — now reads NEXT_PUBLIC_CONTACT_EMAIL env var |
| A1 | **Clerk middleware auth-bypass CVE** (GHSA-vqx2-fgx2-5wq9, CRITICAL) — entire auth gate is Clerk middleware | Blocker | 1h | ✅ done (s28) — `@clerk/nextjs` 7.0.11→7.5.2; migrated deprecated `appearance.variables` (colorText→colorForeground etc.); build green |
| A2 | **Next.js middleware-bypass + SSRF CVEs** (GHSA-492v-c6pp-mqqv / -267c / -c4j6) on 16.1.6 | Blocker | 0.5h | ✅ done (s28) — `next` 16.1.6→16.2.9 + `eslint-config-next` synced |
| A3 | **6 unauthenticated `content/*` routes** — `content/[id]` IDOR (GET `select('*')` + PATCH any item), `upload-audio` (anon 25 MB upload, `upsert:true`), `upload-reference-image`/`suggest-directions` (anon Claude/Vision spend + brand leak), `items/create`, `save` | Critical | 1h | ✅ done (s28) — `verifyOperatorAccess` on all 6 (callers verified operator-browser/n8n) |
| A4 | `auth/instagram/refresh` — unauthenticated token-refresh state mutation | High | 0.2h | ✅ done (s28) — `verifyOperatorAccess` added |
| A5 | No HSTS header; CSP missing `object-src`/`base-uri`/`form-action`/`frame-ancestors` | Medium | 0.5h | ✅ done (s28) — HSTS 1yr+subdomains added; CSP directives added (still Report-Only pending nonces) |
| A6 | Unindexed FKs (`generation_jobs.item_id`, `operator_notifications.client_id`, `clients.agency_id`, `deliverables.client_id`) | Medium | 0.5h | ⬜ SQL ready below (operator runs) — hot-path FKs `content_items/social_accounts/brand_profiles.client_id` already indexed |
| A7 | Legacy/orphan tables + vestigial Supabase-Auth RLS (`revision_threads`,`deliverables`,`agencies`,`agency_users`,`knowledge_chunks`,`prompt_templates`) | Low | 1h | ⬜ flagged — policies key on `auth.uid()` (null under Clerk) ⇒ functionally deny-all; drop after confirming no `src/` refs |
| A8 | Broken/orphan pages: `new-video` (calls 4 deleted endpoints) + `content/[id]` (legacy dup of `content/items/[item_id]`) | Low | 1h | ⬜ flagged — remove after operator confirms unlinked; also drop stale `generate-script`/`generate-video` from `proxy.ts` matcher |
| A9 | **Zero automated tests** on a payment-handling, token-storing app | High (post-launch) | 8h | ⬜ flagged — add smoke + auth-gate regression harness (Vitest + route tests) |
| A10 | Remaining `npm audit`: Remotion/esbuild/ws build-chain (5 high) needs `--force`/breaking bump; Remotion likely vestigial since reels = single Seedance video | Low | 1h | ⬜ deferred — not in Vercel request path; remove Remotion deps if unused |

---

## Session log (auto-maintained — append newest at top, never delete history)

### 2026-06-15 — session 28 (full pre-launch audit: security · scalability · software status)
- **Scope:** end-to-end audit verifying *code, not docs* — dependency CVEs, per-route auth coverage across all 88 API routes, CSP/headers, SSRF, live Supabase advisors (security+performance), serverless timeout config, type-check/build health, dead code. Executed every P0 fix in-session; build re-verified green.
- **A1 — Clerk auth-bypass CVE (BLOCKER, fixed).** `@clerk/nextjs ^7.0.11` was in range of GHSA-vqx2-fgx2-5wq9 (CRITICAL "middleware-based route protection bypass") + GHSA-w24r-5266-9c3c. Since the whole auth gate is `clerkMiddleware` in `proxy.ts`, this was a real bypass. `npm audit fix` bumped to **7.5.2**. Breaking change surfaced: Clerk renamed `appearance.variables` keys — migrated `colorText→colorForeground`, `colorTextSecondary→colorMutedForeground`, `colorInputBackground→colorInput`, `colorInputText→colorInputForeground`, `colorTextOnPrimaryBackground→colorPrimaryForeground`, `spacingUnit→spacing`, and removed the now-invalid `layout` block (cosmetic; we render our own Wordmark) in `src/app/login/[[...rest]]/page.tsx`.
- **A2 — Next.js middleware-bypass + SSRF CVEs (BLOCKER, fixed).** `next@16.1.6` carried GHSA-492v-c6pp-mqqv / -267c-6grr-h53f / -36qx-fr4f-26g5 (Middleware/Proxy bypass) + GHSA-c4j6-fc7j-m34r (SSRF via WebSocket upgrades) + image-opt DoS. Bumped **16.1.6→16.2.9** (+ `eslint-config-next` synced). `npm audit`: **2 critical + 9 high + 6 moderate → 0 critical**; remaining highs are all the Remotion/esbuild/ws build-chain (not in the Vercel request path) + `form-data` boundary.
- **A3 — 6 unauthenticated `content/*` routes (CRITICAL, fixed).** Grep of all 88 routes against the auth-gate helpers found these absent: `content/[id]` (GET `select('*')` = IDOR read of any item by UUID; PATCH mutates status/caption/schedule), `content/upload-audio` (anon 25 MB upload, `upsert:true` overwrites any client path, sets any item's `voiceover_url`), `content/upload-reference-image` + `content/suggest-directions` (anon Claude/Vision spend + brand-profile leak), `content/items/create`, `content/save` (anon row insert). Verified callers first: the upload/suggest routes are operator-browser-only (`clients/[id]/content/*`), `items/create` browser-only, `save` has no caller — so `verifyOperatorAccess` (Clerk session OR `x-webhook-secret`) is safe for all. Added the 401 gate to each; also dropped 4 unused `cookies` imports.
- **A4 — `auth/instagram/refresh` (HIGH, fixed).** Unauthenticated POST could force a client's IG token refresh. Added `verifyOperatorAccess`.
- **A5 — security headers (MEDIUM, fixed).** `next.config.ts`: added `Strict-Transport-Security: max-age=31536000; includeSubDomains`; added `frame-ancestors 'none'`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'` to the CSP (still **Report-Only** — enforcement still needs nonces for Next/IntroCurtain inline scripts; that's L3/M-2, unchanged).
- **A6 — DB indexes (MEDIUM, SQL ready).** Performance advisor flags unindexed FKs. Hot-path FKs (`content_items/social_accounts/brand_profiles.client_id`) are already indexed; gaps are on lower-traffic FKs. SQL proposed below for operator.
- **A7 — legacy RLS (LOW, flagged).** Live `pg_policies` read: `revision_threads`/`deliverables` policies gate on `auth.uid()` / `agency_users`, i.e. the **old Supabase-Auth model**. Under Clerk `auth.uid()` is always NULL, so these are functionally deny-all (real access = service role). Not an anon hole — vestigial. Candidate for cleanup with the 4 orphan tables.
- **A8 — dead code (LOW, flagged).** `new-video/page.tsx` calls 4 endpoints that no longer exist (`generate-script`, `generate-video`, `generate-video/status`, `assemble-video` — removed in B-2). `content/[id]/page.tsx` + its API are a legacy duplicate of `content/items/[item_id]`. `proxy.ts` rate-limit matcher still lists the dead `generate-script`/`generate-video`. Left for operator confirm-then-remove (not gating launch; the API is now auth-gated regardless).
- **Scalability notes:** in-memory limiter unchanged (C3 deferred, documented); `generate-carousel` + `calendars/generate` declare `maxDuration=300` ⇒ **confirm Vercel plan = Pro** (Hobby silently caps at 60s — already tracked as H-4).
- **Verified:** `npx tsc --noEmit` clean; `npm run build` green (Next 16.2.9, Turbopack, all routes compile). No behavioural change to legitimate callers (operator UI carries Clerk cookie; n8n carries `x-webhook-secret`).
- **Thesis note:** the audit shows the AI-built portal reaching real production-security parity — patching two same-class middleware-bypass CVEs and closing an unauthenticated-AI-spend/IDOR cluster in one pass — the kind of hardening a human agency would bill a separate security engagement for.

#### A6 — proposed FK index migration (operator runs in Supabase SQL editor; CONCURRENTLY = no table lock)
```sql
-- RUN THIS (one statement at a time; CREATE INDEX CONCURRENTLY cannot run in a txn block)
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_generation_jobs_item_id        ON public.generation_jobs(item_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_operator_notifications_client  ON public.operator_notifications(client_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_clients_agency_id              ON public.clients(agency_id);
CREATE INDEX CONCURRENTLY IF NOT EXISTS idx_deliverables_client_id         ON public.deliverables(client_id);
-- Rollback: DROP INDEX CONCURRENTLY IF EXISTS idx_generation_jobs_item_id, idx_operator_notifications_client, idx_clients_agency_id, idx_deliverables_client_id;
```

### 2026-06-12 — session 26 (dashboard Kanban board — Task #6)
- **Architecture decision (operator-approved): "Full board, resolves on revalidate."** One 7-column Kanban board replaces the 4 hand-rolled queue sections — `Attention | Briefs | Generating | In Review | Client Review | Approved | Discarded`. Dragging a card fires the same server action as its button equivalent; `generating`/`client_review`/`approved`/`discarded` are non-draggable (drop targets only) since those transitions are async or terminal — cards land there naturally on the next dashboard revalidation.
- **`src/app/dashboard/actions.ts` (new)** — `moveItem(itemId, action, notes?)` server action consolidates the 5 existing item-action routes (`approve-brief`, `discard`, `forward-to-client`, `finalize`, `revise-brief`) behind one `assertOperator()`-gated entry point returning `{ok, item?, status?, error?}`. `retry` reuses `approve-brief` (which already resets stuck/failed items and re-fires generation). Calls `revalidatePath('/dashboard')` on every move.
- **`src/app/dashboard/DashboardKanban.tsx` (new)** — dnd-kit board mirroring `CalendarShell`'s sensor config (`PointerSensor` distance:8, `TouchSensor` delay:200, `KeyboardSensor`). `VALID_MOVES` + `ACTION_RESULT` lookup tables are the single source of truth for both the drag-end handler and the per-card buttons, so the two interaction paths can't drift apart. Optimistic update with **compare-and-revert** (only reverts if the item's column/status still equals the just-applied optimistic value — avoids clobbering a newer concurrent change from a background poll). "Revise brief" requires notes, so dropping on its zone opens `ReviseModal` before committing. Existing labeled buttons (`COLUMN_ACTIONS`) remain as the accessible/mobile-parity path on every card.
- **`src/app/dashboard/page.tsx`** (694 → 449 lines) — removed 5 inline server actions + ~220 lines of hand-rolled queue JSX (replaced by `<DashboardKanban columns={kanbanColumns} moveItem={moveItem} />`), removed now-dead `queueBtn` / `PLATFORM_BADGES` / `PLATFORM_COLORS` import. Added `toKanbanItems()` normalizer + 3 new queries (`generatingQueue`, `approvedQueue`, `discardedQueue`, 10-20 rows each). `generatingQueue` explicitly excludes items already surfaced in `attentionQueue` (`updated_at >= stuckCutoff`) so the two arrays never overlap; the stats-row `totalGenerating` count query is untouched.
- **Verified:** `npx tsc --noEmit` clean. `npm run build` green (87/87 static pages, all dynamic routes including `/dashboard` compile). `npx eslint` on the 3 touched files shows 12 findings — all either `@typescript-eslint/no-explicit-any` (Supabase row typing, matches the `Record<string, any>` / `(item: any)` convention used throughout the codebase) or `react-hooks/purity` (`Date.now()` in `stuckCutoff`/`healthDot`, both pre-existing, not introduced this session). Confirmed pre-existing/non-blocking by linting an untouched route file (`revise-brief/route.ts` → 4 identical `any` errors) and by a full production build, neither of which fails on these.
- **Thesis note:** the Kanban board collapses 4 separately-coded queue UIs (each with its own button wiring) into one declarative board driven by 2 lookup tables — fewer code paths to keep in sync as pipeline stages evolve, and the drag interaction removes a click+confirm step from the operator's per-item review loop.
- Repo housekeeping carried over from session 25 (3 zero-byte files: `(items),+`, `,`, `i.status`) — still unactioned, pending operator confirmation before `git clean`.

### 2026-06-11 — session 25 (calendar drag-and-drop reschedule)
- **CalendarShell.tsx now supports drag-and-drop rescheduling**: items can be dragged between days in the month grid via `@dnd-kit/core` (`DndContext`, `PointerSensor`/`TouchSensor`/`KeyboardSensor`, `DragOverlay`). Grid cells extracted to `DroppableDayCell`, items to `DraggableItemChip` (dnd-kit's Rules-of-Hooks requires top-level components, not inline `.map()`).
- **Optimistic update + compare-and-revert**: drop updates local state immediately; `persistReschedule` PATCHes `scheduled_at` via `/api/content/items/[item_id]`, and only reverts on failure if the item's `scheduled_at` still equals the optimistic value (avoids clobbering a newer concurrent edit).
- **Accessible parity**: `ItemDetailPanel` gained a "Reschedule" `<select>` (days-in-month) next to the date display, calling the same persistence path — covers keyboard/screen-reader users and serves as the mobile fallback. `NON_DRAGGABLE_STATUSES` (`published`/`discarded`/`rejected`) gates both the drag and the select.
- Verified: `npx tsc --noEmit` clean; `npx eslint` on the file shows only 3 pre-existing issues (lines 337/484/1405), none introduced by this change.
- **Repo housekeeping flagged (not yet actioned)**: 3 zero-byte shell-artifact files found at root (`(items),+`, `,`, `i.status`) — same class as session 6's L2 cleanup. Left in place pending operator confirmation to delete.
- **Next**: Task #6 — extend the same drag-to-status interaction model to the dashboard review queues (Kanban-style). Architectural proposal pending operator input on `approve-brief`'s async `fireRunGeneration` side effect (a drag to "In Review" can't be instant for brief→generation transitions).

### 2026-06-10 — session 24 (landing elevation pass — /preview-landing rebuilt to premium-agency standard)
- **Research-driven redesign**: multi-agent critique + trend research (Awwwards-tier patterns) + motion-engineering audit ran first; verdict — "the page demonstrates beautifully and proves nothing", hero was a 2022 dark-SaaS template stack, showcase recycled duplicate stock JPGs, tickers were 1.2:1 contrast (invisible), zero social proof, dead cursor-glow code.
- **Library decision: ZERO new dependencies.** No GSAP (~40 kB, duplicates framer-motion), no Three.js (~190 kB for one quad), no Lottie. Everything built on framer-motion 12 + Lenis (already shipped) + ~5 kB hand-rolled WebGL2.
- **New `src/app/_components/landing/` components:** `AuroraBackdrop` (raw WebGL2 domain-warped fBm shader in forest/sage, DPR-capped, 30 fps, off-screen pause, CSS fallback, reduced-motion static frame) · `IntroCurtain` (once-per-session, LCP-safe — covers painted hero, inline-script skip with zero hydration flash) · `HeroV3` (typography-led "You approve. It posts *itself*." with Cormorant italic pivot; 3D pointer-tilt live queue card replaces phone JPG + fake-likes cards) · `TickerV3` (dark surface, scroll-velocity skew) · `ShowcaseV3` (pinned horizontal gallery of 4 CSS-composed demo brands — ARCA/NOIR/TERRA/VELA — transparently labelled "Demo brand"; mobile = native scroll-snap swipe row) · `ManifestoProof` (scroll-scrubbed word-by-word manifesto + count-up stats + outcome rows; replaces Pillars) · `FooterV3` (closing scene: oversized CTA, giant parallax wordmark, socials, local time) · `GrainOverlay` (runtime-generated tile, steps() shimmer) · `CustomCursor` (dot + lagging ring + drag/view labels, pointer:fine only, scoped to #lp3-root).
- **Upgraded in place:** `PhonePipeline` (progress rail + step counter, popLayout cross-fade — no more blank gap between steps, continuous rotateY/y drift, SVG icons replace emoji, "demo" microlabel on metrics) · `BrandPricing` (alert() → inline modal error, featured-lift transform bug fixed via JS-gated whileInView y, Cormorant italic plan lines, ≈€/post lines, folio label) · `SmoothScroll` (Lenis now driven from framer-motion's frame loop — autoRaf:false + frame.update — kills the one-frame scrub lag) · `LandingPageV2` (new spine; old Hero/DualTicker/Showcase/Pillars/FooterV2 deleted; PricingBand contrast fixed; folio numbering 01–05 across sections).
- **Cut on purpose:** Pillars section (inward-facing brand-book copy duplicating Features + Pricing punchlines), dot-grid + blurred-orbs atmosphere ("atmosphere by homeopathy"), fake "412 likes" floating cards (replaced with honest pipeline states: "Caption drafted · just now", "Queued · Tue 09:00").
- **PLACEHOLDERS needing operator decisions before promoting to `/`:** ManifestoProof stats (1200+ posts / <2 min / 0 briefs — confirm or replace), footer social hrefs (#), footer email (hello@skapa.studio), light logo still the CSS-filter hack (export a real light PNG eventually).
- **Verified:** `npm run build` green, `/preview-landing` prerenders static. `/` untouched (still old LandingPage) — preview remains the sandbox.
- Note: the IntroCurtain inline script will appear in CSP reports (script-src 'self', Report-Only) — same class as Next's own bootstrap scripts; CSP needs nonces before enforcement regardless.

### 2026-06-08 — session 23 (launch readiness sweep — user-facing auth + UX fixes)
- **Full launch readiness audit** — traced every user-facing path a real client takes (landing → checkout → success → portal → onboarding → content → sign-out). DB schema verified via Supabase MCP: all 5 migration columns present, all FK constraints are CASCADE.
- **Sign-out added everywhere.** Neither portal (clients) nor dashboard (operator) had any sign-out mechanism — users were permanently stuck logged in. Added Clerk `UserButton` to portal layout header and dashboard nav.
- **ClerkProvider routing fixed.** `<ClerkProvider>` now explicitly sets `signInUrl="/login"`, `signUpUrl="/"`, `afterSignOutUrl="/"`. Without these, Clerk used its own hosted pages or sent users to wrong destinations.
- **Login page `signUpUrl` bug fixed.** `signUpUrl` was pointing to `/signup/success` — clicking "Sign up" on the Clerk widget would show an empty, unconfigured success page. Now correctly points to `/`.
- **Landing nav "Log in" fixed.** Link was pointing to `/portal` (causing a 302 to `/login` via Clerk middleware) — now links directly to `/login`.
- **Session 9 SQL migration confirmed done** — `onboarding_status`, `portal_tutorial_done`, `payment_method`, `client_submission`, `client_submitted_at` all verified present in the live DB. H-8 closed.
- **deleteClient FK safety confirmed** — all child tables have CASCADE delete rules. No FK violations possible.

### 2026-06-08 — session 22 (build fix + checkout unblock + IVA note + middleware rename)
- **Build conflict fixed:** deleted `src/app/auth/callback/page.tsx` — conflicted with `route.ts` in same dir (Next.js Turbopack build was failing with "Conflicting route and page"). `route.ts` is canonical (checks Supabase clients table for operator vs client routing).
- **Checkout 502 fixed:** `customer_update` is only valid when a `customer` ID is provided — we were using `customer_email` (new user path), so Stripe rejected it. Also removed `automatic_tax: { enabled: true }` and `tax_id_collection` (both require Stripe Tax + entity registration in Dashboard). Checkout now works without those; re-add when autónomo registration complete.
- **IVA transparency note added** to `BrandPricing.tsx` pricing section: "All prices in EUR, excluding applicable taxes." No Stripe Tax needed; operator adds it post-registration.
- **`middleware.ts` → `proxy.ts`** (Next.js 16 convention rename). Eliminates the `⚠ The "middleware" file convention is deprecated` build warning. Contents and behaviour identical.
- **B-5 Data Deletion URL live** — `/account/delete` built (session 21), added to Meta App Review submission data.
- **B-9b status:** code fully unblocked, Stripe Tax deferred to entity registration.

### 2026-06-08 — session 21 (ultraplan audit execution — pre-launch hardening)
- **Audit source:** remote ultraplan session produced BLOCKER/HIGH/MEDIUM/LOW findings against the live codebase. Verdict was **NOT READY** with 9 blockers. This session executed every code-level fix; remaining items are operator dashboard actions captured at the bottom of this file.
- **B-2 (BLOCKER) — orphaned ffmpeg-service deleted.** `ffmpeg-service/` folder + `docker-compose.yml` removed. The service held the Supabase service-role key and was open on DO port 3000 (SSRF + service-role exfil surface). Verified zero callers from `src/` (only a stale comment in `generate-reel/route.ts:4`) and zero callers from `n8n/`. The Seedance pipeline at `generate-reel` already replaced it. `/api/content/assemble-video(.*)` removed from `middleware.ts` (route doesn't exist).
- **B-4 (BLOCKER) — generation routes auth-gated.** Added `verifyOperatorAccess(req)` 401 gate to all 7 expensive generation routes: `generate`, `generate-image`, `generate-carousel`, `generate-music`, `generate-sfx`, `generate-voiceover`, `generate-reel`. Routes accept Clerk session OR `x-webhook-secret`. Closed unbounded AI-cost exposure (~€0.10-€3 per call × 10/min × edge nodes = potential daily 5-figure burn).
- **B-9 (BLOCKER) — Stripe IVA/tax compliance.** `checkout-public/route.ts` now sets `automatic_tax: { enabled: true }`, `tax_id_collection: { enabled: true }`, `customer_update: { address: 'auto', name: 'auto' }`, `billing_address_collection: 'required'`. **Operator must enable Stripe Tax in Stripe Dashboard** for this to work + register tax obligation for Spain.
- **H-5 (HIGH) — timing-safe webhook secret comparison.** `auth/instagram/seed/route.ts` switched from `!=` to `timingSafeEqual` Buffer compare (matches the pattern in `webhooks/notify` and `publish-auth.ts`).
- **H-7 (HIGH) — contact form honeypot.** `/api/contact` now silently 200s on submissions with a non-empty `website` field. `ContactSection.tsx` hides the input via offscreen position + `aria-hidden`. Real users never see it; bots fill every field. Also added 5000-char message cap + 200-char name cap.
- **M-4 — Stripe `invoice.payment_failed` + `customer.subscription.paused` webhook handlers.** Both write `clients.subscription_status` (`past_due` / `paused`) and emit `operator_notifications` rows with billing-portal links. Closes the 21-day silent service-continuation window before `customer.subscription.deleted` fires.
- **M-5 — Random suffix on storage paths.** `generate-image` and `generate-carousel` filenames now include `crypto.randomUUID().slice(0,8)` — `${client_id}/${item_id}-${ts}-${suffix}.jpg`. Bucket paths no longer guessable from (client_id, item_id, ±1ms). Carousel switched from `upsert:true` to `upsert:false` so a path collision is a hard fail rather than a silent overwrite.
- **M-6 — WF-GEN HTTP nodes carry `x-webhook-secret`.** Required because of B-4. Added the header to `Generate Caption`, `Generate Image`, `Generate Carousel` nodes (Reel already had it). **Operator must re-import `n8n/WF-GEN — Brief Approval Generation Runner.json` into n8n and re-link the Header Auth credential on the three updated nodes.**
- **M-8 — Dead `src/lib/supabase.ts` deleted.** Confirmed zero imports. Removed to prevent future accidental anon-key client-side leaks.
- **L-1 — 70+ empty shell-artifact files at repo root deleted.** `find . -maxdepth 1 -type f -empty -delete`. Stop noise in `git status`.
- **B-8 — AI-generated content disclosure clause** added to `src/app/terms/page.tsx` section 7. Cites EU AI Act Art. 50 + Meta/TikTok policies; makes the client the publisher-of-record responsible for AI labels/hashtags. Operator decided contract-clause-only (no automated caption append).
- **B-5 prerequisite — `/account/delete` page built** so Meta App Review submission has a working Data Deletion URL. Server-rendered explainer + GDPR Art. 17 framing + a deletion-request form (`DeleteRequestForm.tsx`) that re-uses `/api/contact` with the honeypot. Added to public-routes matcher in `middleware.ts`.
- **Operator action list rewritten** (bottom of file) — sequenced from "blocks launch today" to "first week" to "first month". Every item maps back to a finding in the ultraplan audit.

### 2026-06-07 — session 20 (CEO launch audit + live fixes)
- **Full live-verified audit** (build, Supabase MCP, n8n, IG Graph API, prod endpoints) — docs were stale; reconciled to reality.
- **LAUNCH BLOCKER FIXED — Stripe self-service checkout 500.** Root cause was a code bug, not env: `checkout-public` passed `customer_creation:'always'` in subscription mode (Stripe rejects it). Removed param + added try/catch. Verified locally a session creates. Committed+pushed (`ada64ee`). **After deploy now returns 502 = Vercel STRIPE_SECRET_KEY/PRICE mismatch (different account or test/live).** Exact reason logged in Vercel under `[checkout-public]`.
- **Security: live IG token encrypted at rest** (was plaintext legacy seed). Operator confirmed `TOKEN_ENCRYPTION_KEY` in Vercel; ran one-shot AES-256-GCM encrypt, round-trip verified, DB now `enc:v1:`. New OAuth connections already encrypt automatically.
- **Portal 404 fixed:** calendar linked to non-existent `/portal/content/[item_id]`; now deep-links to `#item-<id>` on the review list (anchor added).
- **Contact route hardened:** 503 when `RESEND_API_KEY` unset, try/catch on send, escape all fields.
- **context.md → v3.1:** real `social_accounts` schema, 15-table reality (4 undocumented), Stripe fix, plaintext-token note, Skapa/Ariata-licence flag.
- **Verified working (no change):** IG token live 27d, 60-day refresh logic correct, multi-client OAuth onboarding complete, auth gates on 30 routes.
- **Operator decisions:** GO LIVE on Stripe + free/discounted **test clients via 100%-off coupon** (`allow_promotion_codes` already on). Webhook NOT yet registered → guided setup pending. IG-only operationally; site advertises all platforms (accepted gap).
- **Operator TODO:** fix Vercel Stripe env (live key+prices+webhook), register webhook → `/api/stripe/webhook`, create live 100%-off coupon, set `SENTRY_DSN`/`ADMIN_EMAIL`, buy Ariata web licence.

### 2026-06-01 — session 9
- **Skapa brand + landing page built:** replaced `/` redirect with a full public marketing page — editorial serif design, terracotta accent, warm off-white palette. `PricingSection` client component triggers Stripe checkout. Nav links to `#pricing` and `#how-it-works`.
- **Self-service Stripe checkout:** new `/api/stripe/checkout-public` route — no auth, takes `{ tier }`, creates Stripe checkout session; Stripe collects customer email. Success URL → `/signup/success`.
- **Stripe webhook updated:** `checkout.session.completed` with `source: 'web_signup'` now creates the client record, empty brand_profile, sends Clerk invite, and fires `new_client_signup` operator notification. Existing operator-created-client flow unchanged.
- **`/signup/success` page:** clean confirmation with 3-step "what happens next" guide.
- **Client onboarding portal:** `/portal/onboarding` — 4-step brand profile form (basics, audience/voice, content pillars, colors). "Skip" sends to portal and marks operator notified. Submission saved as `brand_profiles.client_submission` + fires `brand_draft_submitted` operator notification.
- **Portal home updated:** green welcome banner for new (`pending`) clients with "Set up brand profile" CTA or "wait for manager" option. Profile-submitted confirmation shown if already done. Interactive tutorial (4-step stepper, dismisses via `/api/portal/tutorial-done`).
- **Client layout updated:** now fetches `onboarding_status`, `portal_tutorial_done`, `subscription_status`. Nav shows "Skapa" logo; shows "Set up brand →" button for new clients.
- **Operator dashboard:** new "New clients — onboarding needed" section shown above the recovery queue. Shows name, tier, email (mailto link), onboarding status badge, quick links to brand profile and direct email.
- **Operator brand page:** "Client draft" panel appears when `client_submission` is not null. Shows all submitted fields (company, website, tagline, mission, audience, voice, pillars, colors) with individual "Apply" and "Apply all" buttons. Dismissed per session.
- **Middleware updated:** `/`, `/signup/*`, and `/api/stripe/checkout-public` added to public routes.
- **New columns needed:** see SQL migration below (run in Supabase SQL editor before deploying).

### 2026-06-01 — session 8
- **Full launch audit** — deep codebase sweep beyond the plan, found 7 issues not previously tracked.
- **S5 done:** `GET/PATCH/DELETE /api/content/items/[item_id]` had zero auth. Added `identifyActor` gate: operators access all; clients scoped to their own items; webhook secret accepted; clients cannot delete.
- **S6 done:** `deleteClient` (both server action and API route) silently failed when client had `content_calendars` rows due to a non-CASCADE FK. Added `content_calendars` deletion before `clients` deletion in both places.
- **S7 done:** Stripe webhook `checkout.session.completed` + `customer.subscription.updated` now write `tier` in addition to `plan`, so paid upgrades immediately unlock feature gates. Also write `stripe_customer_id` redundantly in checkout.completed for resilience.
- **S8 done:** Created `BillingSection.tsx` client component on the client detail page. Shows subscription status with "Subscribe →" (opens Stripe checkout for the current tier) or "Manage billing →" (opens Stripe portal). Both call the existing API routes.
- **S9 done:** `sendPublishConfirmationEmail` was built but never called. Wired into all three publish routes (Instagram at all 3 success paths, LinkedIn, TikTok). Fire-and-forget, never blocks.
- **S10 done:** Pro tier UI label corrected from "40 posts" to "50 posts".
- **S11 done:** Client portal "Contact us" mailto hardcoded `hello@youragency.com` — now reads `NEXT_PUBLIC_CONTACT_EMAIL` env var (set it in Vercel).
- **Operator pending:** `RESEND_API_KEY`, `NEXT_PUBLIC_CONTACT_EMAIL`, `SENTRY_DSN`, WF-13 + WF-15 in n8n, Stripe webhook registration.

### 2026-06-01 — session 7
- **N2 done:** installed Resend; created `src/lib/email.ts` with `sendClientReviewEmail` and `sendPublishConfirmationEmail`. Wired into `forward-to-client/route.ts` (fire-and-forget, never blocks). Activate by setting `RESEND_API_KEY` and optionally `RESEND_FROM_EMAIL` in Vercel.
- **Security audit (hard-tester sweep):** full codebase review found 20+ API routes reachable without authentication. Fixed all of them:
  - Stripe checkout + portal: added Clerk `auth()` guard
  - All `clients/`, `brand/`, `calendars/`, `connections/` routes: added `verifyOperatorAccess` (webhook-secret OR Clerk session)
  - Replaced 4 copy-pasted local `verifyWebhookSecret` functions with the canonical `verifyOperatorAccess`
  - Created `verifyOperatorAccess` alias in `publish-auth.ts` (same logic as `verifyPublishAccess`)
- **Dead code removed:** `clients/create` was calling Supabase `auth.admin.inviteUserByEmail` (Supabase auth was replaced by Clerk months ago). Removed + fixed `NEXT_PUBLIC_SITE_URL` → `NEXT_PUBLIC_APP_URL`.
- **TypeScript:** cleared stale `.next/types` ghost reference to deleted `extract-preferences` route. `tsc --noEmit` now returns clean.
- **Remaining gap (S4):** content generation routes (`/api/content/generate*`) are still rate-limited-only (no Clerk/webhook auth). Low risk since n8n calls them and rate limit is 10 req/min. Deferred to post-launch.

### 2026-06-01 — session 6
- **L2 done:** deleted 4 stray empty root-level files (`15`, `Status`, `Extensions),+SELECT`, `console.log(n.name`) — all were shell command artifacts with zero bytes.
- **H3 done (image):** `generate-image/route.ts` now falls back to `fal-ai/nano-banana-pro` (text-to-image, no reference images) if the primary model exhausts retries. Fallback recorded in `generation_jobs.fallback_used` and routing_reason.
- **H3 done (caption):** `generate/route.ts` retries with `claude-sonnet-4-6` if the primary model (Opus) fails, before returning a hard 500. `fallback_used` tracked in generation_jobs.
- **N1 done:** client portal invite was already partially built — `InviteButton.tsx` and `/api/clients/invite` both existed. Fixed the invite route: added Clerk auth gate (was unauthenticated) and switched wrong env var `NEXT_PUBLIC_SITE_URL` → `NEXT_PUBLIC_APP_URL`.
- **N2 flagged:** no client-facing email notification exists when content is forwarded for review (status → client_review). Needs a Resend integration. Added as new plan item N2.

### 2026-06-01 — session 5
- **H1 code-audited:** `extract-learnings` route fully verified — fetches approved+rejected items, runs Claude analysis, writes `learned_preferences` + `approved_examples` + `last_learning_extraction` to DB. Triggered every 5 approvals in PATCH handler, weekly via WF-13, and manually from brand UI. Brand-prompt.ts injects results into every generation. Marked 🔶 (built + wired); only needs a live test run to close.
- **M1 done:** created `/api/clients/[id]/roi-report` (JSON endpoint: published counts, platform/format breakdown, engagement stats, ROI savings estimate vs €200/post traditional agency) + `/clients/[id]/report` (printable server-side page with Stat cards, content mix table, ROI savings section). Added "Report" link to client nav bar.
- **DOC done:** `context.md` rewritten to v3.0 — fixes Clerk (not magic link), RLS enabled (not disabled), Stripe/Sentry complete (not "not started"), IG publishing live (not blocked), WF-12 live, WF-15 new, all new security files documented. Schema section updated with social_accounts + operator_notifications + new columns.

### 2026-06-01 — session 4
- **Sentry client init done:** created `sentry.client.config.ts` — browser-side errors (React crashes, unhandled rejections) now tracked. Closes the Sentry launch gate item. Operator must set `SENTRY_DSN` in Vercel to activate.
- **H2 done:** created `/api/cron/token-refresh` (scans all social_accounts expiring within 10 days; refreshes IG tokens via Instagram API, emits operator_notification for LinkedIn where server-side refresh is unsupported) + `n8n/wf-15-token-refresh.json` (daily 06:00 cron; notifies operator on failures). Import WF-15 in n8n and configure the webhook-secret credential.
- **Plan corrections:** M2 Stripe marked ✅ (checkout + webhook lifecycle + portal were all built but plan was wrong); H1 corrected to 🔶 (route fully implemented, wired into approval flow + n8n WF-13, just needs an end-to-end test run); security audit gate checked (ERRORs = zero).
- **New plan item L3:** CSP enforcement flip — `Content-Security-Policy-Report-Only` in next.config.ts:39 should be switched to `Content-Security-Policy` after ~1 week of Sentry/console monitoring confirms no violations.

### 2026-06-01 — session 3
- **C6 done:** added `src/lib/publish-auth.ts` (`verifyPublishAccess`: webhook-secret OR Clerk session) and wired it into `publish/{instagram,linkedin,tiktok}`. Fixed `publish/schedule` to send the `x-webhook-secret` header (it didn't; `publishing-queue` already did). Operator UI uses the Clerk cookie. Anonymous publish is now rejected. Runtime-verify (401 for anon) after the next deploy.
- **B3 DONE — end-to-end published.** Posted the approved Goiko item live: https://www.instagram.com/p/DZCR-h1jp2c/ (IG id 18095070368525788). DB item flipped to `published`. Brief→published pipeline proven on a real account. This was the central launch-gate item.
- **Found C6:** `/api/publish/*` is unauthenticated (publish succeeded with no auth header — only middleware rate-limiting applies). Added as a Critical follow-up.
- **B3 prep verified.** Goiko token valid (graph.instagram.com `/me`): `goikogrill.tfg`, BUSINESS, user_id `17841433295013988`, 19 posts. Generic `INSTAGRAM_ACCESS_TOKEN` is **dead** (error 190, password change) — use the Goiko token only. Confirmed `17841433295013988` is the right publishing ID (media list returns). Goiko client `466b3276-2ae3-47cd-9240-a24f3176ae37` already has the encrypted token in `social_accounts` (expires 2026-07-04) and **1 approved item with image** ready (`861ece3c-…`). Image URL returns HTTP 200. → Only the live publish remains (awaiting operator confirm — posts publicly).
- **B4 dropped:** video-assembly obsolete (reels now single 15s video). C3 deferred (no Redis).
- **Security fully hardened:** advisor now shows only 2 low WARNs (`vector` ext in public — leave; leaked-password protection — dashboard toggle). The function search_path / bucket-listing / SECURITY DEFINER warnings cleared (operator ran the remaining-WARN SQL).
- ⚠️ Live secrets were pasted in chat — rotate IG app secret + tokens after testing.

### 2026-06-01 — session 2
- **M4 (part):** added opportunistic 30-day pruning of `operator_notifications` on ~10% of `notify` writes (`webhooks/notify/route.ts`) — bounds growth with no cron. Durable pg_cron SQL added below for the operator to run. (No list endpoint consumes these yet; all rows are `read:false`, so retention is time-based.)
- **C5 done:** dashboard now has a "⚠ Needs attention" recovery queue (`dashboard/page.tsx`) surfacing `failed` items (any age) + mid-generation items stuck >15 min. Retry/Discard reuse the existing `approveBrief` server action — which already resets failed/stuck items and re-fires `run-generation` (no new backend needed).
- **C2 done:** IG OAuth `state` is now HMAC-signed + time-limited (`src/lib/oauth-state.ts`, keyed on `WEBHOOK_SECRET`, 10-min TTL). Initiation (`auth/instagram/route.ts`) signs; callback verifies + rejects forged/expired state (closes OAuth CSRF). Note: in-flight old-format flows during deploy will need a re-click.
- **B4 (part):** reconciled `extract-*` duplication. Verified `extract-learnings` is canonical (auth'd, writes `learned_preferences`+`approved_examples`, wired into 3 n8n workflows + brand page + approval trigger). Deleted orphaned, unauthenticated `extract-preferences/route.ts` (referenced by nothing; git-recoverable). Remaining B4: commit the n8n video-assembly workflow JSON (needs operator export from DO).
- Verified B1 live: Supabase security advisor returns **zero ERROR lints**; the 11 tables now show only INFO `rls_enabled_no_policy` (= deny-all intent). `social_accounts` sensitive-column ERROR resolved. → B1 marked ✅ done.
- Confirmed operator completed the deploy: set `TOKEN_ENCRYPTION_KEY`, pushed, ran the RLS migration SQL.
- **C1 done:** added `runFalWithRetry()` in `generate-image/route.ts` (retry 429/5xx/network with backoff + Retry-After; persistent 429 now returns 429 not 500).
- Created `PRODUCTION_MVP_PLAN.md` tracking + memory pointer; committed plan to git.
- ⚠️ Correction queued: `append_approved_example` is still anon-executable because the default `EXECUTE` grant is to `PUBLIC` (last session's revoke targeted anon/authenticated only). See remaining-WARN SQL below.

### 2026-05-31 — session 1
- **Full production audit** (code + live DB + git). Found context.md stale; reconciled real state.
- **Security fix (code, type-clean):** `src/lib/crypto-tokens.ts` AES-256-GCM (key via scrypt(`TOKEN_ENCRYPTION_KEY`), `enc:v1:<iv>:<tag>:<cipher>`, legacy plaintext passthrough). Encrypt on write (`auth/instagram/{callback,seed,refresh}`, `clients/[id]/connections` POST); decrypt on use (`publish/{instagram,linkedin,tiktok}`, `auth/instagram/refresh`, masked displays).
- `GET /api/portal/items` (service-role) + moved 3 portal pages off browser anon queries (B1 prerequisite).
- `env.ts` — `TOKEN_ENCRYPTION_KEY` optional. Delivered RLS deny-all migration SQL.

---

## 🔁 Pending operator actions (post-session-21 ultraplan)

### BLOCK launch today — must do before pitching first paying client
- [ ] **B-1 — Fix Vercel Stripe env mismatch** (currently 502s checkout). In Stripe Dashboard create live `Starter/Growth/Pro` recurring prices, copy `STRIPE_SECRET_KEY` + the three `STRIPE_PRICE_*` ids into Vercel **Production** scope. Redeploy. Verify: `curl -X POST https://skapa-content.vercel.app/api/stripe/checkout-public -H 'content-type: application/json' -d '{"tier":"starter","email":"test@you.com","name":"Test","company":"Test"}'` returns 200 + `{ url: "https://checkout.stripe.com/..." }`.
- [ ] **B-1b — Register Stripe webhook.** Stripe Dashboard → Webhooks → add `https://skapa-content.vercel.app/api/stripe/webhook` listening to `checkout.session.completed`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.paused`, `invoice.payment_failed`. Copy `STRIPE_WEBHOOK_SECRET` to Vercel.
- [ ] **B-3 — Lock down n8n droplet.** SSH `144.126.238.132`, run `ufw status` + `docker ps`. If n8n on port 5678 is internet-reachable: enable `N8N_BASIC_AUTH_ACTIVE=true` + strong password, restrict UFW port 5678 to your office IP, **rotate every credential in n8n's vault** (IG app secret, WEBHOOK_SECRET).
- [ ] **B-3b — DO firewall.** Block port 3000 outright (ffmpeg-service is deleted but port may still be open). `sudo ufw deny 3000`.
- [ ] **B-5 — Meta App Review for IG content publishing.** Meta Developer Console → Skapa app → App Mode = Live → submit `instagram_business_content_publish` for review. Needs: screencast of OAuth + publish flow, Privacy URL (`/privacy` ✓), Terms URL (`/terms` ✓), **Data Deletion URL — does not exist yet, build `/account/delete` or document email process**. Median Meta review = 5-10 business days, ~30% first-try rejection. Without this, **the first non-tester client's IG publish 400s with (#10)**.
- [ ] **B-7 — Buy Ariata Display web licence** from Monotype before the public landing is launched. Self-hosted at `src/app/fonts/AriataDisplayBlack.woff2` — page-view tier licence required.
- [x] **B-8 — AI-disclosure clause added to ToS** (session 21, section 7 of `/terms`).
- [x] **B-9b — Stripe Tax deferred (code-side resolved).** `automatic_tax` + `tax_id_collection` + `customer_update` removed from checkout (session 22). Checkout now works without Stripe Tax. Pricing cards show "All prices in EUR, excluding applicable taxes." Re-enable when registering as autónomo: add back `automatic_tax: { enabled: true }` + register Spain IVA in Stripe Dashboard.
- [ ] **B-5 Data Deletion URL — now live** at `/account/delete` (session 21). Update Meta App Review submission to point to `https://skapa-content.vercel.app/account/delete`.
- [ ] **H-8 — Run session-9 SQL migration** (`PRODUCTION_MVP_PLAN.md` lines 274-287). Adds `onboarding_status`, `portal_tutorial_done`, `payment_method`, `client_submission`, `client_submitted_at`. Web-signup webhook fails silently without these columns. Verify with `select column_name from information_schema.columns where table_name in ('clients','brand_profiles') order by table_name, column_name`.

### First-week hardening
- [ ] **H-1 — Activate WF-15 in n8n.** Import `n8n/wf-15-token-refresh.json`, configure `x-webhook-secret` Header Auth credential, activate workflow, manually fire once. Goiko's IG token expires ~2026-07-04 (~26 days from today). Verify on 2026-06-25 that `social_accounts.token_expires_at` jumps to +60 days.
- [ ] **H-2 — Set `SENTRY_DSN` + `SENTRY_AUTH_TOKEN`** in Vercel Production. Add Sentry alert rule: any `error` event → email to operator inbox.
- [ ] **H-3 — Enable Supabase daily backups + PITR.** Supabase Dashboard → Database → Backups.
- [ ] **H-4 — Confirm Vercel plan = Pro** (Hobby caps serverless at 60s; carousel needs 300s).
- [ ] **H-6 — Set `RESEND_API_KEY`, `RESEND_FROM_EMAIL`, `NEXT_PUBLIC_CONTACT_EMAIL`, `ADMIN_EMAIL`** in Vercel. Domain `skapa.agency` must be DKIM+SPF verified in Resend or mail goes to spam.
- [ ] **M-6 follow-up — Re-import `n8n/WF-GEN — Brief Approval Generation Runner.json`** into n8n. Re-link the Header Auth credential on `Generate Caption`, `Generate Image`, `Generate Carousel` nodes (the placeholder `USE_HEADER_AUTH_CREDENTIAL` is overridden by n8n's credential mechanism — same pattern as the Reel node).

### First-month hardening
- [ ] **H-9 — Sign sub-processor DPAs.** Supabase (dashboard accept), Vercel (team settings), Stripe (settings), Clerk (dashboard), Anthropic (commercial DPA), fal.ai (request), Resend (dashboard). Keep PDFs in a Drive folder.
- [ ] **H-10 — Verify commercial-use rights** for fal.ai (resale clause), ElevenLabs (commercial Music tier), Kling AI (commercial reuse). Document in a one-page note.
- [ ] **B-6 — LinkedIn/TikTok OAuth gap.** Operator-acknowledged: landing page sells all 4 platforms but only IG OAuth exists. First Growth/Pro client who tries to connect LinkedIn/TikTok self-service will hit a dead path. Operator must onboard those clients manually via `POST /api/clients/[id]/connections` for now.
- [ ] **M-1 — Schema drift cleanup.** Supabase: drop undocumented orphan tables (`agencies`, `agency_users`, `knowledge_chunks`, `prompt_templates`) after confirming no `src/` references.
- [ ] **M-3 — `operator_notifications` cron.** Enable `pg_cron` extension + schedule the daily-purge SQL at the end of this file.
- [ ] **M-2 — Flip CSP to enforcement.** After 1 week of zero `csp.violation` in Sentry, rename `Content-Security-Policy-Report-Only` → `Content-Security-Policy` in `next.config.ts:40`.
- [ ] Dashboard toggles: leaked-password protection (Auth).


### M4 — durable notification retention (optional; pg_cron)
```sql
-- One-time purge of old operator notifications
DELETE FROM public.operator_notifications WHERE created_at < now() - interval '30 days';

-- Durable daily retention (enable pg_cron: Dashboard > Database > Extensions)
SELECT cron.schedule(
  'purge-operator-notifications',
  '0 4 * * *',
  $$ DELETE FROM public.operator_notifications WHERE created_at < now() - interval '30 days' $$
);
```

---

## Next critical-path steps (recommended order)

1. **H1 — live test run** — trigger extract-learnings from the Goiko brand profile page (UI button); verify `learned_preferences` + `approved_examples` are written in Supabase. Mark ✅ when confirmed.
2. **N2 — client review notification** — when operator forwards content for client review, the client gets no notification. Add Resend email integration + call it from `/api/content/items/[item_id]/forward-to-client`. Needed before real client onboarding.
3. **M3 — IG analytics ingestion (WF-14)** — connect Instagram Insights API scope; WF-14 workflow is already built and waiting.
4. **L3 — flip CSP to enforcement** — check Sentry/browser console for violations first; then change `Content-Security-Policy-Report-Only` → `Content-Security-Policy` in next.config.ts.
5. **Operator: set `SENTRY_DSN`** in Vercel — activates both server and client error tracking (configs are built and deployed).

---

## Launch readiness gate (must-have before pitching clients)
- [x] RLS enabled + tokens protected (B1 ✅ verified 06-01 · B2 ✅)
- [x] End-to-end pipeline tested to a published post (B3 ✅ live 06-01)
- [x] Approval/review workflow functional (operator + client portal)
- [x] Error handling on critical paths (C1 ✅ · C5 ✅)
- [x] Monitoring/alerting — `sentry.client.config.ts` added (session 4); set `SENTRY_DSN` in Vercel to activate
- [x] Security audit closed — advisor ERRORs = zero (verified 06-01)
- [ ] Brand-learning loop verified (H1) — built + wired; needs a live test run

---

## Reference: where things live
- Token crypto: `src/lib/crypto-tokens.ts` · env validation: `src/lib/env.ts`
- Auth + rate limit: `src/middleware.ts` (Clerk + in-memory limiter)
- Publishing: `src/app/api/publish/{instagram,linkedin,tiktok}/route.ts`
- Portal data feed: `src/app/api/portal/items/route.ts`
- Brand prompt (single source): `src/lib/brand-prompt.ts`
- Calendar engine: `generate-calendar.ts` (pure TS, not n8n)
- n8n workflows: `n8n/` (note: video-assembly JSON missing)
- Landing page: `src/app/page.tsx` (server component) + `src/app/_components/PricingSection.tsx` (client)
- Onboarding: `src/app/(client)/portal/onboarding/page.tsx` + `src/app/api/portal/brand-draft/route.ts`
- Related memory: `production_audit_2026_05.md`, `token_encryption.md`

---

## Session 9 — SQL migration (run before deploying)

```sql
-- New columns for client onboarding tracking
ALTER TABLE clients ADD COLUMN IF NOT EXISTS onboarding_status text DEFAULT 'pending';
-- Values: pending | profile_submitted | complete

ALTER TABLE clients ADD COLUMN IF NOT EXISTS portal_tutorial_done boolean DEFAULT false;

ALTER TABLE clients ADD COLUMN IF NOT EXISTS payment_method text DEFAULT 'stripe';
-- Values: stripe | bank_transfer

-- Client-submitted brand profile draft (stored alongside operator data)
ALTER TABLE brand_profiles ADD COLUMN IF NOT EXISTS client_submission jsonb;
ALTER TABLE brand_profiles ADD COLUMN IF NOT EXISTS client_submitted_at timestamptz;
```
