# Thesis Context Document — AI Content Agency Portal
**For use when writing the Theoretical Framework and Methodology sections**
Version 2.0 — March 2026

---

## 1. Research Question and Purpose

The prototype exists to answer one central question:

> **To what extent can a multi-agent AI system replace the core service delivery of a human-led social media content agency — producing brand-consistent, platform-optimised content at scale — while maintaining acceptable quality and reducing marginal cost to near zero?**

This is the operational translation of the TFG's primary hypothesis: that it is possible to construct a competitive and functionally independent service firm using existing AI technologies with minimal strategic human oversight.

The traditional content agency model is labour-intensive. A human team handles client onboarding, brand strategy, creative direction, copywriting, graphic design, scheduling, and community management. Each additional client linearly increases headcount and cost. The hypothesis driving this research is that the current generation of large language models (LLMs), vision-language models, and text-to-image diffusion models is sufficiently capable to automate all creative and operational tasks, with a single human operator serving primarily as a reviewer rather than a producer.

The prototype is not a theoretical exercise. It is a deployed, functional system at https://agency-portal-chi.vercel.app that can onboard real clients, generate and store content, and publish to social platforms. Every design decision is constrained by operational viability, not just technical demonstration.

---

## 2. Connection to Theoretical Framework

The prototype directly instantiates four concepts from the literature:

### 2.1 Autonomous Business Models (ABMs)
Following Bohnsack and de Wet (2025) and Gassmann and Wincent (2022), the prototype models a firm where agentic systems serve as the primary executors of value creation and delivery. The human operator's role is reduced to high-level strategic oversight: brand setup, calendar approval, and content quality gating. The AI executes all production work. This is an empirical test of the ABM concept in a specific service vertical (content marketing).

### 2.2 Multi-Agent Orchestration
Following Ali Yuksel et al. (2022), the system deploys six specialised agents — Brand Intelligence, Calendar, Caption, Image, Video, and Publishing — each with a defined input contract, a specific AI model, and a defined output. Rather than using a pre-built orchestration framework (LangGraph, CrewAI), the prototype uses a custom orchestration layer (Next.js API routes + n8n) where agents communicate through a shared data layer (the brand profile in Supabase). This is a pragmatic architecture designed for reliability and debuggability over theoretical elegance, and its trade-offs are themselves a finding of the research.

### 2.3 Human-in-the-Loop Governance
Following Mitchell et al. (2025), the prototype deliberately maintains human oversight at three checkpoints (brand setup, calendar approval, content approval) rather than pursuing full autonomy. This architecture allows the research to evaluate whether selective human oversight is sufficient to maintain output quality — a more productive question than whether full autonomy is achievable or desirable.

### 2.4 The Technological Gap
The thesis's secondary hypothesis is that an integrated multi-agent workflow generates significantly higher operational efficiency than isolated AI tools. The prototype addresses this directly: using standalone tools like ChatGPT or Midjourney requires a human to manually chain context, generate each piece individually, and ensure brand consistency by hand. The prototype's brand learning loop and shared brand DNA layer automate exactly this integration. The gap between isolated tool use and integrated pipeline is quantifiable both in operator time and output consistency.

---

## 3. Business Model and Pricing

The system models a solo-operated AI content agency. A single operator manages multiple client brands. Each client pays a monthly retainer for a fully automated content service:

| Tier | Price | Volume | Platforms | Formats |
|---|---|---|---|---|
| Starter | €299/month | 8 posts/month | Instagram | Static images + captions |
| Growth | €599/month | 20 posts/month | Instagram + LinkedIn | + Carousels |
| Pro | €999/month | 40 posts/month | All platforms | + Reels + Video |

The pricing model is central to the research economics: at traditional agency rates, producing 40 posts/month of professional quality across four platforms would require at minimum a creative director, a copywriter, and a graphic designer — a team whose combined cost far exceeds €999/month. The prototype attempts to demonstrate that AI can close this gap, delivering comparable output at a fraction of the cost.

This comparison is used in the thesis's evaluation chapter to quantify the shift in firm economics.

---

## 4. System Architecture

