# ACTION ITEMS — Session 6B

## 🎯 Summary of Work Done

### Issue Identified ✅
- **Problem:** Carousels publishing with only the first slide visible
- **Root Cause:** Using FormData (multipart/form-data) instead of URLSearchParams (form-urlencoded)
- **Impact:** Instagram API couldn't parse repeated carousel children parameters

### Fix Applied ✅
- Changed `/api/publish/instagram/route.ts` to use URLSearchParams with explicit Content-Type header
- Added comprehensive logging throughout carousel publishing flow
- Commits: `ba38897`, `9ef6f48`, `102229f`

### Documentation Created ✅
- `CAROUSEL_PUBLISHING_TEST_GUIDE.md` — Step-by-step testing instructions
- `SESSION_6B_FINDINGS.md` — Complete technical analysis
- Enhanced server-side logging for diagnostics

---

## 🚀 What You Need To Do Now

### CRITICAL: Test the Fix (Today)

**Time:** ~20 minutes

```
1. Start dev server
   $ npm run dev

2. In browser: http://localhost:3000/login

3. Generate a carousel for Grosso client
   - Create Content → Carousel
   - Enter brief: "5-slide carousel about food"
   - Click Generate, wait ~30s

4. Approve the carousel
   - Review all 5 slides
   - Click Approve

5. Monitor Network tab (F12 DevTools)
   - Should see POST /api/publish/instagram
   - Response: { "success": true, "carousel_slides": 5 }

6. Check Instagram (@grossonapoletano or test account)
   - All 5 slides present?
   - Swipeable carousel format?
   - Captions preserved?

7. Check dev server logs
   - Look for: "Successfully published carousel with 5 slides"
   - If error: note the error code (error 100, 190, 9007, etc.)
```

**Expected Result:**
✅ All 5 slides appear as carousel on Instagram  
✅ Response shows `"carousel_slides": 5`  
✅ Logs show "Carousel created successfully"

**If First Slide Only:**
⚠️ Fallback triggered (carousel creation failed)  
⚠️ Check logs for error code  
⚠️ Refer to troubleshooting in SESSION_6B_FINDINGS.md

---

## 📋 Video Pipeline Status (FYI)

### Current Status
- ✅ Video generation endpoints built (`generate-video/route.ts`)
- ✅ Async queue pattern implemented (fal.queue.submit)
- ✅ Status polling endpoint built (`generate-video/status/route.ts`)
- ⏳ Remotion deployment needed (for video assembly)
- ⏳ n8n workflow WF-07 not imported yet

### To Enable (Not Required Now)
```
1. Deploy Remotion to Railway (Docker container)
2. Set N8N_VIDEO_ASSEMBLY_WEBHOOK env var
3. Import WF-07 to n8n
4. Test reel video generation end-to-end
```

**This can wait until next session** — Focus on carousel fix first.

---

## 📊 Full Pipeline Testing (After Carousel Verified)

Once carousel works, test complete flow:

### Single Post
- [ ] Generate → Approve → Publish to Instagram
- [ ] Check image quality and caption

### Carousel  
- [ ] Generate → Approve → Publish to Instagram
- [ ] Verify all 5 slides + swipeable

### Brand Learning
- [ ] Generate & approve 5 carousels (triggers learning on 5th)
- [ ] Check `brand_profiles.learned_preferences` updated
- [ ] Generate 6th carousel (should reflect learned patterns)

### Error Cases
- [ ] Publish without Instagram token → error
- [ ] Carousel with missing image → error
- [ ] Wrong account type → error 9007

---

## 🔍 Key Files Modified

- `src/app/api/publish/instagram/route.ts` — Carousel publishing fix + logging
- `CAROUSEL_PUBLISHING_TEST_GUIDE.md` — Testing instructions
- `SESSION_6B_FINDINGS.md` — Technical analysis
- `ACTION_ITEMS_SESSION_6B.md` — This file

---

## 📝 Documentation

Read these in order:
1. **SESSION_6B_FINDINGS.md** — Why the bug happened and how it's fixed
2. **CAROUSEL_PUBLISHING_TEST_GUIDE.md** — How to test manually
3. **context.md** — Architecture and database schema reference

---

## ⚠️ Important Notes

### The Fix
- Uses URLSearchParams instead of FormData
- Sets explicit `Content-Type: application/x-www-form-urlencoded` header
- Maintains backward compatibility
- Falls back to single-image post if carousel API fails (graceful degradation)

### Why It Works
- URLSearchParams naturally serializes repeated keys: `children=id1&children=id2&...`
- Explicit Content-Type tells Instagram API to parse as form-urlencoded
- Instagram API can now correctly parse multiple children IDs
- All 5 carousel slides get grouped and published

### Testing Priority
1. ✅ Generate carousel (verify structure)
2. ✅ Approve carousel (verify status change)
3. ✅ **Publish carousel (verify all 5 slides appear)**
4. ✅ Check logs (verify no errors)
5. ✅ Verify on Instagram (user-facing verification)

---

## 🎓 Thesis Implications

**Carousel Cohesion:** This fix enables your core thesis innovation—multi-slide carousels with visual_series_anchor ensuring all slides look like frames from the same photo essay.

**Why It Matters:**
- Generic AI produces 5 unrelated stock photos
- Your system produces 5 cohesive frames from the same visual world
- This is what transforms "generic AI" into "brand-specific AI"

Once carousel publishing works 100%, you have evidence that:
1. ✅ Brand profile flows into every generation
2. ✅ Visual consistency achieved (series anchor)
3. ✅ Multi-slide coherence works
4. ✅ Publishing preserves brand intent

---

## 🤔 If Something Goes Wrong

### Carousel publishes first slide only
1. Check dev logs for "Carousel creation failed" message
2. Note the error code (100, 190, 9007, etc.)
3. Refer to error code meanings in SESSION_6B_FINDINGS.md
4. Most common: token invalid (190) or not professional account (9007)

### No error but still first slide
1. Check logs for "Carousel API response status"
2. If 200 but carousel.error present, check full error JSON
3. Fallback is silent—error is logged but publish succeeds with first slide only
4. This is by design (graceful degradation)

### Generate fails
- Check for "Carousel generation failed" in Claude response
- Likely: JSON parsing issue or AI returned invalid structure
- Re-generate if needed

---

## 🚦 Next Session Preview

After carousel confirmed working:
1. Activate n8n workflows (WF-13 brand learning minimum)
2. Test multi-client carousel publishing
3. Deploy Remotion for video pipeline (if needed)
4. Full end-to-end testing with different content types
5. Performance metrics collection

---

**Status:** Ready for testing  
**Risk:** Low (isolated change)  
**Expected Outcome:** All 5 carousel slides publish correctly  
**Time to Test:** ~20 minutes  
**Time to Resolve If Issues:** ~30 min diagnosis + fix

Go test it! 🚀
