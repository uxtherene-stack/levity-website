import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--allow-file-access-from-files'] });
const p = await b.newPage(); await p.setViewport({ width: 600, height: 900, deviceScaleFactor: 2 });
await p.goto('file:///home/claude/levity-site/emails/src/welcome-design.html', { waitUntil: 'networkidle0' });
await p.evaluate(() => document.fonts.ready); await new Promise(r => setTimeout(r, 500));
for (let i = 1; i <= 5; i++) { const el = await p.$('#s' + i); await el.screenshot({ path: `public/email/welcome-${i}.jpg`, type: 'jpeg', quality: 86 }); const bb = await el.boundingBox(); console.log(i, Math.round(bb.height)); }
await p.screenshot({ path: '/tmp/email-full.png', fullPage: true });
await b.close();