The prototype is built on four infrastructure layers, each representing a deliberate architectural decision:

### 4.1 Application Layer — Next.js on Vercel
The operator-facing interface is a Next.js 16 application (App Router, TypeScript) deployed on Vercel. It provides a client management dashboard, brand profile management, a content creation and review interface, and a lightweight client portal where brand owners can view their calendar and approved content.

The choice of Next.js is methodologically relevant: API routes and server-side rendering mean that AI orchestration logic lives close to the data layer, avoiding the latency and complexity of a separate backend service. This is a pragmatic decision that reflects how a real startup would build this system today.

### 4.2 Database Layer — Supabase (PostgreSQL)
All persistent state lives in Supabase. The primary tables are:

**`clients`** — brand identity: name, tier, industry, and the brand owner's auth account link.

**`brand_profiles`** — the most important table in the system. This is the structured representation of everything the AI agents know about a brand. It holds not just static inputs (voice adjectives, content pillars, visual style, colors) but dynamically learned knowledge:
- `approved_examples` (JSONB): the last 5 approved posts per platform, used as few-shot examples in every generation prompt
- `learned_preferences` (TEXT): AI-extracted writing rules derived from the operator's approval history — a growing body of brand-specific instructions that improves with every approved post
- `brand_images` (JSONB): brand asset photos with Claude Vision's text analysis of each, injected into generation prompts
- `platform_notes`: enriched vocabulary and tone notes extracted from the brand's own website

**`content_items`** — one row per generated piece of content. Stores captions, hashtags, image URLs, video URLs, status (in_review / approved / published), and rich metadata (carousel slide data, reel scripts). The status field is the human-in-the-loop checkpoint.

**`generation_jobs`** — an audit log of every AI call: model used, token counts, cost in EUR, trigger source (operator / n8n / client). This table is the primary data source for the cost analysis.

### 4.3 Automation Layer — n8n on Railway
n8n is an open-source workflow automation platform, self-hosted on Railway (a cloud hosting provider). It handles scheduled and event-driven orchestration that is not practical to trigger from a serverless environment:

- Monthly calendar generation: on the 1st of each month, generates a 30-day content topic plan for each active client
- Daily content trigger: wakes up each morning, checks the calendar, and fires generation requests for that day's content
- Weekly brand learning: every Monday, iterates over all active clients and fires the learning extraction endpoint
- Publishing queue: polls for approved content past its scheduled time and dispatches to Instagram and LinkedIn APIs
- Video assembly: receives a webhook when all video clips and voiceover are ready, triggers the final assembly

The use of n8n is architecturally significant for the thesis. Serverless functions on Vercel have a 60-second execution timeout, which is insufficient for operations like video generation (2–5 minutes per clip) or iterating over 15+ clients sequentially. n8n provides a persistent, stateful execution environment. This constraint, and its architectural solution, is a concrete finding about what is required to build production-grade AI automation in 2026.

### 4.4 AI Services Layer
The system integrates multiple specialised AI services, each chosen for a specific capability:

| Service | Role | Model |
|---|---|---|
| Anthropic Claude | Caption generation, brand learning extraction, website enrichment, reel scripting | Claude Sonnet 4.6 |
| Anthropic Claude | Visual analysis of brand images | Claude Sonnet 4.6 (vision) |
| fal.ai / Flux | Text-to-image generation | Flux Pro (quality) / Flux Schnell (speed) |
| ElevenLabs | Text-to-speech voiceover | API v2 |
| Kling (via fal.ai) | AI video clip generation | Kling v1 |
| Remotion | Programmatic video assembly | Docker service |

The multi-model strategy — using different models for different tasks based on cost-quality trade-offs — reflects how a production AI agency would operate at scale. This is itself a finding: no single model is optimal for all tasks; system design requires model routing decisions.

---

## 5. The Multi-Agent Pipeline

The prototype implements a sequential multi-agent architecture. Each agent is a distinct AI call with a specialised prompt and a well-defined output contract. They are coordinated by Next.js API routes and n8n workflows.

### Agent 1: Brand Intelligence Agent
**Trigger:** Manual (operator) or automated (n8n weekly schedule)

