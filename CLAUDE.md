# CLAUDE.md — AI Content Agency Portal
## Executable session protocol. Read top-to-bottom at session start. No exceptions.

---

## 1. SESSION START CHECKLIST (every session)

Run these in order before doing anything else:

- [ ] Read `context.md` — live architecture, schema, workflow states. Never assume from memory.
- [ ] Read `MEMORY.md` at `~/.claude/projects/c--Users-jaume-agency-portal/memory/MEMORY.md` — check for relevant decisions.
- [ ] If `PRODUCTION_MVP_PLAN.md` exists at repo root, read it — it is the active task list and resume point.
- [ ] Confirm context loaded in the first response. If context.md version predates the last significant change, flag it to the operator.

---

## 2. COMMIT PROTOCOL (every code change — no exceptions)

**A git hook at `.git/hooks/commit-msg` will reject vague or empty messages.** Work with it, not around it.

Format:
```
<type>(<scope>): <what changed and why>

Co-Authored-By: RuFlo <ruv@ruv.net>
```

Types: `feat` `fix` `refactor` `chore` `docs` `style`
Scope: file or area — `brand-prompt` · `generate-image` · `calendar` · `stripe` · `n8n` · `landing`

Example: `feat(generate-image): add retry/backoff for fal.ai 429 responses`

**Protocol:**
1. Propose the commit message. Wait for operator confirmation.
2. Run `git commit -m "..."` only after confirmation.
3. Run `git push` only after operator explicitly says to push.
4. Never use single-word or punctuation-only messages (`.` `update` `fix` `changes` `wip`).

---

## 3. MEMORY UPDATE PROTOCOL

After any of the following, update the relevant memory file:
- New Supabase table or column
- New API route or n8n workflow
- Bug fixed that changed a core pattern
- Design decision with lasting effect
- User corrects my approach (write a feedback memory immediately)

Write the memory to `~/.claude/projects/c--Users-jaume-agency-portal/memory/`. Update `MEMORY.md` index.

Also update `context.md` any time:
- Schema changes (tables, columns)
- New API route added
- Workflow status changes (WF-* status table)
- Feature moves from "built" to "live"
- Priority backlog changes

Bump the version header and date in context.md after every update.

---

## 4. TASK ROUTING — INVOKE AUTOMATICALLY

Do not answer from base knowledge when a purpose-built tool or agent exists. Check this table first.

### UI / Frontend / Design
| Task | Action |
|---|---|
| New React component, UI section, card, layout | `ToolSearch("select:mcp__magic__21st_magic_component_builder")` then call it |
| Landing page — layout ideas, visual direction | `ToolSearch("select:mcp__magic__21st_magic_component_inspiration")` first, then build |
| Refine / improve an existing component | `ToolSearch("select:mcp__magic__21st_magic_component_refiner")` |
| Logo or brand asset search | `ToolSearch("select:mcp__magic__logo_search")` |
| Design work, decks, presentations | `mcp__claude_ai_Canva__*` tools |
| Codebase exploration (3+ files) | Spawn `Explore` subagent |

### Content & Marketing
| Task | Agent |
|---|---|
| New client brand onboarding | `Brand Guardian` |
| Cross-platform content campaign | `Social Media Strategist` |
| Instagram strategy, hashtags, feed | `Instagram Curator` |
| LinkedIn voice / thought leadership | `LinkedIn Content Creator` |
| TikTok / Reels hooks + strategy | `TikTok Strategist` |
| Carousel narrative arc | `Carousel Growth Engine` |
| Monthly editorial calendar | `Content Creator` |

### Image & Video
| Task | Agent |
|---|---|
| fal.ai prompt audit / art direction | `Image Prompt Engineer` |
| Visual narrative across a series | `Visual Storyteller` |
| Reel export, Remotion workflow | `Short-Video Editing Coach` |
| Reel script hooks + retention | `Video Optimization Specialist` |

### Analytics & Growth
| Task | Agent |
|---|---|
| Growth experiments, ROI, unit economics | `Growth Hacker` |
| Platform analytics, dashboards | `Analytics Reporter` |

### Architecture & Infrastructure
| Task | Tool / Agent |
|---|---|
| n8n pipeline design | `Agents Orchestrator` agent |
| Supabase SQL queries / migrations | `mcp__claude_ai_Supabase__execute_sql` |
| Supabase schema inspection | `mcp__claude_ai_Supabase__list_tables` |

### Business / Sales
| Task | Agent |
|---|---|
| Client proposals, pricing | `Proposal Strategist` |
| Multi-client portfolio planning | `Studio Producer` |

### Productivity
| Task | Tool |
|---|---|
| Draft email | `mcp__claude_ai_Gmail__create_draft` |
| Schedule / find meeting time | `mcp__claude_ai_Google_Calendar__*` |
| File search or management | `mcp__claude_ai_Google_Drive__*` |

---

## 5. MARKITDOWN (active)

The `PreToolUse` Read hook converts `.pdf` `.docx` `.pptx` `.xlsx` `.epub` to Markdown automatically before reading. Verified working: markitdown v0.1.6. Just `Read` the file — no extra steps.

---

## 6. PROJECT IDENTITY

Solo-operated AI content agency. One operator, multiple client brands. Monthly retainer: fully automated social content — captions, images, carousels, reels — AI-generated, operator-reviewed, platform-published.

**Stack:** Next.js 16 (App Router, TypeScript) · Supabase · n8n on Digital Ocean · Vercel · Clerk auth · Stripe billing · Sentry monitoring

**URLs:**
- Production: https://agency-portal-chi.vercel.app
- n8n: 144.126.238.132:5678

**Academic context:** Final thesis — demonstrating AI replaces human-led agency services.

**Pricing:** Starter €299 (8 posts/mo, Instagram) · Growth €599 (20 posts, 2 platforms) · Pro €999 (40 posts, all platforms + reels)

---

## 7. DEVELOPMENT RULES (never break these)

- Read existing files before writing — never assume file contents
- Brand context → always from `@/lib/brand-prompt`. Never inline brand logic.
- `content_items.id` → always `crypto.randomUUID()` upfront. Never rely on `.select()` after insert.
- Supabase in API routes → always `SUPABASE_SERVICE_ROLE_KEY`, never anon key.
- OAuth tokens → always `encryptToken()` on write, `decryptToken()` on read.
- Publish endpoints → always call `verifyPublishAccess(req)` first.
- RLS enabled on all 11 tables → never disable it. New tables need `ENABLE ROW LEVEL SECURITY`.
- JSON from AI → always use the `extractJSON()` robust extraction pattern.
- Video generation → never use synchronous `fal.run()` — use `fal.queue.submit()` + poll.
- `spoken_line` in reel scripts → NEVER include `:` `;` `( )` — ElevenLabs reads them literally.

---

## 8. SQL & INFRA CHANGES

- Propose SQL with `-- RUN THIS` prefix. Operator runs in Supabase SQL editor.
- For n8n: edit JSON files in `n8n/` and describe changes. Operator imports.
- For Vercel: `git push` triggers auto-deploy. Always remind operator to push.
- Always include rollback SQL for destructive migrations.

---

## 9. SUBAGENT POLICY

- Use subagents for parallel, independent work only (different files or systems).
- Never use subagents for sequential work or anything touching the same files.
- Use `Explore` subagent for open-ended codebase searches spanning 3+ files.

---

## 10. ACADEMIC DOCUMENTATION

Note thesis relevance in commit messages and code comments where non-obvious: how the change reduces human intervention, improves quality consistency, or demonstrates cost efficiency.
