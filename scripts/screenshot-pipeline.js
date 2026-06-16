// Generates full-slide PNGs + phone-only crops for each pipeline step
// Output:
//   public/pipeline/step-0N-name.png  (full slide, 1920×1080)
//   public/pipeline/phone-0N-name.png (phone crop, transparent-padded)
// Usage: node scripts/screenshot-pipeline.js

const puppeteer = require('puppeteer-core');
const path = require('path');
const fs = require('fs');

const CHROME = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
const HTML = path.resolve(__dirname, '..', 'public', 'pipeline-slide.html');
const OUT  = path.resolve(__dirname, '..', 'public', 'pipeline');

const STEPS = [
  'step-01-brief',
  'step-02-plan',
  'step-03-create',
  'step-04-review',
  'step-05-publish',
];

const PHONE_STEPS = [
  'phone-01-brief',
  'phone-02-plan',
  'phone-03-create',
  'phone-04-review',
  'phone-05-publish',
];

const sleep = ms => new Promise(r => setTimeout(r, ms));

async function getPhoneBox(page) {
  return page.evaluate(() => {
    const el = document.querySelector('.phone-wrap');
    if (!el) return null;
    const rect = el.getBoundingClientRect();
    const pad = 40;
    return {
      x: Math.max(0, Math.floor(rect.x - pad)),
      y: Math.max(0, Math.floor(rect.y - pad)),
      width: Math.ceil(rect.width + pad * 2),
      height: Math.ceil(rect.height + pad * 2),
    };
  });
}

async function run() {
  if (!fs.existsSync(OUT)) fs.mkdirSync(OUT, { recursive: true });

  const browser = await puppeteer.launch({
    executablePath: CHROME,
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox', '--hide-scrollbars'],
  });

  const page = await browser.newPage();
  await page.setViewport({ width: 1920, height: 1080, deviceScaleFactor: 1 });

  const fileUrl = 'file:///' + HTML.replace(/\\/g, '/');
  await page.goto(fileUrl, { waitUntil: 'networkidle2', timeout: 20000 });

  // Wait for fonts + initial animation to settle
  await sleep(2500);

  // Step 0 (Brief) — shown on load
  await page.screenshot({ path: path.join(OUT, `${STEPS[0]}.png`) });
  console.log(`✓ ${STEPS[0]}.png`);

  const box0 = await getPhoneBox(page);
  if (box0) {
    await page.screenshot({ path: path.join(OUT, `${PHONE_STEPS[0]}.png`), clip: box0 });
    console.log(`✓ ${PHONE_STEPS[0]}.png  (${box0.width}×${box0.height} @ ${box0.x},${box0.y})`);
  }

  // Steps 1–4
  for (let i = 1; i < STEPS.length; i++) {
    await page.keyboard.press('ArrowRight');
    await sleep(900);

    await page.screenshot({ path: path.join(OUT, `${STEPS[i]}.png`) });
    console.log(`✓ ${STEPS[i]}.png`);

    const box = await getPhoneBox(page);
    if (box) {
      await page.screenshot({ path: path.join(OUT, `${PHONE_STEPS[i]}.png`), clip: box });
      console.log(`✓ ${PHONE_STEPS[i]}.png  (${box.width}×${box.height} @ ${box.x},${box.y})`);
    }
  }

  await browser.close();
  console.log(`\n✅ Done. Files in public/pipeline/`);
  PHONE_STEPS.forEach(s => console.log(`   https://skapa-content.vercel.app/pipeline/${s}.png`));
}

run().catch(err => { console.error(err); process.exit(1); });