**Task:** Understand what makes a brand unique and translate that into structured, reusable AI instructions.

This agent has two sub-capabilities:

*Website enrichment* — given the brand's website URL, Claude fetches the page content, strips HTML, and extracts: tagline, mission statement, target audience description, brand voice hints, key messages, native vocabulary, content themes, and tone notes. This enriches the brand profile and is injected into all subsequent generation prompts, ensuring the AI writes in the brand's own voice.

*Learning extraction* — given the last 10 approved content items, Claude analyses what the operator has consistently approved and extracts 6–10 specific writing rules (for example: "Always open with a question that speaks to the reader's Sunday routine", "Never use the word 'authentic'", "End every caption with an invitation, not a command"). These rules accumulate in `brand_profiles.learned_preferences` and are injected into every generation prompt. This creates a feedback loop: the more the operator approves, the more accurately the AI learns what this specific operator considers good for this specific brand.

**Thesis relevance:** This agent directly addresses the claim in the literature that AI systems can perform autonomous optimisation through feedback loops (Ali Yuksel et al., 2022). The learning loop is empirically observable — the `learned_preferences` column accumulates specific rules over time, and the quality of generated content can be evaluated before and after.

### Agent 2: Calendar Agent
**Trigger:** n8n monthly schedule (1st of each month)

**Task:** Generate a 30-day content calendar — one topic per scheduled post — that balances the brand's content pillars, avoids repetition, and maps to seasonal or culturally relevant moments.

The agent receives the brand's content pillars, the previous month's topics, and the target volume and platform mix. It outputs a structured JSON calendar stored in `content_calendars`. A human checkpoint exists here: the operator reviews and edits calendar topics before content generation fires. This ensures strategic direction is human-controlled even when execution is automated.

**Thesis relevance:** This represents the "strategic oversight" layer of the ABM model. The research question is whether monthly calendar review is sufficient strategic intervention, or whether more frequent oversight is needed.

### Agent 3: Caption Agent
**Trigger:** Operator action or n8n daily schedule

**Task:** Write a platform-optimised social media caption, generate hashtag sets, and produce a detailed image brief (prompt) for the image generation step.

This is the most complex agent in the system. It receives a comprehensive "Brand DNA Card" assembled by `src/lib/brand-prompt.ts` that includes: brand identity and mission, audience description, voice adjectives translated into specific writing guidance (e.g. "Warm" becomes "speak as if you are writing to a close friend who just asked for a recommendation"), content pillars, visual style, forbidden words, CTA preferences, the last 5 approved posts as few-shot examples, and all learned preferences.

For carousels, the agent produces a `visual_series_anchor` — a 2–3 sentence description of the shared visual world for all slides (same location, lighting, color palette, style). This anchor is injected into every subsequent slide's image generation, so the carousel reads as a coherent photo essay.

For reels, the agent produces a structured script with hook, body, CTA, and voiceover notes, which passes to the Video Agent.

### Agent 4: Image Agent
**Trigger:** Operator action (after caption review)

**Task:** Generate a brand-consistent photographic image from the Caption Agent's image prompt.

The image prompt produced by Claude is a photographer's brief — a structured instruction covering subject, setting, lighting character, color story expressed as photographic language, composition, mood, and a named style reference (e.g. "Gentl & Hyers editorial documentary style"). This prompt is then enriched by `buildBrandedImagePrompt()` in `brand-prompt.ts`, which layers brand-specific art direction, platform framing constraints, and industry photography conventions.

The system also generates a negative prompt — a list of visual attributes to explicitly exclude — including stock photo aesthetics, artificial lighting, visible text, and industry-specific negatives (for restaurant clients: "perfectly symmetrical plating, fake steam, commercial food styling").

When brand visual assets have been uploaded, Claude also receives actual brand photographs as vision inputs, grounding prompts in the brand's genuine visual identity rather than a text description.

Images are generated via fal.ai's Flux model (Pro tier at €0.05/image for quality, Schnell at €0.003/image for previews) and stored in Supabase Storage.

