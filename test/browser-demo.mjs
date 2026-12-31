// Headless browser check + screenshots for the demo.
//   node test/browser-demo.mjs [baseUrl] [outDir]
// Serve the repo root first (python3 -m http.server 18799 --bind 127.0.0.1).
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';

const args = process.argv.slice(2);
const base = (args.find((a) => !a.startsWith('--')) || 'http://127.0.0.1:18799').replace(/\/$/, '');
const out = args.filter((a) => !a.startsWith('--'))[1] || path.resolve('docs/screenshots');
fs.mkdirSync(out, { recursive: true });
// A local http.server serves the whole repo, so the demo is under /docs/. GitHub Pages publishes
// docs/ itself as the site root (source.path=/docs), so the live demo is at the base URL directly.
const demoUrl = /github\.io/.test(base) ? base + '/' : base + '/docs/';

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1400, height: 820 } });
const errors = [];
page.on('pageerror', (e) => errors.push(String(e)));
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
await page.goto(demoUrl, { waitUntil: 'load' });
await page.waitForFunction(() => window.demo, null, { timeout: 60000 });
await page.evaluate(() => window.demo.pause());

const results = { gpu: await page.evaluate(() => window.demo.gpu()), shots: [], checks: [] };
const shot = async (name, set) => {
  await page.evaluate((s) => { window.demo.set(s); window.demo.render(); }, set);
  const file = path.join(out, name + '.png');
  await page.locator('#scene').screenshot({ path: file });
  const info = await page.evaluate(() => window.demo.info());
  const px = await page.evaluate(() => {
    const gl = window.demo.renderer.getContext(); const w = gl.drawingBufferWidth, h = gl.drawingBufferHeight;
    const b = new Uint8Array(w * h * 4); gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, b);
    const seen = new Set(); for (let i = 0; i < b.length; i += 4 * 97) seen.add((b[i] >> 3) << 10 | (b[i + 1] >> 3) << 5 | (b[i + 2] >> 3));
    return seen.size;
  });
  results.shots.push({ name, file, colors: px, stats: info.stats, triangles: info.info.triangles });
  results.checks.push({ name, ok: px > 40 });
  console.log(name, 'colors=', px, info.stats.machine, 'tris=', info.info.triangles);
};

const types = await page.evaluate(() => window.demo.types);
for (const t of types) await shot('type-' + t, { view: 'single', type: t });
// articulation sweeps: boom up vs down must visibly differ
await shot('excavator-stowed', { view: 'single', type: 'excavator', params: { boomAngle: -0.1, stickAngle: 0.2, bucketAngle: 0.4 } });
await shot('excavator-dug-in', { view: 'single', type: 'excavator', params: { boomAngle: 1.2, stickAngle: -2.2, bucketAngle: -1.4 } });
await shot('bulldozer-blade-down', { view: 'single', type: 'bulldozer', params: { bladeLift: 0 } });
await shot('bulldozer-blade-up', { view: 'single', type: 'bulldozer', params: { bladeLift: 1 } });
await shot('dump-truck-flat', { view: 'single', type: 'dump_truck', params: { bedTilt: 0 } });
await shot('dump-truck-dumping', { view: 'single', type: 'dump_truck', params: { bedTilt: 0.85 } });
await shot('wheel-loader-low', { view: 'single', type: 'wheel_loader', params: { liftHeight: 0, bucketTilt: 0.2 } });
await shot('wheel-loader-high', { view: 'single', type: 'wheel_loader', params: { liftHeight: 1, bucketTilt: -1.2 } });
await shot('backhoe-loader-stowed', { view: 'single', type: 'backhoe_loader', params: { stabilizersDown: false } });
await shot('backhoe-loader-digging', { view: 'single', type: 'backhoe_loader', params: { stabilizersDown: true, boomAngle: 1.4, stickAngle: -0.3 } });
await shot('mobile-crane-stowed', { view: 'single', type: 'mobile_crane', params: { boomElevation: 0.05, boomExtend: 0, outriggerExtend: 0 } });
await shot('mobile-crane-lifting', { view: 'single', type: 'mobile_crane', params: { boomElevation: 1.1, boomExtend: 1, outriggerExtend: 1 } });
await shot('catalog-all-six', { view: 'catalog' });

results.errors = errors;
fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 1));
await browser.close();
const bad = results.checks.filter((c) => !c.ok);
console.log('errors', errors.length, errors.slice(0, 5));
if (errors.length || bad.length) { console.log('FAILED', bad); process.exit(1); }
console.log('ok', results.shots.length, 'shots');
