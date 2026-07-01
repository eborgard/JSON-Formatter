# CLAUDE.md — JSON Formatter

## Project Overview

**Project Name:** JSON Formatter

JSON Formatter is a lightweight, privacy-focused web application that formats, validates, and converts JSON into multiple human-readable and developer-friendly formats. All processing happens locally in the user's browser. No uploaded data is ever transmitted to a server.

The application should be extremely fast, simple to use, and work well on both desktop and mobile devices.

---

## Framework Alignment (Read First)

This app is part of the **Simple Apps** collection. The locked source of truth for all design and architecture decisions is:

- `D:\Simple Apps\DESIGN.md` — visual direction (navy chrome, E&S monogram, tokens.css design system)
- `D:\Simple Apps\CLAUDE.md` — global project policy (never guess, web-only, canonical adding-an-app order)
- `D:\Simple Apps\build\apps.config.js` — manifest (single source of truth for slug, name, category, ready flag)

When this CLAUDE.md conflicts with any of the above, the framework files win.

### Resolved Conflicts vs. Original Spec

The original spec requested React, Next.js, TypeScript, Tailwind CSS, and shadcn/ui. **These are not used.** The build system copies `app/` verbatim — there is no per-app compile step, no bundler, and no npm. The resolutions below apply:

| Spec Item | Resolution |
|-----------|------------|
| React / Next.js / TypeScript | **Vanilla HTML/CSS/JS** (same pattern as Image Compressor) |
| Tailwind CSS | **`tokens.css`** (shared design system, copied to `styles.css` at build) |
| shadcn/ui | **Custom components** using `tokens.css` variables |
| Monaco Editor (bundled) | **Monaco from CDN, lazy-loaded** after initial page paint |
| js-yaml / xml-js / PapaParse | **CDN or single-file vendor copies** in `app/lib/` |
| "Zero analytics" | **GA4 required** (`G-F87G0WELJ1`) — the `/build` skill fails without it on every page |
| "JSON Converter" (name) | **"JSON Formatter"** — matches manifest stub and live SOON tile |

---

## Primary Goals

- Build a polished, professional developer utility.
- Zero backend. Zero server. Zero uploads.
- Zero user accounts. Zero cookies.
- Instant conversion and formatting.
- Responsive design — desktop two-column, mobile stacked.
- Accessible interface (WCAG AA).
- Dark mode support (via `tokens.css` `prefers-color-scheme`).
- Mobile-first.

---

## Folder Structure

Standard Simple Apps structure:

```
JSON Formatter/
├── CLAUDE.md              ← this file
├── app/                   ← live in-browser tool (copied verbatim to dist-web/json-formatter/app/)
│   ├── index.html         ← app shell (noindex; links ../styles.css)
│   ├── app.js             ← main app logic
│   ├── style.css          ← app-specific styles on top of tokens.css
│   └── lib/               ← vendored/helper JS modules
│       ├── yaml.min.js    ← js-yaml (single-file CDN vendor copy)
│       ├── xmljs.min.js   ← xml-js (single-file CDN vendor copy)
│       └── papaparse.min.js ← PapaParse (single-file CDN vendor copy)
└── landing/               ← marketing landing page
    ├── index.html         ← uses @@include partials (expanded at build time)
    ├── og-image.jpg       ← 1200×630 Open Graph card
    ├── favicon.svg, favicon.ico, apple-touch-icon.png, site.webmanifest
    └── screenshots/
        └── app-screenshot.png   ← product shot (becomes hub card thumbnail)
```

---

## Tech Stack

- **HTML/CSS/JS** — no framework, no bundler, no npm
- **Monaco Editor** — loaded from CDN (`cdn.jsdelivr.net`), lazy-loaded after initial paint
- **js-yaml** — vendored single-file build in `app/lib/yaml.min.js`
- **xml-js** — vendored single-file build in `app/lib/xmljs.min.js`
- **PapaParse** — vendored single-file build in `app/lib/papaparse.min.js`
- **TOML** — lightweight vanilla implementation or small CDN vendor (no heavy dep)
- **Design system** — `shared/tokens.css` (copied to `../styles.css` relative to `app/`)

---

## Core Features

### JSON Input

Users can:
- Paste JSON directly into the editor
- Drag and drop a `.json` file
- Upload a `.json` file via file input
- Load sample JSON (a button that inserts a rich example object)

Provide clear, friendly validation messages when JSON is invalid. Never expose raw `JSON.parse` error strings — interpret and explain them.

---

### Output Formats

Support converting JSON to all of the following:

