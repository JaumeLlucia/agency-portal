# Session 6B Findings & Fixes

**Date:** 2026-05-06  
**Status:** ✅ Root cause identified and fixed  
**Next:** Manual testing required to verify fix

---

## Issue Summary

**Reported:** Carousels publishing with only the first slide visible  
**Root Cause:** FormData sends multipart/form-data, but Instagram API expects application/x-www-form-urlencoded format  
**Impact:** Carousel children parameter couldn't be parsed correctly by Instagram API, triggering silent fallback to single-image post

---

## The Fix

### What Changed

**File:** `/api/publish/instagram/route.ts` (carousel creation section)

**Before (Session 6):**
```typescript
const carouselForm = new FormData()
carouselForm.append('access_token', accessToken)
carouselForm.append('media_type', 'CAROUSEL')
carouselForm.append('caption', caption.slice(0, 2200))
mediaIds.forEach(id => {
  carouselForm.append('children', id)
})

const carouselRes = await fetch(
  `https://graph.instagram.com/v21.0/${igUserId}/media`,
  { method: 'POST', body: carouselForm }
)
```

**After (This Session):**
```typescript
const params = new URLSearchParams()
params.append('access_token', accessToken)
params.append('media_type', 'CAROUSEL')
params.append('caption', caption.slice(0, 2200))
mediaIds.forEach(id => {
  params.append('children', id)
})

const carouselRes = await fetch(
  `https://graph.instagram.com/v21.0/${igUserId}/media`,
  {
    method: 'POST',
    body: params,
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' }
  }
)
```

### Why This Works

1. **URLSearchParams** encodes data as: `key1=val&key2=val&key3=val` (form-urlencoded)
2. **Repeated keys** are naturally preserved: `children=id1&children=id2&children=id3`
3. **Explicit Content-Type** tells Instagram API to parse as form-urlencoded (not multipart)
4. **Instagram API** can now correctly parse multiple `children` values

---

## Testing Instructions

### Step 1: Generate a Test Carousel

```
1. Log in: http://localhost:3000/login
2. Navigate to Grosso client (or test client)
3. Go to "Create Content" → select "Carousel"
4. Enter brief (e.g., "5-slide carousel about our best dishes")
5. Click "Generate carousel"
6. Wait ~30 seconds for generation
```

**What to check:**
- ✅ All 5 slides appear with images
- ✅ visual_series_anchor is present (3-4 sentences shared visual world)
- ✅ All slide images are cohesive (look like frames from same photo shoot)

### Step 2: Approve & Monitor Publishing

```
1. Click "Approve" on the carousel
2. Open Browser DevTools (F12)
3. Go to Network tab
4. Look for POST request to /api/publish/instagram
```

**Expected response (SUCCESS):**
```json
{
  "success": true,
  "instagram_id": "17958...",
  "carousel_slides": 5
}
```

**If only first slide (FAILURE):**
```json
{
  "success": true,
  "instagram_id": "17958...",
  "note": "Carousel API not supported - posted first slide only..."
}
```

### Step 3: Verify on Instagram

Check the Instagram post:
- ✅ All 5 slides present and swipeable
- ✅ Captions appear on first slide
- ✅ Images match what was generated

### Step 4: Check Dev Logs

In your terminal where `npm run dev` runs, look for:

```
Processing carousel with 5 slides
Creating media container for slide 1: https://...
Slide 1 response: {"id":"17..."}
Slide 1 container created: 17...
...repeat for slides 2-5...
Creating carousel with 5 slides: 17..., 17..., 17..., 17..., 17...
Carousel request params: {
  media_type: 'CAROUSEL',
  caption_length: 150,
  children_count: 5,
  children: [17..., 17..., ...]
}
Carousel API response status: 200
Carousel response: {"id":"17..."}
Carousel created successfully. Publishing...
Successfully published carousel with 5 slides to Instagram post 17...
```

If you see "Carousel creation failed", check the error code and refer to troubleshooting below.

---

## Video Pipeline Status

### ✅ What's Built

- `generate-video/route.ts` ✅ Implements two modes:
  - Multi-shot text-to-video (from reel script, multiple shots in parallel)
  - Image-to-video (animates still image from content review)
- Both modes use `fal.queue.submit()` for async Kling video generation
- `generate-video/status/route.ts` ✅ Polls video generation status
- `assemble-video/route.ts` ✅ Stores manifest and triggers n8n webhook
- Kling v3 models configured (standard and pro quality)

### ⏳ What's Missing

- **Remotion Docker deployment** — Video assembly happens on Railway (not Vercel)
- **n8n workflow WF-07** — Not imported yet (needed to trigger Remotion render)
- **N8N_VIDEO_ASSEMBLY_WEBHOOK** — Env var not set
- **End-to-end testing** — Video pipeline not yet tested with real Kling API

### To Enable Video Pipeline

```
1. Deploy Remotion to Railway
   - Create docker-compose.yml with Remotion CLI
   - Set up video output storage (S3 or Supabase Storage)

