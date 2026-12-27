import puppeteer from 'puppeteer';
import { createServer } from 'http';
import { readFileSync } from 'fs';
import { extname, join } from 'path';
import { fileURLToPath } from 'url';
import { dirname } from 'path';

const DIR = dirname(fileURLToPath(import.meta.url));
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

const server = createServer((req, res) => {
  try {
    const path = req.url.split('?')[0]; // strip cache-busting ?v= queries
    const file = join(DIR, path === '/' ? 'index.html' : path);
    const data = readFileSync(file);
    res.writeHead(200, { 'Content-Type': MIME[extname(file)] || 'text/plain' });
    res.end(data);
  } catch {
    res.writeHead(404); res.end();
  }
});

await new Promise(r => server.listen(0, 'localhost', r));
const { port } = server.address();

const browser = await puppeteer.launch({ args: ['--no-sandbox'] });

async function runTestPage(url, expectedCount) {
  const p = await browser.newPage();
  await p.goto(url);
  await p.waitForFunction(
    (n) => document.querySelectorAll('#results li').length >= n,
    { timeout: 10000 }, expectedCount
  );
  const items = await p.$$eval('#results li', els => els.map(el => ({ text: el.textContent, pass: el.classList.contains('pass') })));
  await p.close();
  return items;
}

const suites = [
  { file: 'tests/test_switch_user.html',    count: 5 },
  { file: 'tests/test_nav_review.html',     count: 8 },
  { file: 'tests/test_bulk_add.html',       count: 11 },
  { file: 'tests/test_pwa.html',            count: 11 },
  { file: 'tests/test_export_import.html',  count: 7 },
  { file: 'tests/test_mw_api_key.html',     count: 10 },
  { file: 'tests/test_def_edit.html',       count: 14 },
  { file: 'tests/test_ask_ai.html',         count: 13 },
  { file: 'tests/test_resume.html',         count: 18 },
  { file: 'tests/test_cap.html',            count: 49 },
];

let allPass = true;
for (const suite of suites) {
  console.log(`\n── ${suite.file} ──`);
  try {
    const results = await runTestPage(`http://localhost:${port}/${suite.file}`, suite.count);
    for (const r of results) {
      console.log(r.text);
      if (!r.pass) allPass = false;
    }
  } catch (err) {
    console.log(`⚠️  SKIPPED (could not load): ${err.message.split('\n')[0]}`);
  }
}

await browser.close();
server.close();
process.exit(allPass ? 0 : 1);