**Thesis relevance:** The visual context system — passing real brand photos to Claude Vision before prompting the image model — demonstrates that the gap between "AI-generated content" and "brand-consistent content" can be bridged through architectural choices rather than just model capability.

### Agent 5: Video Agent (partially implemented)
**Trigger:** Operator action

**Task:** Generate short video clips from still images using motion prompting (Kling via fal.ai), produce voiceover audio (ElevenLabs), and assemble the final reel (Remotion in a Docker container).

This pipeline uses an async queue pattern because video generation (2–5 minutes per clip) exceeds Vercel's 60-second serverless timeout: `fal.queue.submit()` submits the job and immediately returns a job ID; a webhook callback retrieves the result when complete.

Note: as of March 2026, this pipeline exists in code but has not been fully end-to-end tested. Agents 1–4 (caption + image) are the validated core.

### Agent 6: Publishing Agent
**Trigger:** n8n publishing queue

**Task:** Publish approved content to the appropriate social platform at the scheduled time.

Calls the Instagram Graph API or LinkedIn API with the stored caption, hashtags, and media URL. Updates `content_items.status` to `published`. Currently blocked on OAuth token setup for a real demo account.

---

## 6. Human-in-the-Loop Design

A deliberate design principle of the prototype is that human oversight is maintained at every strategically meaningful point, while all labour-intensive production work is automated. The human operator's role is reduced to decisions, not execution.

The three human checkpoints are:

**1. Brand setup:** The operator fills in the brand profile — voice adjectives, content pillars, visual style, forbidden topics. This is a one-time setup. The website enrichment agent can partially automate this step, but the operator validates and corrects the output.

**2. Calendar approval:** Before content is generated, the operator reviews the monthly topic plan. Topics can be edited, reordered, or replaced. This ensures strategic direction remains human-controlled even when execution is automated.

**3. Content approval:** Every generated piece of content enters an `in_review` state. The operator reads the caption, inspects the image, and either approves (triggering the learning loop and scheduling for publication) or requests a revision with notes. This checkpoint serves both quality control and data generation — every approval teaches the system more about the brand.

This architecture maps directly to what Mitchell et al. (2025) call "human-in-the-loop" systems: the AI handles all generative and repetitive tasks, while humans retain decision authority over brand strategy and quality gates. The research question is whether this level of oversight is sufficient to maintain output quality, or whether more frequent intervention is required.

---

## 7. Brand Learning Loop — The Central Innovation

The feature that most distinguishes this system from a simple "generate a post" tool is the brand learning loop. It addresses a fundamental problem in AI-generated content: generic output that does not improve over time.

The loop works as follows:

1. The operator approves a piece of content (explicit positive signal)
2. The approved post is added to `brand_profiles.approved_examples` (few-shot examples for next generation)
3. Every 5 approvals, the Brand Intelligence Agent analyses all approved posts and extracts specific writing rules into `brand_profiles.learned_preferences`
4. These rules are injected into every subsequent generation prompt
5. On revision, the operator's revision notes are stored and can be used to steer future generation

This means the system gets measurably better at generating on-brand content over time, without any human needing to re-prompt or reconfigure anything. The research implication is significant: if the system can demonstrate quality improvement over a 30–60 day period as the learned_preferences accumulate, it provides evidence that AI-generated content can approach the consistency of a trained human copywriter.

The learning loop also addresses a key concern in the literature about AI systems and enterprise alignment (Rittelmeyer and Sandkuhl, 2021): the system does not just execute tasks in isolation, it continuously adapts to the brand's specific context through the approval signal.

---

## 8. Cost Model and Research Data

The `generation_jobs` table logs every AI call with token counts and EUR cost. This enables a precise cost analysis per client per month — one of the primary quantitative research outputs.

Approximate costs based on current pricing:

