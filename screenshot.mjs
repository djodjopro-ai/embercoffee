import puppeteer from 'puppeteer';
import { mkdir } from 'fs/promises';

const WIDTHS = [375, 768, 1280, 1920];
const URL = 'http://localhost:3000';
const DIR = './screenshots';

async function run() {
  await mkdir(DIR, { recursive: true });
  const browser = await puppeteer.launch({ headless: 'new' });

  for (const w of WIDTHS) {
    const page = await browser.newPage();
    await page.setViewport({ width: w, height: 800 });
    await page.goto(URL, { waitUntil: 'networkidle0', timeout: 30000 });
    await page.evaluate(() => new Promise(r => setTimeout(r, 2000)));

    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    await page.setViewport({ width: w, height });
    await page.screenshot({
      path: `${DIR}/${w}px.png`,
      fullPage: true,
    });
    console.log(`Captured ${w}px (${height}px tall)`);
    await page.close();
  }

  await browser.close();
  console.log('Done. Screenshots in', DIR);
}

run().catch(console.error);
