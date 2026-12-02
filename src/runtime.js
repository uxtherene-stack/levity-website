// Minimal stand-in for the design canvas runtime: a DCLogic component is a React class
// component whose render() fills the compiled template with renderVals().
import React from 'react';

export class DCLogic extends React.Component {
  render() { return this.constructor.__tpl(this.renderVals ? this.renderVals() : {}); }
}

// Parse an inline style string (with values already filled in) into a React style object.
const cache = new Map();
const camel = s => s.replace(/-([a-z])/g, (_, c) => c.toUpperCase());
const key = k => (k.startsWith('--') ? k : k.startsWith('-') ? camel(k.slice(1)).replace(/^./, c => c.toUpperCase()) : camel(k));
export function sty(str) {
  if (cache.has(str)) return cache.get(str);
  const o = {};
  let cur = '', depth = 0, q = null;
  const push = d => { const i = d.indexOf(':'); if (i > 0) { const k = d.slice(0, i).trim(); if (k) o[key(k)] = d.slice(i + 1).trim(); } };
  for (const ch of str) {
    if (q) { if (ch === q) q = null; cur += ch; continue; }
    if (ch === '"' || ch === "'") { q = ch; cur += ch; continue; }
    if (ch === '(') depth++; else if (ch === ')') depth--;
    if (ch === ';' && depth === 0) { push(cur); cur = ''; continue; }
    cur += ch;
  }
  if (cur.trim()) push(cur);
  if (o.backdropFilter && !o.WebkitBackdropFilter) o.WebkitBackdropFilter = o.backdropFilter;
  cache.set(str, o);
  return o;
}

// Newsletter sign-up: Klaviyo client subscriptions API. Uses only the public key, so it can run in the browser.
// The list's own opt-in setting (double opt-in) decides whether Klaviyo sends a confirm email first.
const KLAVIYO_KEY = process.env.KLAVIYO_PUBLIC_KEY;
const KLAVIYO_LIST = process.env.KLAVIYO_LIST_ID;
export async function subscribe({ email, name, properties, source, event }) {
  if (!KLAVIYO_KEY || !KLAVIYO_LIST) throw new Error('Sign-up is not connected yet');
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  const attributes = { email, properties: properties || {}, subscriptions: { email: { marketing: { consent: 'SUBSCRIBED' } } } };
  if (parts.length) { attributes.first_name = parts[0]; if (parts.length > 1) attributes.last_name = parts.slice(1).join(' '); }
  const res = await fetch('https://a.klaviyo.com/client/subscriptions?company_id=' + encodeURIComponent(KLAVIYO_KEY), {
    method: 'POST',
    headers: { 'Content-Type': 'application/vnd.api+json', accept: 'application/vnd.api+json', revision: '2025-01-15' },
    body: JSON.stringify({ data: { type: 'subscription', attributes: { custom_source: source || 'Website', profile: { data: { type: 'profile', attributes } } }, relationships: { list: { data: { type: 'list', id: KLAVIYO_LIST } } } } }),
  });
  if (!res.ok) throw new Error('Klaviyo ' + res.status);
  // A list trigger only fires the first time someone joins, so the register form also sends an event.
  // Flows for each role trigger on this event and split on levity_group. A failed event does not fail the sign-up.
  if (event) {
    try {
      await fetch('https://a.klaviyo.com/client/events?company_id=' + encodeURIComponent(KLAVIYO_KEY), {
        method: 'POST',
        headers: { 'Content-Type': 'application/vnd.api+json', accept: 'application/vnd.api+json', revision: '2025-01-15' },
        body: JSON.stringify({ data: { type: 'event', attributes: { properties: properties || {}, metric: { data: { type: 'metric', attributes: { name: event } } }, profile: { data: { type: 'profile', attributes: { email, properties: properties || {} } } } } } }),
      });
    } catch (e) { /* sign-up already succeeded */ }
  }
  return true;
}