| Format | Notes |
|--------|-------|
| Pretty Printed JSON | 2-space indent, default view |
| Minified JSON | Single line, no whitespace |
| YAML | via js-yaml |
| XML | via xml-js, wraps in `<root>` |
| CSV | via PapaParse; flattens first-level array or object array |
| TOML | lightweight implementation |
| JavaScript Object | `const data = { ... }` (not valid JSON, uses unquoted keys where safe) |
| TypeScript Interface | Infers interface from shape |
| Markdown Table | Flattens array of objects to `| key | value |` table |
| HTML Table | Same but as `<table>` |
| SQL INSERT | `INSERT INTO json_data (col) VALUES (val);` — infers table from data |

Each conversion appears instantly (synchronously, no async needed for typical payloads).

---

### Formatting Tools

Toolbar actions that transform the input in-place:

- **Pretty Print** — re-indent with 2 spaces
- **Minify** — collapse to one line
- **Sort Keys** — alphabetically sort all object keys (deep)
- **Remove Empty Properties** — delete keys whose value is `""`, `[]`, or `{}`
- **Remove Null Values** — delete keys whose value is `null`
- **Escape JSON** — stringify the JSON string (double-escape for embedding)
- **Unescape JSON** — parse escaped JSON string back

---

### Validation

Display clearly:
- ✓ **Valid JSON** — green indicator
- ✗ **Invalid JSON** — red indicator with:
  - Friendly explanation (e.g. "Missing closing bracket on line 12")
  - Line/column hint when available
  - Never raw `SyntaxError: Unexpected token` dumps

---

### User Interface

#### Layout

- **Desktop:** Two-column — input editor left, converted output right
- **Mobile:** Stacked vertically (input on top, output below)
- App shell uses `body.shell` (full-bleed, not `sa-boxed`) to give the editor maximum width

#### Toolbar (above input editor)

Buttons: **Paste** · **Upload** · **Sample** · **Clear**

Buttons above or beside output: **Copy** · **Download** · **Format selector**

#### Conversion Selector

Display formats as a **grid of pill/tab buttons**, not a dropdown menu. Group if needed:
- Row 1: Pretty · Minified · YAML · XML · CSV · TOML
- Row 2: JS Object · TS Interface · MD Table · HTML Table · SQL

Active format highlighted with accent color `#2f6df0`.

#### Editor

