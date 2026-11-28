# The Levity Organisation website

Static site for levity.org.au. The pages are designed on the Claude design board, exported to `design/`,
compiled into React components, prerendered to HTML at build time, and hydrated in the browser with Preact.

## Commands

```
npm install
npm run build     # design/*.dc.html -> src/pages/*.js -> dist/
npm start         # serves dist/ on $PORT (default 3000)
npm run dev       # build, then serve
```

## How it fits together

- `design/` holds the design files: Main (homepage), Privacy, Terms, Complaints. They are the source of truth for markup, styles and behaviour.
- `tools/dc2react.mjs` turns each design file into a React module (`src/pages/<Name>.js`) and a stylesheet.
- `tools/build.mjs` renders every page to `dist/<route>/index.html`, bundles the homepage script, fingerprints CSS and JS, and writes `robots.txt` and `sitemap.xml`.
- `src/runtime.js` is the small runtime the design files expect, plus the Klaviyo `subscribe()` call.
- `server.mjs` serves `dist/` with clean URLs, compression, long caching for fingerprinted files and security headers. `/healthz` is the Railway health check.
- Fonts are self-hosted from `public/fonts`; images live in `public/assets`.

To change the site, edit the design board, copy the changed `.dc.html` files into `design/`, then build.

## Environment variables (Railway)

| Name | What it is |
| --- | --- |
| `KLAVIYO_PUBLIC_KEY` | Levity's Klaviyo public API key (site ID), six characters. Safe to expose. |
| `KLAVIYO_LIST_ID` | ID of the double opt-in newsletter list. |
| `SITE_URL` | Optional. Defaults to `https://levity.org.au`; used for canonical links and the sitemap. |

Both Klaviyo values are read at build time, so redeploy after changing them. Without them the forms show a
"did not go through" message rather than pretending to succeed.

## Tests

With the site running on port 8787 and Chrome installed:

```
node tools/check.mjs http://localhost:8787/       # console errors, failed requests
node tools/test-signup.mjs 202                    # both forms, Klaviyo intercepted (nothing is sent)
node tools/test-ui.mjs                            # weather pill, hillside, area cards, butterfly
```

Built by Qwrki.
