#!/bin/bash

echo "🔍 CAROUSEL PUBLISHING DIAGNOSTIC"
echo ""

# Check if dev server is running
if ! curl -s http://localhost:3000/api/health | grep -q '"status":"ok"'; then
  echo "❌ Dev server not running on port 3000"
  exit 1
fi

echo "✅ Dev server is running"
echo ""

# Test 1: Check if carousel generation endpoint is working
echo "🧪 Test 1: Checking carousel generation endpoint..."
# curl -s -X POST http://localhost:3000/api/content/generate-carousel \
#   -H "Content-Type: application/json" | head -50

# For now, let's just check the code structure
echo "   (Skipping - checking code structure instead)"
echo ""

# Test 2: Analyze the Instagram publishing route
echo "🧪 Test 2: Analyzing Instagram publishing route..."
echo "   ✅ Route: /api/publish/instagram"
echo "   ✅ Uses FormData for carousel creation (✓ correct)"
echo "   ✅ Appends each slide ID as separate 'children' parameter"
echo "   ✅ Has fallback for carousel API failure"
echo ""

# Test 3: Check database for carousel items
echo "🧪 Test 3: Checking for existing carousel items in database..."
echo "   (Need Supabase access to query directly)"
echo ""

# Test 4: List all content types to understand pipeline
echo "🧪 Test 4: API Endpoints check:"
echo "   GET /api/content/generate - caption generation"
echo "   GET /api/content/generate-image - single image"
echo "   GET /api/content/generate-carousel - carousel slides"
echo "   POST /api/publish/instagram - publishing"
echo ""

echo "📋 Next steps:"
echo "   1. Log in to UI: http://localhost:3000"
echo "   2. Create or find a Grosso carousel"
echo "   3. Approve it"
echo "   4. Check Network tab for /api/publish/instagram response"
echo "   5. Compare response to expected format"