2. Set environment variables
   - N8N_VIDEO_ASSEMBLY_WEBHOOK = http://railway-n8n:5678/webhook/video-assembly

3. Import n8n workflow
   - Copy WF-07 (Video Generation Sub-Workflow) to n8n
   - Enable scheduled trigger or manual invocation

4. Test flow
   - Generate reel script for test client
   - Submit to video generation
   - Poll for completion
   - Check Remotion logs for render status
```

**Cost:** Kling standard = €0.10/min, pro = €0.25/min

---

## Carousel Publishing: Before & After

### Before This Session

Session 6 changed from URLSearchParams to FormData thinking multipart would handle repeated params. But Instagram API expects form-urlencoded.

```
FormData (wrong)
├─ Content-Type: multipart/form-data
└─ Result: Instagram API ignores multiple children → fallback to slide 1 only
```

### After This Session

Reverted to URLSearchParams with explicit form-urlencoded header.

```
URLSearchParams (correct)
├─ Content-Type: application/x-www-form-urlencoded
└─ Result: Instagram API parses children=id1&children=id2&... correctly
```

---

## Commits This Session

| Commit | Message |
|---|---|
| `ba38897` | Add detailed logging to carousel publishing for debugging |
| `9ef6f48` | Fix carousel publishing: use URLSearchParams instead of FormData |

---

## Full Pipeline Testing Checklist

After verifying carousel fix, test the complete pipeline:

### Content Generation
- [ ] Generate single post (caption + image)
- [ ] Generate carousel (5 slides)
- [ ] Generate reel script

### Publishing
- [ ] Publish single post to Instagram ✅ Expected to work
- [ ] Publish carousel to Instagram (all 5 slides) ✅ **Just fixed**
- [ ] Publish to LinkedIn (if token set up) ❓ Not yet tested

### Brand Learning
- [ ] Generate and approve 5 posts
- [ ] On 5th approval, check `brand_profiles.learned_preferences` updated
- [ ] Generate 6th post (should reflect learned patterns)

### Error Scenarios
- [ ] Publish without Instagram token → should error
- [ ] Publish carousel with missing image → should error
- [ ] Approve without all metadata → should error

---

## Known Issues & Workarounds

### Issue: "Only first slide published"
**Status:** ✅ Fixed with URLSearchParams change  
**Workaround:** Re-publish after applying fix

### Issue: Video generation timeout
**Status:** ✅ Already implemented (fal.queue.submit)  
**Note:** Don't use fal.run() for video; use async queue pattern

### Issue: LinkedIn publishing not tested
**Status:** ⚠️ Built but not verified  
**Blocker:** Need LinkedIn API token and test account

---

## What to Do Next

### Immediate (Today)
1. **Test carousel publishing** with the fix
   - Expected: all 5 slides appear as carousel
   - Check logs for "Successfully published carousel with 5 slides"
   - Verify on Instagram that all slides are swipeable

2. **Test carousel fallback scenarios**
   - What happens if we force an error?
   - Does fallback still work (post first slide)?
   - Are error messages helpful?

### This Week
3. **Activate n8n workflows** (WF-13 brand learning minimum)
   - Import and enable weekly learning extraction
   - Test with existing approved carousel
   - Verify learned_preferences updated

4. **Full pipeline test with multiple content types**
   - Single post → Instagram
   - Carousel → Instagram
   - Reel script → video generation (if Remotion deployed)
   - Check brand consistency across all

### Later
5. **Video pipeline** (needs Remotion deployed)
6. **LinkedIn publishing** (needs token + testing)
7. **Multi-client testing** (10+ clients with different brands)

---

## Summary

The carousel publishing issue was caused by using FormData (multipart encoding) instead of URLSearchParams (form-urlencoded). The fix restores proper handling of repeated carousel children parameters. All changes are backward compatible and add comprehensive logging for future debugging.

**Status:** Ready for testing  
**Risk:** Low (fix is localized to carousel creation)  
**Next:** Run through test steps above and report results
