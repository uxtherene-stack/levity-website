import puppeteer from 'puppeteer-core';
const w = +(process.argv[2] || 390), out = process.argv[3] || '/tmp/phone.png';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage();
await p.setViewport({ width: w, height: 844, isMobile: true, hasTouch: true, deviceScaleFactor: 1 });
await p.setUserAgent('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1');
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:8787/', { waitUntil: 'networkidle0' });
const H = await p.evaluate(() => document.documentElement.scrollHeight);
for (let y = 0; y < H; y += 400) { await p.evaluate(v => scrollTo(0, v), y); await new Promise(r => setTimeout(r, 200)); }
await p.evaluate(() => scrollTo(0, 0)); await new Promise(r => setTimeout(r, 1500));
const info = await p.evaluate(() => {
  const vw = document.documentElement.clientWidth, over = [];
  document.querySelectorAll('body *').forEach(el => { const r = el.getBoundingClientRect(); if (r.width && (r.right > vw + 1 || r.left < -1)) { const cs = getComputedStyle(el); if (cs.position !== 'fixed' && !el.closest('[aria-hidden=true]')) over.push((el.className && el.className.baseVal === undefined ? el.className : el.tagName) + ' ' + Math.round(r.left) + '→' + Math.round(r.right)); } });
  return { vw, scrollW: document.documentElement.scrollWidth, H: document.documentElement.scrollHeight, over: [...new Set(over)].slice(0, 25) };
});
await p.screenshot({ path: out, fullPage: true });
console.log(JSON.stringify(info, null, 1), errs);
await b.close();
