import puppeteer from 'puppeteer-core';
const url = process.argv[2] || 'http://localhost:8787/';
const w = +(process.argv[3] || 1440), hgt = +(process.argv[4] || 900), shot = process.argv[5];
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage();
const logs = [];
p.on('console', m => { if (['error', 'warning'].includes(m.type())) logs.push(m.type() + ': ' + m.text().slice(0, 300)); });
p.on('pageerror', e => logs.push('pageerror: ' + e.message.slice(0, 300)));
p.on('requestfailed', r => logs.push('failed: ' + r.url()));
p.on('response', r => { if (r.status() >= 400) logs.push(r.status() + ' ' + r.url()); });
await p.setViewport({ width: w, height: hgt });
await p.goto(url, { waitUntil: 'networkidle0' });
await new Promise(r => setTimeout(r, 2500));
if (process.argv[6] === 'full') { const H = await p.evaluate(() => document.documentElement.scrollHeight); for (let y = 0; y < H; y += 500) { await p.evaluate(v => window.scrollTo(0, v), y); await new Promise(r => setTimeout(r, 250)); } await p.evaluate(() => window.scrollTo(0, 0)); await new Promise(r => setTimeout(r, 800)); await p.evaluate(() => { const c = document.querySelector('[class*=cookie], .lv-ck'); }); }
if (shot) await p.screenshot({ path: shot, fullPage: process.argv[6] === 'full' });
console.log(logs.length ? logs.join('\n') : 'no errors');
await b.close();
