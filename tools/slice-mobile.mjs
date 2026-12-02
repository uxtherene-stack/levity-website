import puppeteer from 'puppeteer-core';
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--allow-file-access-from-files'] });
const p = await b.newPage(); await p.setViewport({ width: 375, height: 800, deviceScaleFactor: 3 });
await p.goto('file:///home/claude/levity-site/emails/src/welcome-mobile.html', { waitUntil: 'networkidle0' });
await p.evaluate(() => document.fonts.ready); await new Promise(r => setTimeout(r, 500));
for (let i = 1; i <= 5; i++) { const el = await p.$('#s' + i); await el.screenshot({ path: `../public/email/welcome-m${i}.jpg`, type: 'jpeg', quality: 82 }); const bb = await el.boundingBox(); console.log(i, Math.round(bb.height)); }
await p.setViewport({ width: 375, height: 800, deviceScaleFactor: 1 });
await p.screenshot({ path: '/tmp/email-mob.png', fullPage: true });
await b.close();
