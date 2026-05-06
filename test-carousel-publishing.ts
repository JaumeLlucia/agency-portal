import { createClient } from '@supabase/supabase-js'

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
const appUrl = process.env.NEXT_PUBLIC_APP_URL || 'http://localhost:3000'

const supabase = createClient(supabaseUrl, supabaseKey)

async function testCarouselPublishing() {
  console.log('🔍 CAROUSEL PUBLISHING TEST\n')

  // 1. Find Grosso client
  const { data: clients, error: clientError } = await supabase
    .from('clients')
    .select('id, name')
    .eq('name', 'Grosso')
    .limit(1)

  if (clientError || !clients?.length) {
    console.log('❌ Could not find Grosso client')
    return
  }

  const clientId = clients[0].id
  console.log(`✅ Found Grosso client: ${clientId}\n`)

  // 2. Find a carousel content item that's approved but not published
  const { data: items, error: itemError } = await supabase
    .from('content_items')
    .select('*')
    .eq('client_id', clientId)
    .eq('content_type', 'carousel')
    .order('created_at', { ascending: false })
    .limit(5)

  if (itemError || !items?.length) {
    console.log('❌ No carousel items found for Grosso')
    return
  }

  console.log(`📦 Found ${items.length} carousel items:\n`)
  items.forEach((item, i) => {
    const slides = item.metadata?.slides?.length || 0
    console.log(
      `  ${i + 1}. ID: ${item.id.slice(0, 8)}... | Status: ${item.status} | Slides: ${slides} | Created: ${new Date(item.created_at).toLocaleString()}`
    )
  })

  // Find an approved carousel
  const approvedCarousel = items.find(i => i.status === 'approved')
  if (!approvedCarousel) {
    console.log('\n❌ No approved carousel found. Need to generate and approve one first.')
    console.log('   Steps:')
    console.log('   1. Generate carousel for Grosso')
    console.log('   2. Approve it from /clients/[id]/content/[item_id]')
    console.log('   3. Re-run this test')
    return
  }

  console.log(`\n🎯 Testing carousel: ${approvedCarousel.id.slice(0, 8)}...`)
  console.log(`   Status: ${approvedCarousel.status}`)
  console.log(`   Slides in metadata: ${approvedCarousel.metadata?.slides?.length}`)

  // Inspect the carousel structure
  console.log('\n📋 Carousel metadata structure:')
  if (approvedCarousel.metadata?.visual_series_anchor) {
    console.log(`   ✅ visual_series_anchor present (${approvedCarousel.metadata.visual_series_anchor.length} chars)`)
  } else {
    console.log('   ❌ missing visual_series_anchor')
  }

  if (approvedCarousel.metadata?.slides?.length) {
    console.log(`   ✅ slides array present (${approvedCarousel.metadata.slides.length} slides)`)
    approvedCarousel.metadata.slides.forEach((slide: any, i: number) => {
      const hasImage = !!slide.image_url
      console.log(
        `      Slide ${i + 1}: ${slide.headline?.slice(0, 30)}... | Image: ${hasImage ? '✅' : '❌'}`
      )
    })
  } else {
    console.log('   ❌ missing slides array')
  }

  // 3. Check Instagram OAuth token
  const { data: account, error: accountError } = await supabase
    .from('social_accounts')
    .select('platform, platform_user_id')
    .eq('client_id', clientId)
    .eq('platform', 'instagram')
    .single()

  if (!account) {
    console.log('\n❌ No Instagram OAuth token found for this client')
    console.log('   Cannot test publishing without Instagram token')
    return
  }

  console.log(`\n🔑 Instagram account found: ${account.platform_user_id}`)

  // 4. Attempt publishing
  console.log('\n🚀 Attempting to publish carousel...')
  try {
    const response = await fetch(`${appUrl}/api/publish/instagram`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ item_id: approvedCarousel.id }),
    })

    const result = await response.json()
    console.log('\n📤 Publishing Response:')
    console.log(`   Status: ${response.status}`)
    console.log(`   ${JSON.stringify(result, null, 2)}`)

    if (response.ok && result.success) {
      console.log('\n✅ Publishing succeeded!')
      console.log(`   Instagram ID: ${result.instagram_id}`)
      console.log(`   Carousel slides: ${result.carousel_slides}`)
    } else if (result.note) {
      console.log(`\n⚠️  WARNING: ${result.note}`)
    } else {
      console.log(`\n❌ Publishing failed: ${result.error}`)
    }
  } catch (err: any) {
    console.log(`\n❌ Publishing request failed: ${err.message}`)
  }

  // 5. Check if we have recent published carousels (to see what's working)
  const { data: publishedCarousels } = await supabase
    .from('content_items')
    .select('id, status, platform_post_id, metadata, published_at')
    .eq('client_id', clientId)
    .eq('content_type', 'carousel')
    .eq('status', 'published')
    .order('published_at', { ascending: false })
    .limit(3)

  if (publishedCarousels?.length) {
    console.log(`\n📊 Recent published carousels (${publishedCarousels.length}):`)
    publishedCarousels.forEach((item, i) => {
      const slides = item.metadata?.slides?.length || 0
      console.log(`   ${i + 1}. ID: ${item.id.slice(0, 8)}... | Slides: ${slides} | Posted: ${new Date(item.published_at).toLocaleString()}`)
    })
  }
}

testCarouselPublishing().catch(err => {
  console.error('Test error:', err)
  process.exit(1)
})