| Task | Model | Estimated cost |
|---|---|---|
| Caption generation (single post) | Claude Sonnet 4.6 | ~€0.002–0.005 |
| Caption generation (carousel, 5 slides) | Claude Sonnet 4.6 | ~€0.008–0.015 |
| Image generation (Flux Pro) | fal.ai | €0.05/image |
| Image generation (Flux Schnell) | fal.ai | €0.003/image |
| Brand learning extraction | Claude Sonnet 4.6 | ~€0.003/run |
| Voiceover (30s reel) | ElevenLabs | ~€0.02 |
| Video clip generation | Kling via fal.ai | ~€0.06/clip |

For a Growth tier client (20 posts/month, mix of static and carousel): estimated AI cost approximately €1.50–3.00/month, against a €599/month retainer. This margin is the quantitative centrepiece of the thesis's firm economics analysis.

A traditional human team delivering 20 posts/month across two platforms (copywriter + designer, even at entry-level rates) would cost a minimum of €2,000–4,000/month at market rates. The prototype demonstrates a cost compression factor of roughly 1,000×.

---

## 9. Key Technical Constraints as Research Findings

These constraints shaped architectural choices and are themselves findings relevant to the Methodology:

**Serverless timeout (60 seconds on Vercel):** All long-running operations must use async patterns. n8n fills this role for scheduled workflows. Video generation uses a queue-submit / poll pattern. This is not a prototype limitation but a real constraint in all production cloud architectures using serverless functions.

**JSON parsing robustness:** LLMs frequently wrap structured JSON output in explanatory prose. The system uses a two-pass extraction function (direct parse first, then outermost `{}` boundary scan). This pattern is a pragmatic engineering finding: reliable pipelines on top of generative models require defensive parsing.

**Brand context as shared library:** All AI prompting passes through a single file (`src/lib/brand-prompt.ts`). This ensures that improvements to the brand representation automatically propagate to all generation endpoints, and makes the AI prompting strategy auditable and testable in isolation. The architectural principle is that brand identity must be a first-class concern in the system design, not an afterthought added to individual prompts.

**Multi-model routing:** The system routes different tasks to different models based on cost-quality trade-offs. Claude Sonnet handles complex brand-aware generation. A cheaper model (Deepseek V3) is wired as a fallback for high-volume simple posts where brand context is already fully embedded in the prompt. This reflects how a production AI agency would optimise costs at scale.

**Visual context via vision models:** Rather than describing brand aesthetics in text alone, the system passes actual brand photographs as vision inputs to Claude. The model can see what the brand looks like before generating content. This bridges the gap between text-described brand identity and visual brand reality.

---

## 10. Methodology: How the Prototype Will Be Evaluated

The thesis evaluation follows a comparative methodology:

### 10.1 Operational Efficiency Metrics
- Time-to-content: from calendar approval to published post. Prototype target: under 5 minutes per post (excluding image/video generation time), versus 60–120 minutes for a human team.
- Operator time per client per month: time spent in the review queue versus time a human account manager would spend producing the same content.
- Throughput: maximum clients manageable by one operator. Hypothesis: 15–20+ brands simultaneously versus 3–5 for a human team.

### 10.2 Output Quality Metrics
- Brand consistency score: assessed against the brand brief by a blind human evaluator (does the output match the voice, visual style, and content pillars defined in the brief?)
- Caption quality score: assessed by a panel using standard social media content quality criteria (hook strength, CTA clarity, readability, platform appropriateness)
- Visual quality score: assessed for brand consistency, photographic quality, and platform framing

### 10.3 Learning Loop Improvement
- Quality scores for content generated before and after 20 approvals (before and after the learning loop has run 4 extraction cycles)
- Word-level analysis of `learned_preferences` to verify that specific, actionable rules are being extracted

### 10.4 Cost Analysis
- Per-client AI cost (from `generation_jobs` table) versus tier pricing
- Per-post cost comparison: prototype versus traditional agency rates
- Cost per client at scale (1, 5, 15 clients — to demonstrate near-zero marginal cost)

### 10.5 Limitations to Acknowledge
The prototype does not evaluate:
- Community management and comment responses (requires different AI architecture)
- Trend monitoring and reactive content
- A/B testing and performance optimisation based on engagement data
- Full autonomy without any human review
- Enterprise-scale (100+ clients) without infrastructure changes
- Actual published engagement metrics (the prototype stops at publishing; downstream performance measurement would require a longitudinal study)

