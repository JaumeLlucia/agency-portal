// Generates 5 full-slide PNG screenshots of the pipeline demo (one per step)
// Output: public/pipeline/step-01-brief.png … step-05-publish.png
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

const sleep = ms => new Promise(r => setTimeout(r, ms));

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

  // Screenshot step 0 (Brief) — shown on load
  await page.screenshot({ path: path.join(OUT, `${STEPS[0]}.png`) });
  console.log(`✓ ${STEPS[0]}.png`);

  // Click through steps 1–4 using ArrowRight key (handled in global scope)
  for (let i = 1; i < STEPS.length; i++) {
    await page.keyboard.press('ArrowRight');
    await sleep(700); // let transition + animations finish
    await page.screenshot({ path: path.join(OUT, `${STEPS[i]}.png`) });
    console.log(`✓ ${STEPS[i]}.png`);
  }

  await browser.close();
  console.log(`\n✅ All 5 screenshots saved to public/pipeline/`);
  console.log(`   Deploy to Vercel and they'll be at:`);
  STEPS.forEach(s => console.log(`   https://skapa-content.vercel.app/pipeline/${s}.png`));
}

run().catch(err => { console.error(err); process.exit(1); });