- Monaco Editor, lazy-loaded from CDN
- Language: `json` for input, appropriate language per output format
- Theme: matches dark/light mode preference
- Features: syntax highlighting, line numbers, bracket matching, JSON validation markers
- Monospace font (Monaco's built-in)
- If Monaco fails to load (CDN down), fall back to a styled `<textarea>` with monospace font

---

## App Shell Reference

```html
<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>JSON Formatter — format, validate & convert JSON in your browser</title>
  <meta name="robots" content="noindex,follow" />
  <link rel="icon" href="../favicon.svg" type="image/svg+xml" />
  <link rel="stylesheet" href="../styles.css" />
  <link rel="stylesheet" href="style.css" />
  <!-- @@include partials/analytics.html -->
</head>
<body class="shell">
  <!-- @@include partials/app-header.html -->
  <main class="app-row">
    <!-- Input panel -->
    <!-- Output panel -->
  </main>
  <!-- @@include partials/app-footer.html -->
  <script src="lib/yaml.min.js"></script>
  <script src="lib/xmljs.min.js"></script>
  <script src="lib/papaparse.min.js"></script>
  <script src="app.js"></script>
</body>
</html>
```

Monaco is NOT in a `<script>` tag at page load — it is injected by `app.js` after `DOMContentLoaded` using a dynamic `import()` or script-tag injection pointed at the CDN.

---

## Monaco Editor — Lazy Load Pattern

```js
// Load Monaco from CDN after initial paint
function loadMonaco() {
  return new Promise((resolve) => {
    if (window.monaco) { resolve(window.monaco); return; }
    const script = document.createElement('script');
    script.src = 'https://cdn.jsdelivr.net/npm/monaco-editor@0.47.0/min/vs/loader.js';
    script.onload = () => {
      require.config({ paths: { vs: 'https://cdn.jsdelivr.net/npm/monaco-editor@0.47.0/min/vs' } });
      require(['vs/editor/editor.main'], () => resolve(window.monaco));
    };
    document.head.appendChild(script);
  });
}
```

If `loadMonaco()` rejects or times out after 5 seconds, show the `<textarea>` fallback.

---

## Privacy

Everything runs locally in the browser.

Never:
- Upload files to any server
- Store user data beyond current session
- Use cookies
- Track users beyond GA4 (anonymized, no personal data)
- Require login

Privacy is the headline selling point. Repeat it in the landing hero, feature list, and app UI.

---

## Performance

Targets:
- **Lighthouse 95+**
- Conversions are synchronous and instant for files up to ~5 MB
- Monaco lazy-loads after DOMContentLoaded (does not block initial paint)
- Vendor libs loaded as local files (no CDN latency for core libs)
- No unnecessary dependencies

---

## Accessibility

Meet WCAG AA:
- All interactive elements keyboard-navigable
- Visible focus states (use `tokens.css` `:focus-visible` styles)
- ARIA labels on icon-only buttons
- Proper `<label>` associations
- Screen reader announcements for validation state changes (`role="status"` or `aria-live`)
- High color contrast (check against `tokens.css` color vars)

---

## Error Handling

Handle gracefully:
- Invalid JSON (parse error → friendly message)
- Empty input (show prompt, not error)
- Non-JSON file uploaded (friendly rejection)
- File too large (>10 MB: warn, still try; >50 MB: hard reject with message)
- Encoding issues (UTF-8 assumed; warn if detection fails)
- Monaco CDN failure (silent fallback to `<textarea>`)
- Conversion library failure (show error in output panel, keep input intact)

---

## Downloads

Allow exporting converted output as the appropriate file type:
- `.json` — Pretty/Minified JSON
- `.yaml` — YAML output
- `.xml` — XML output
- `.csv` — CSV output
- `.sql` — SQL INSERT output
- `.md` — Markdown Table output
- `.html` — HTML Table output
- `.txt` — JS Object, TS Interface, TOML, or any text output

Download button triggers `URL.createObjectURL(new Blob([...]))` — no server involved.

---

## Landing Page

Standard Simple Apps landing structure using `@@include` partials:

```html
<!DOCTYPE html>
<html lang="en">
<head>
  <!-- @@include partials/head-common.html -->
  <title>JSON Formatter — Format, Validate & Convert JSON Free (No Upload)</title>
  <meta name="description" content="..." />
  <link rel="canonical" href="https://simpleapps.eandsemporium.com/json-formatter/" />
  <!-- OG, Twitter, JSON-LD -->
</head>
<body>
  <!-- stickybar -->
  <!-- @@include partials/header.html -->
  <main class="wrap">
    <section class="hero"> ... </section>
    <!-- Features, How it works, FAQ, endCTA -->
  </main>
  <!-- @@include partials/footer.html -->
  <!-- @@include partials/stickybar.js -->
</body>
</html>
```

Landing hero headline should lead with privacy: *"A JSON formatter that never uploads your data."*

---

## SEO

Include:
- Descriptive `<title>` (landing only — app shell uses `noindex`)
- `<meta name="description">`
- Open Graph tags (`og:title`, `og:description`, `og:image`, `og:url`)
- Twitter card tags
- JSON-LD `SoftwareApplication` structured data
- `<link rel="canonical">`

---

## Nice-to-Have Features (implement if time allows, do not block launch)

- JSON tree viewer (collapsible nodes)
- Search within JSON (highlight matching keys/values)
- JSON diff viewer (paste two JSONs, see diff)
- JSON path explorer (click a node → shows its path)
- Schema generator (infer JSON Schema from input)
- JSON schema validator (validate input against a provided schema)
- Sample datasets (people, products, API response, nested structure)
- Undo/redo (Monaco provides this natively)
- Auto-save input in `localStorage` (opt-in, off by default)

---

## Manifest Entry (apps.config.js)

When ready to wire into the build, add to `apps.config.js`:

```js
{
  slug: 'json-formatter',
  name: 'JSON Formatter',
  dir: 'JSON Formatter',
  appSourceDir: 'JSON Formatter/app',
  landingDir: 'JSON Formatter/landing',
  tagline: 'Format, validate & convert JSON — instantly, in your browser.',
  category: 'Developer',
  keywords: ['json', 'formatter', 'validator', 'converter', 'yaml', 'xml', 'csv'],
  cardBlurb: 'Paste JSON, instantly format, validate, and convert to YAML, XML, CSV, SQL, TypeScript, and more.',
  icon: `<svg ...>...</svg>`,
  og: { file: 'og-image.jpg', w: 1200, h: 630 },
  screenshots: [{ file: 'screenshots/app-screenshot.png', title: 'JSON Formatter in action' }],
  llms: 'JSON Formatter: format, validate, and convert JSON to YAML/XML/CSV/SQL/TypeScript, all in the browser.',
  hasInstaller: false,
  ready: false,   // flip to true when app + landing are complete and verified
}
```

---

## Success Criteria

The finished app should feel like a polished developer tool that someone would happily bookmark and use daily:

- Paste JSON, see it formatted in under 100 ms
- Switch output formats instantly (no reload, no spinner)
- Privacy messaging is prominent and believable
- Works on a phone in portrait mode
- Keyboard-navigable from input to output to download without a mouse
- Lighthouse 95+ on the landing page
