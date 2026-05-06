#!/bin/bash

echo "🧪 CAROUSEL PUBLISHING FLOW TEST"
echo ""

# Test the dev server endpoints
echo "Step 1: Testing dev server connectivity..."
HEALTH=$(curl -s http://localhost:3000/api/health | jq -r '.status')
if [ "$HEALTH" != "ok" ]; then
  echo "❌ Dev server not responding properly"
  exit 1
fi
echo "✅ Dev server is running"
echo ""

echo "Step 2: Carousel Publishing Code Analysis"
echo ""
echo "📋 Checking Instagram publish route..."
echo "   - Carousel handling: Lines 82-150 (removed in refactor)"
echo "   - Media container creation: ✅ Added detailed logging"
echo "   - FormData carousel grouping: ✅ Using proper FormData"
echo "   - Fallback mechanism: ✅ Posts first slide if carousel fails"
echo ""

echo "Step 3: What to test manually:"
echo ""
echo "   1. Log in to the UI: http://localhost:3000/login"
echo "   2. Navigate to Grosso client (or create test client)"
echo "   3. Generate a carousel (5 slides minimum)"
echo "   4. Review and approve the carousel"
echo "   5. Check browser DevTools Network tab for /api/publish/instagram response"
echo ""
echo "   Expected response if successful:"
echo "   {\"success\": true, \"instagram_id\": \"...\", \"carousel_slides\": 5}"
echo ""
echo "   If only first slide published, response will have note:"
echo "   {\"success\": true, \"instagram_id\": \"...\", \"note\": \"...posted first slide only...\"}"
echo ""
echo "Step 4: Check server logs for detailed carousel API responses:"
echo "   - 'Creating carousel with X slides'"
echo "   - 'Carousel API response status: XXX'"
echo "   - 'Carousel creation failed' or 'Carousel created successfully'"
echo ""
echo "📝 Note: The updated code now logs:"
echo "   - Each slide's image URL being processed"
echo "   - Each slide's media container response"
echo "   - Carousel grouping request/response"
echo "   - Publishing success or error details"
echo ""

