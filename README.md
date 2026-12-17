# Bvndle website + copy editor

A faithful copy of the Bvndle marketing site, hosted on Netlify, with a backend
that lets you change **any text on the site** from a browser, without touching code
or redeploying.

- Website: every page, style, script and image, byte-for-byte as the original.
- Copy editor: `https://<your-site>/admin/`, password protected.

## How it works

```
site/                      the website, exactly as deployed (edit HTML/CSS/JS here)
admin/                     the copy editor app (served at /admin/)
scripts/extract.mjs        finds every piece of copy in the HTML and JS
scripts/build.mjs          build: copies site/ + admin/ to dist/, indexes the copy
netlify/edge-functions/copy.ts   swaps edited copy into pages as they are served
netlify/functions/admin-login.mts  POST /api/login
netlify/functions/people.mts       accounts: /api/me, /api/people
netlify/functions/copy-api.mts     GET/PUT /api/copy, history, restore, change log
netlify/lib/apply-copy.js  the splice logic (shared by the edge function and tests)
tests/apply.test.mjs       replaces all copy with hostile text and checks validity
```

1. At build time, every piece of copy gets a stable key: page text, headings,
   buttons, the page title and meta description, alt text, placeholders and
   aria labels, plus user-facing strings inside the JS (receipts, toasts, FAQ
   answers, ticker words…). The navigation, mobile menu, footer and the
   "Open Bvndle" dialog are identical on every page, so they are edited once.
2. Editors change text in `/admin/` and press **Publish**. Edits are stored in
   Netlify Blobs (store `site-copy`) along with a history of every version.
   Each person signs in with their own username and password; each publish is
   credited to them.
   **Changes** lists every piece of copy that changed (old text → new text),
   when, and by whom, for the last 50 publishes. Each item in the editor also
   shows when it was last changed and by whom.
   Unpublished edits are saved as a **draft** as you type (in the browser at
   once, on the server a moment later). If a session ends or the browser
   closes, signing in again brings the draft back. **Drafts** lists everyone's
   unpublished drafts; you can publish or discard your own, and owners can
   discard anyone's.
3. The `copy` edge function serves each page untouched unless it has edits; if
   it does, it splices the new text into the exact spot recorded at build time
   (HTML-escaped / JS-escaped as needed). Changes are live within ~5 seconds.
4. Safety: if a file changed since the index was built, stale edits are skipped
   rather than misplaced; if the edge function ever errors, Netlify serves the
   original page.

Keys come from the original text, so editing the HTML in `site/` later is safe:
edits keep applying to text that still exists. If you change a piece of text in
the code itself, its old edit stops applying (it shows as the new original in the editor).

## Accounts

- **Built-in owner:** username `admin`, password = the `ADMIN_PASSWORD`
  environment variable. It always works, so you can't get locked out. Use it to
  add the first people, then sign in as yourself.
- **People** (owners only, button in the top bar): add someone with a name,
  username and role. They get a temporary password, shown once, which they must
  replace with their own (10+ characters) the first time they sign in.
  Owners can change roles, reset passwords and remove people; any of these
  signs that person out at once.
- **Roles:** editors change copy; owners can also manage people.
- Passwords are stored only as salted scrypt hashes in Netlify Blobs (store
  `site-users`). Each person can change their own password from the menu
  under their name.

## Security

- Comments are stripped from every deployed HTML, JS and CSS file at build time,
  so internal notes in `site/` never reach visitors (the source keeps them).
- Security headers on every page (`netlify.toml` and `netlify/lib/security-headers.js`,
  keep the two in step): a Content Security Policy allowing only this site plus
  Google Fonts, the Phosphor icon CSS on unpkg.com and the YouTube/Zoho embeds;
  no framing (clickjacking); nosniff; strict referrer policy; HSTS.
  If you add a new third-party script, font, image host or embed, add its host
  to the policy or the browser will block it.
- The list of original copy is only served to signed-in editors
  (`/api/copy/manifest`), so text you've edited out isn't exposed.
- Admin sign-in is rate-limited; sessions expire after 12 hours.

## Setup on Netlify

1. Set the environment variable **`ADMIN_PASSWORD`** (scope: Functions) in
   *Project configuration → Environment variables*. Optionally set
   `SESSION_SECRET` to a long random string. Then redeploy.
2. Open `/admin/`, sign in, edit, publish.

Build command `npm run build`, publish directory `dist` (already in `netlify.toml`).

## Local development

```bash
npm install
```

```bash
npm run build
```

```bash
node tests/apply.test.mjs
```

```bash
ADMIN_PASSWORD=dev netlify dev
```

## Notes

- External assets still load from their CDNs as on the original site: Google
  Fonts and Phosphor icons (unpkg.com), the YouTube playlist and Zoho survey embeds.
- Links marked `TODO` in the original HTML (app store / web app links `href="#"`)
  were copied as-is. Link URLs aren't copy; change them in `site/`.
