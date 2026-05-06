# Carousel Publishing Diagnostic Guide

## Context

The carousel publishing feature should post all 5 slides as a single carousel to Instagram. However, reports indicate only the first slide is being published. This guide walks through diagnosing and testing the issue.

## What We Know

- **Session 5**: Verified carousel publishing works with all 5 slides ✅
- **Session 6**: Applied FormData fix for Instagram Graph API v21.0 carousel creation ✅
- **Current Issue**: "Only first slide gets published"
- **Possible Root Cause**: Carousel API creation is failing, triggering automatic fallback to single-image post

## How Carousel Publishing Works

```
1. Generate carousel
   ├─ Claude generates 5-slide structure
   ├─ All slide images generated in parallel
   └─ Stored in content_items.metadata.slides[]

2. Operator approves carousel
   └─ Status: in_review → approved

3. Publishing flow
   ├─ Step 1: Create individual media containers (one per slide)
   │  └─ POST /media with image_url → returns media_id
   ├─ Step 2: Group into carousel container
   │  └─ POST /media with media_type=CAROUSEL, children=[id1,id2,...]
   │     └─ If fails: fallback to posting slide 1 only ⚠️
   └─ Step 3: Publish carousel
      └─ POST /media_publish → Instagram posts all slides
```

## Testing Procedure

### Phase 1: Generate Test Carousel

**UI Steps:**
1. Log in: `http://localhost:3000/login`
2. Navigate to Grosso client (or your test client)
3. Go to "Create Content" → select "Carousel"
4. Fill in brief (e.g., "5-slide carousel about our signature burger")
5. Click "Generate carousel"
6. Wait for generation to complete (~30s)

**What to check:**
- ✅ All 5 slides appear with images
- ✅ Each slide has headline + body + image
- ✅ Visual style is consistent across slides (should look like frames from same photo essay)
- ✅ Metadata shows `visual_series_anchor` at top

### Phase 2: Review & Approve

**UI Steps:**
1. Review the generated carousel
2. Click "Approve" button
3. Confirm approval

**What to check:**
- ✅ Status changes to "approved"
- ✅ No error messages appear
- ✅ In browser DevTools Console, should see fetch requests

### Phase 3: Monitor Publishing

**Browser DevTools Setup:**
1. Open DevTools (F12)
2. Go to Network tab
3. Clear network log
4. Click "Approve" (or trigger publish manually)

**Network tab will show:**
- `POST /api/publish/instagram` request
- Look at Response tab to see result

**Expected response (success):**
```json
{
  "success": true,
  "instagram_id": "17958...",
  "carousel_slides": 5
}
```

**If only first slide published (failure):**
```json
{
  "success": true,
  "instagram_id": "17958...",
  "note": "Carousel API not supported - posted first slide only. Remaining 4 slides available in metadata."
}
```

### Phase 4: Check Server Logs

**Terminal/VS Code:**
1. Find the dev server logs (running npm run dev)
2. Look for this pattern when carousel is published:

```
Processing carousel with 5 slides
Creating media container for slide 1: https://...
Slide 1 response: {"id":"17..." or error object
Slide 1 container created: 17...
...repeat for slides 2-5...
Creating carousel with 5 slides: 17..., 17..., 17..., 17..., 17...
FormData contents: {
  media_type: 'CAROUSEL',
  caption_length: 150,
  children_count: 5,
  children: [17..., 17..., ...]
}
Carousel API response status: 200
Carousel response: {"id":"..." or "error": {...}}
```

### Phase 5: Interpret Results

#### ✅ Success Scenario

**Logs show:**
```
Carousel created successfully. Publishing...
Carousel ID: 17...
Publish response status: 200
Successfully published carousel with 5 slides to Instagram post 17...
```

**Instagram shows:**
- Post with 5 slides in carousel format
- Swipe left/right to see all slides
- All captions/hashtags preserved

#### ⚠️ Fallback Scenario

**Logs show:**
```
Carousel creation failed (error code XXX): ...
Full error: { code: ..., message: "...", ... }
Falling back to single image post.
```