---

## 11. What the Prototype Demonstrates for the Thesis

By the end of prototype development, the system provides empirical evidence for:

1. **Full content pipeline automation:** From brand briefing to generated caption + image, without human writing or design work
2. **Brand consistency at scale:** A single brand profile drives generation across unlimited content items, maintaining voice and visual coherence
3. **Improving quality over time:** The learning loop means approved content raises the quality baseline for future generation — AI systems can adapt to specific brand contexts without manual reconfiguration
4. **Multi-format capability:** Static posts, multi-slide carousels, and reel scripts — all formats required by modern social media strategy
5. **Operator efficiency:** One operator can manage 15+ client brands, with their time spent reviewing rather than producing
6. **Transparent economics:** Every AI call is logged with cost data, enabling precise ROI calculation and comparison with human-led benchmarks
7. **Integrated workflow superiority:** The system demonstrates measurably higher efficiency than isolated AI tool use by automating the context-chaining, brand-consistency enforcement, and learning that a human would otherwise perform manually

---

## 12. Research Positioning Within the Literature

This prototype sits at the intersection of several active research areas:

**Autonomous Business Models:** The system is a concrete instantiation of Gassmann and Wincent's (2022) "non-human enterprise" concept — a firm where agentic systems are primary executors of value delivery. The three-checkpoint model represents the "high-level strategic oversight" retained by the human operator.

**Multi-agent systems and self-optimisation:** The brand learning loop is an empirical implementation of the feedback-loop self-optimisation described by Ali Yuksel et al. (2022). The system does not require manual reconfiguration; it improves through the signal of operator approvals.

**Synthetic competition and firm economics:** The cost model directly addresses Bohnsack and de Wet's (2025) concept of how agentic AI alters the fundamental economics of a firm. The near-zero marginal cost per additional client (€1.50–3.00/month in AI API costs) versus the linear cost scaling of a human team is the thesis's central economic finding.

**Labor substitution:** The system provides a case study for the task-based substitution analysis of Acemoglu et al. (2022). The specific tasks eliminated (copywriting, graphic design, scheduling) and the specific tasks retained (brand strategy, quality approval) are empirically observable in the prototype's design.

**Human-in-the-loop governance:** The three-checkpoint model provides an empirical test case for the governance frameworks described by Mitchell et al. (2025): whether selective human oversight at strategic points is sufficient to maintain output quality and alignment.

---

## 13. Technical Implementation Notes (for Methodology Section Appendix)

**Stack summary:** Next.js 16 / TypeScript / Supabase (PostgreSQL + Storage) / n8n on Railway / Vercel / Anthropic Claude Sonnet 4.6 / fal.ai Flux / ElevenLabs / Kling

**Production URL:** https://agency-portal-chi.vercel.app

**Repository:** GitHub (private) — agency-portal

**Key source files for documentation:**
- `src/lib/brand-prompt.ts` — complete AI prompting strategy (Brand DNA Card, visual mood board, system prompts)
- `src/app/api/content/generate/route.ts` — caption generation pipeline
- `src/app/api/brand/extract-learnings/route.ts` — learning loop implementation
- `src/app/api/brand/enrich-from-url/route.ts` — website enrichment agent
- `n8n/workflow-1-monthly-calendar.json` — calendar generation automation
- `n8n/workflow-4-brand-learning.json` — weekly brand learning automation

**Current build status as of March 2026:**
- Core pipeline (brand setup → calendar → caption generation → image generation → review → approval) is fully functional and has been tested with the Grosso Napoletano test client
- Brand learning loop (learning extraction + website enrichment) is built and partially tested
- Publishing to Instagram/LinkedIn is built but blocked on OAuth token setup for a demo account
- Video/reel pipeline is architecturally complete but not end-to-end tested
- n8n automation workflows are built and imported; full scheduled runs not yet validated at scale

---

*This document was compiled from the project's academic proposal (Task 1, March 2026), architecture documentation, session logs, and codebase. It is intended as the primary reference for writing the Theoretical Framework and Methodology sections of the thesis.*
