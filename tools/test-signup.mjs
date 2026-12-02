import puppeteer from 'puppeteer-core';
const status = +(process.argv[2] || 202);
const b = await puppeteer.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
const p = await b.newPage(); await p.setViewport({ width: 1440, height: 900 });
const sent = [];
await p.setRequestInterception(true);
p.on('request', r => { if (r.url().includes('klaviyo.com')) { if (r.method() === 'OPTIONS') return r.respond({ status: 204, headers: { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'POST' } }); sent.push({ url: r.url(), body: JSON.parse(r.postData()), rev: r.headers().revision }); return r.respond({ status, headers: { 'access-control-allow-origin': '*' }, body: '' }); } r.continue(); });
const errs = []; p.on('pageerror', e => errs.push(e.message));
await p.goto('http://localhost:8787/', { waitUntil: 'networkidle0' });
// footer form
await p.type('#lv-email', 'test@example.com');
await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.trim() === 'Keep me posted' && x.closest('form')).click());
await new Promise(r => setTimeout(r, 800));
const foot = await p.evaluate(() => { const st = [...document.querySelectorAll('[role=status],[role=alert]')].map(e => e.textContent.trim()); return st; });
// register dialog
await p.evaluate(() => [...document.querySelectorAll('button')].find(x => x.textContent.includes('Register interest')).click());
await new Promise(r => setTimeout(r, 600));
await p.click('input[name=lv-group][value=partner]');
await p.type('#lv-reg-name', 'Sam Grower');
await p.type('#lv-reg-email', 'sam@example.com');
await p.type('#lv-reg-where', 'Tuntable Creek');
await p.click('button[type=submit]');
await new Promise(r => setTimeout(r, 800));
const reg = await p.evaluate(() => [...document.querySelectorAll('[role=dialog] [role=status], [role=dialog] [role=alert], [role=status], [role=alert]')].map(e => e.textContent.trim().slice(0, 60)));
console.log('status', status, '| requests', sent.length);
for (const s of sent) { const a = s.body.data.attributes; console.log(' ', s.url.replace(/\?.*/, ''), JSON.stringify(a.metric ? { metric: a.metric.data.attributes.name, props: a.properties, email: a.profile.data.attributes.email } : { profile: a.profile.data.attributes, list: s.body.data.relationships.list.data.id })); }
console.log('footer shows:', foot); console.log('after register:', reg); console.log('errors:', errs);
await b.close();