**Instagram shows:**
- Single image post (slide 1)
- All slides data in metadata (for future reconstruction)
- Note in response indicates fallback was used

**Next step:** Check the error code to diagnose why carousel creation failed

## Error Codes & Solutions

### Error 100 (Invalid parameter)
**Cause:** Image URL not publicly accessible or media IDs invalid
**Solution:** 
- Check that all slide image URLs are valid and returning 200
- Verify image is still in Supabase Storage

### Error 190 (Token invalid)
**Cause:** Instagram OAuth token expired or invalid
**Solution:**
- Reconnect Instagram account in client settings
- Verify token is stored in `social_accounts` table

### Error 9007 (Not a Professional account)
**Cause:** Instagram account must be Business or Creator to use Graph API
**Solution:**
- Convert account to Business/Creator from Instagram app settings

### Unknown Error
**Cause:** Instagram API limitation or carousel API incompatible with account
**Solution:**
- Fallback posts first slide (single image)
- Document the error code and message
- Check Instagram API docs for carousel limitations

## Video Pipeline Status

To check if video generation is set up:

```bash
# Check if Kling/fal.ai video endpoints are configured
grep -r "fal.ai/kling" src/app/api/content/

# Check for async video queue pattern
grep -r "fal.queue.submit" src/app/api/
```

**Current Status:**
- `generate-video/route.ts` ✅ Implemented
- Supports two modes: multi-shot (script-based) and image-to-video
- Uses fal.queue pattern for async (required for Vercel timeout)
- Status polling endpoint ✅ Implemented
- Assembly webhook ✅ Implemented
- Remotion integration ⏳ Not yet deployed

**To enable:**
1. Deploy Remotion Docker service
2. Set `N8N_VIDEO_ASSEMBLY_WEBHOOK` env var
3. Import WF-07 n8n workflow for video generation
4. Test with a reel script

## Full Pipeline Testing Checklist

### Content Generation
- [ ] Generate single post (caption + image)
- [ ] Generate carousel (5 slides)
- [ ] Generate reel script (captions + hooks)
- [ ] Generate static image standalone

### Approval Flow
- [ ] Approve single post
- [ ] Approve carousel
- [ ] Check that approved_count increments
- [ ] Verify 5th approval triggers learning extraction

### Publishing
- [ ] Publish single post to Instagram
- [ ] Publish carousel to Instagram (all 5 slides visible)
- [ ] Publish to LinkedIn (if token set up)
- [ ] Check platform_post_id is saved

### Brand Learning
- [ ] Generate post → Approve
- [ ] Generate post → Approve
- [ ] Generate post → Approve
- [ ] Generate post → Approve
- [ ] Generate post → Approve (triggers learning)
- [ ] Check brand_profiles.learned_preferences updated
- [ ] Generate next post (should reflect learned patterns)

### Error Scenarios
- [ ] Publish without Instagram token → error
- [ ] Publish with invalid image URL → error
- [ ] Publish with incomplete metadata → error
- [ ] Approve when carousel missing slides → error

## Next Steps After Testing

1. **If carousel publishes all 5 slides:** ✅ Feature working
   - Run full pipeline test
   - Test with multiple clients
   - Activate n8n workflows (WF-12 publishing queue)

2. **If only first slide publishes:** ⚠️ Debug required
   - Check error code in logs
   - Review Instagram API response
   - Test with different image formats
   - Check if account is Professional/Creator

3. **If errors occur:** 🔧 Troubleshoot
   - Review error message and code
   - Check token validity
   - Verify image URLs are accessible
   - Check Supabase Storage permissions

## Logging Configuration

Added detailed logging to `/api/publish/instagram` route:

**Logged automatically:**
- Carousel structure (slide count, media IDs)
- Each slide's media container creation
- FormData contents being sent
- Instagram API response status and body
- Success or fallback decision
- Final Instagram post ID

**To view logs:**
- Dev mode: Check terminal where `npm run dev` runs
- Production: Check Vercel function logs dashboard
- Search pattern: `Carousel` or `carousel`

---

**Created:** 2026-05-06  
**Related:** Session 6 Summary, context.md
