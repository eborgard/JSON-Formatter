'use strict';

// ---------------------------------------------------------------------------
// Format registry
// ---------------------------------------------------------------------------
const FORMATS = {
  pretty:   { label: 'Pretty JSON',    lang: 'json',       ext: 'json' },
  minified: { label: 'Minified JSON',  lang: 'json',       ext: 'json' },
  yaml:     { label: 'YAML',           lang: 'yaml',       ext: 'yaml' },
  xml:      { label: 'XML',            lang: 'xml',        ext: 'xml'  },
  csv:      { label: 'CSV',            lang: 'plaintext',  ext: 'csv'  },
  toml:     { label: 'TOML',           lang: 'plaintext',  ext: 'toml' },
  js:       { label: 'JS Object',      lang: 'javascript', ext: 'js'   },
  ts:       { label: 'TypeScript',     lang: 'typescript', ext: 'ts'   },
  md:       { label: 'Markdown Table', lang: 'markdown',   ext: 'md'   },
  html:     { label: 'HTML Table',     lang: 'html',       ext: 'html' },
  sql:      { label: 'SQL INSERT',     lang: 'sql',        ext: 'sql'  },
};

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------
const state = {
  raw: '',
  parsed: undefined,   // undefined = not yet parsed; null = valid JSON null
  format: 'pretty',
  valid: null,         // null = empty, true = valid, false = invalid
  errorMsg: null,
};

let inputEditor  = null;
let outputEditor = null;
let monacoReady  = false;

// ---------------------------------------------------------------------------
// Monaco lazy-load
// ---------------------------------------------------------------------------
const MONACO_CDN = 'https://cdn.jsdelivr.net/npm/monaco-editor@0.47.0/min/vs';

function loadMonaco() {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Monaco load timeout')), 12000);
    const script = document.createElement('script');
    script.src = `${MONACO_CDN}/loader.js`;
    script.onload = () => {
      window.require.config({ paths: { vs: MONACO_CDN } });
      window.require(['vs/editor/editor.main'], () => {
        clearTimeout(timer);
        resolve(window.monaco);
      });
    };
    script.onerror = () => { clearTimeout(timer); reject(new Error('Monaco CDN unavailable')); };
    document.head.appendChild(script);
  });
}

function createEditors(monaco) {
  const preferDark = !window.matchMedia('(prefers-color-scheme: light)').matches;
  const theme = preferDark ? 'vs-dark' : 'vs';

  const inputWrap  = document.getElementById('input-wrap');
  const outputWrap = document.getElementById('output-wrap');

  // Hide fallback textareas; Monaco takes over their containers
  document.getElementById('input-fallback').style.display  = 'none';
  document.getElementById('output-fallback').style.display = 'none';

  const inputDiv  = document.createElement('div');
  const outputDiv = document.createElement('div');
  inputDiv.style.cssText  = 'position:absolute;inset:0;';
  outputDiv.style.cssText = 'position:absolute;inset:0;';
  inputWrap.appendChild(inputDiv);
  outputWrap.appendChild(outputDiv);

  const COMMON = {
    theme,
    fontSize: 13,
    lineHeight: 20,
    minimap: { enabled: false },
    scrollBeyondLastLine: false,
    automaticLayout: true,
    folding: true,
    bracketPairColorization: { enabled: true },
    tabSize: 2,
    insertSpaces: true,
    wordWrap: 'off',
    renderLineHighlight: 'line',
  };

  inputEditor = monaco.editor.create(inputDiv, {
    ...COMMON,
    value: state.raw,
    language: 'json',
    formatOnPaste: false,
  });

  outputEditor = monaco.editor.create(outputDiv, {
    ...COMMON,
    value: '',
    language: 'json',
    readOnly: true,
    renderLineHighlight: 'none',
    selectionHighlight: false,
  });

  inputEditor.onDidChangeModelContent(() => {
    handleInput(inputEditor.getValue());
  });

  monacoReady = true;
  if (state.raw) handleInput(state.raw);
}

// ---------------------------------------------------------------------------
// Input handling
// ---------------------------------------------------------------------------
function handleInput(text) {
  state.raw = text;

  if (!text.trim()) {
    state.parsed  = undefined;
    state.valid   = null;
    state.errorMsg = null;
    updateValidation();
    setOutput('');
    return;
  }

  const result = tryParse(text);
  if (result.ok) {
    state.parsed   = result.data;
    state.valid    = true;
    state.errorMsg = null;
  } else {
    state.parsed   = undefined;
    state.valid    = false;
    state.errorMsg = result.message;
  }

  updateValidation();
  if (state.valid) {
    runConvert();
  } else {
    setOutput('');
  }
}

function tryParse(text) {
  try {
    return { ok: true, data: JSON.parse(text) };
  } catch (e) {
    return { ok: false, message: friendlyError(e, text) };
  }
}

function friendlyError(e, text) {
  const raw = e.message || '';

  const posMatch = raw.match(/position (\d+)/i);
  if (posMatch) {
    const pos    = parseInt(posMatch[1], 10);
    const before = text.slice(0, pos);
    const line   = (before.match(/\n/g) || []).length + 1;
    const col    = pos - before.lastIndexOf('\n');
    const ch     = text[pos] != null ? `"${text[pos]}"` : 'end of input';
    return `Unexpected ${ch} at line ${line}, column ${col}.`;
  }
  if (/Unexpected end/i.test(raw))   return 'Incomplete JSON — a closing bracket or quote is missing.';
  if (/Unexpected token/i.test(raw)) return 'Invalid character found. Check for trailing commas, single quotes, or unquoted keys.';
  return 'Invalid JSON. Check the syntax and try again.';
}

// ---------------------------------------------------------------------------
// Conversion dispatch
// ---------------------------------------------------------------------------
function runConvert() {
  if (state.valid !== true) { setOutput(''); return; }
  try {
    setOutput(convert(state.parsed, state.format));
  } catch (e) {
    setOutput(`// Conversion error: ${e.message}`);
  }
}

function convert(data, fmt) {
  switch (fmt) {
    case 'pretty':   return JSON.stringify(data, null, 2);
    case 'minified': return JSON.stringify(data);
    case 'yaml':     return toYAML(data);
    case 'xml':      return toXML(data);
    case 'csv':      return toCSV(data);
    case 'toml':     return toTOML(data);
    case 'js':       return toJS(data);
    case 'ts':       return toTS(data);
    case 'md':       return toMarkdownTable(data);
    case 'html':     return toHTMLTable(data);
    case 'sql':      return toSQL(data);
    default:         return JSON.stringify(data, null, 2);
  }
}

// --- YAML ---
function toYAML(data) {
  if (typeof jsyaml === 'undefined') throw new Error('js-yaml not loaded');
  return jsyaml.dump(data, { indent: 2, lineWidth: 120, quotingType: '"', forceQuotes: false });
}

// --- XML ---
// The xml-js UMD build copies its exports (json2xml, js2xml, …) directly onto
// window, so call the global json2xml rather than a namespaced object.
function toXML(data) {
  const json2xml = window.json2xml;
  if (typeof json2xml !== 'function') throw new Error('xml-js not loaded');
  const payload = (Array.isArray(data) || data === null || typeof data !== 'object')
    ? { root: { item: data } }
    : { root: data };
  const body = json2xml(JSON.stringify(payload), { compact: true, spaces: 2 });
  return `<?xml version="1.0" encoding="UTF-8"?>\n${body}`;
}

// --- CSV ---
function toCSV(data) {
  if (typeof Papa === 'undefined') throw new Error('PapaParse not loaded');
  const rows = flattenToRows(data);
  return Papa.unparse(rows);
}

// --- TOML ---
function toTOML(data) {
  if (Array.isArray(data)) {
    if (data.every(v => isPlainObject(v))) {
      return data.map(item => `[[data]]\n${tomlFields(item)}`).join('\n\n');
    }
    throw new Error('TOML: arrays of mixed or primitive values at root are not supported. Use an object with an array property.');
  }
  if (!isPlainObject(data)) {
    throw new Error('TOML requires an object or array of objects at the root level.');
  }
  return tomlObject(data);
}

function tomlObject(obj) {
  const scalars  = [];
  const sections = [];

  for (const [key, val] of Object.entries(obj)) {
    if (val === null || typeof val !== 'object') {
      scalars.push(`${tomlKey(key)} = ${tomlValue(val)}`);
    } else if (Array.isArray(val)) {
      if (val.every(v => isPlainObject(v))) {
        sections.push(val.map(item => `[[${key}]]\n${tomlFields(item)}`).join('\n\n'));
      } else {
        scalars.push(`${tomlKey(key)} = [${val.map(tomlValue).join(', ')}]`);
      }
    } else {
      sections.push(`[${key}]\n${tomlFields(val)}`);
    }
  }

  return [...scalars, ...sections.map(s => '\n' + s)].join('\n').trimStart();
}

function tomlFields(obj) {
  return Object.entries(obj)
    .map(([k, v]) => {
      if (Array.isArray(v)) {
        if (v.every(item => !isPlainObject(item))) {
          return `${tomlKey(k)} = [${v.map(tomlValue).join(', ')}]`;
        }
        return `${tomlKey(k)} = [${v.map(item => isPlainObject(item) ? `{${Object.entries(item).map(([ik,iv]) => `${ik} = ${tomlValue(iv)}`).join(', ')}}` : tomlValue(item)).join(', ')}]`;
      }
      if (isPlainObject(v)) {
        return `${tomlKey(k)} = {${Object.entries(v).map(([ik,iv]) => `${ik} = ${tomlValue(iv)}`).join(', ')}}`;
      }
      return `${tomlKey(k)} = ${tomlValue(v)}`;
    })
    .join('\n');
}

function tomlKey(k) {
  return /^[A-Za-z0-9_-]+$/.test(k) ? k : JSON.stringify(k);
}

function tomlValue(v) {
  if (v === null)             return '""';
  if (typeof v === 'string')  return JSON.stringify(v);
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number')  return String(v);
  return JSON.stringify(String(v));
}

// --- JavaScript Object ---
function toJS(data) {
  const json = JSON.stringify(data, null, 2);
  return 'const data = ' + json.replace(/"([A-Za-z_$][A-Za-z0-9_$]*)"\s*:/g, '$1:');
}

// --- TypeScript Interface ---
function toTS(data) {
  const interfaces = [];
  inferInterface('Root', data, interfaces);
  return interfaces.reverse().join('\n\n');
}

function inferInterface(name, data, out) {
  if (Array.isArray(data)) {
    if (!data.length) return 'unknown[]';
    const itemType = inferInterface(`${name}Item`, data[0], out);
    return `${itemType}[]`;
  }
  if (isPlainObject(data)) {
    const fields = Object.entries(data).map(([k, v]) => {
      const safeName = /^[A-Za-z_$][A-Za-z0-9_$]*$/.test(k) ? k : `"${k}"`;
      return `  ${safeName}: ${inferInterface(capitalize(k), v, out)};`;
    });
    out.push(`interface ${name} {\n${fields.join('\n')}\n}`);
    return name;
  }
  if (data === null)          return 'null';
  if (typeof data === 'string')  return 'string';
  if (typeof data === 'number')  return 'number';
  if (typeof data === 'boolean') return 'boolean';
  return 'unknown';
}

// --- Markdown Table ---
function toMarkdownTable(data) {
  const rows = flattenToRows(data);
  if (!rows.length) return '_No tabular data — paste an array of objects for best results._';
  const keys  = Object.keys(rows[0]);
  const hdr   = `| ${keys.join(' | ')} |`;
  const sep   = `| ${keys.map(() => '---').join(' | ')} |`;
  const body  = rows.map(r => `| ${keys.map(k => mdEsc(String(r[k] ?? ''))).join(' | ')} |`).join('\n');
  return `${hdr}\n${sep}\n${body}`;
}

function mdEsc(s) { return s.replace(/\|/g, '\\|').replace(/\n/g, ' '); }

// --- HTML Table ---
function toHTMLTable(data) {
  const rows = flattenToRows(data);
  if (!rows.length) return '<!-- No tabular data found -->';
  const keys  = Object.keys(rows[0]);
  const thead = `  <thead>\n    <tr>${keys.map(k => `<th>${esc(k)}</th>`).join('')}</tr>\n  </thead>`;
  const tbody = `  <tbody>\n${rows.map(r =>
    `    <tr>${keys.map(k => `<td>${esc(String(r[k] ?? ''))}</td>`).join('')}</tr>`
  ).join('\n')}\n  </tbody>`;
  return `<table>\n${thead}\n${tbody}\n</table>`;
}

// --- SQL INSERT ---
function toSQL(data) {
  const rows = flattenToRows(data);
  if (!rows.length) return '-- No tabular data found';
  const keys = Object.keys(rows[0]);
  const cols = keys.map(k => `\`${k}\``).join(', ');
  return rows.map(r => {
    const vals = keys.map(k => {
      const v = r[k];
      if (v === null || v === undefined) return 'NULL';
      if (typeof v === 'number' || typeof v === 'boolean') return String(v);
      return `'${String(v).replace(/'/g, "''")}'`;
    }).join(', ');
    return `INSERT INTO json_data (${cols}) VALUES (${vals});`;
  }).join('\n');
}

// ---------------------------------------------------------------------------
// Helpers shared by tabular converters
// ---------------------------------------------------------------------------
function flattenToRows(data) {
  if (Array.isArray(data)) {
    if (data.every(isPlainObject)) return data.map(flattenObj);
    return data.map((v, i) => ({ index: i, value: typeof v === 'object' ? JSON.stringify(v) : v }));
  }
  if (isPlainObject(data)) {
    // Find first array-of-objects property and prefer it
    for (const val of Object.values(data)) {
      if (Array.isArray(val) && val.length && val.every(isPlainObject)) {
        return val.map(flattenObj);
      }
    }
    return [flattenObj(data)];
  }
  return [{ value: data }];
}

function flattenObj(obj, prefix = '') {
  const out = {};
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (isPlainObject(v)) {
      Object.assign(out, flattenObj(v, key));
    } else if (Array.isArray(v)) {
      out[key] = JSON.stringify(v);
    } else {
      out[key] = v;
    }
  }
  return out;
}

function isPlainObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
function capitalize(s) { return s ? s[0].toUpperCase() + s.slice(1) : s; }
function esc(s) {
  return s.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

// ---------------------------------------------------------------------------
// Formatting tools (transforms applied to input)
// ---------------------------------------------------------------------------
function sortKeysDeep(val) {
  if (Array.isArray(val))  return val.map(sortKeysDeep);
  if (isPlainObject(val))  return Object.fromEntries(Object.keys(val).sort().map(k => [k, sortKeysDeep(val[k])]));
  return val;
}

function removeEmptyDeep(val) {
  if (Array.isArray(val)) {
    return val.map(removeEmptyDeep).filter(v => !isEmptyValue(v));
  }
  if (isPlainObject(val)) {
    const obj = {};
    for (const [k, v] of Object.entries(val)) {
      const cleaned = removeEmptyDeep(v);
      if (!isEmptyValue(cleaned)) obj[k] = cleaned;
    }
    return obj;
  }
  return val;
}

function isEmptyValue(v) {
  if (v === '')   return true;
  if (Array.isArray(v) && v.length === 0) return true;
  if (isPlainObject(v) && Object.keys(v).length === 0) return true;
  return false;
}

function removeNullsDeep(val) {
  if (val === null)       return undefined;
  if (Array.isArray(val)) return val.map(removeNullsDeep).filter(v => v !== undefined);
  if (isPlainObject(val)) {
    const obj = {};
    for (const [k, v] of Object.entries(val)) {
      const r = removeNullsDeep(v);
      if (r !== undefined) obj[k] = r;
    }
    return obj;
  }
  return val;
}

function applyTransform(fn) {
  if (state.valid !== true) { showToast('Fix invalid JSON first.'); return; }
  try {
    let result = fn(state.parsed);
    if (result === undefined) result = Array.isArray(state.parsed) ? [] : {};
    const text = JSON.stringify(result, null, 2);
    setInputValue(text);
    handleInput(text);
  } catch (e) {
    showToast(`Error: ${e.message}`);
  }
}

// ---------------------------------------------------------------------------
// UI helpers
// ---------------------------------------------------------------------------
function setInputValue(text) {
  if (inputEditor) {
    inputEditor.setValue(text);
    inputEditor.setScrollPosition({ scrollTop: 0 });
  } else {
    const ta = document.getElementById('input-fallback');
    ta.value = text;
  }
}

function getOutputValue() {
  return outputEditor ? outputEditor.getValue() : document.getElementById('output-fallback').value;
}

function setOutput(text) {
  if (outputEditor && monacoReady) {
    const fmt = FORMATS[state.format] || FORMATS.pretty;
    window.monaco.editor.setModelLanguage(outputEditor.getModel(), fmt.lang);
    outputEditor.setValue(text);
    outputEditor.setScrollPosition({ scrollTop: 0 });
  } else {
    document.getElementById('output-fallback').value = text;
  }
}

function updateValidation() {
  const badge = document.getElementById('val-badge');
  const dot   = document.getElementById('val-dot');
  const text  = document.getElementById('val-text');
  const bar   = document.getElementById('val-bar');
  const msg   = document.getElementById('val-msg');

  if (state.valid === null) {
    badge.className = 'val-badge';
    dot.style.background = '';
    text.textContent = '';
    bar.classList.remove('show');
  } else if (state.valid === true) {
    badge.className = 'val-badge valid';
    text.textContent = 'Valid JSON';
    bar.classList.remove('show');
  } else {
    badge.className = 'val-badge invalid';
    text.textContent = 'Invalid JSON';
    bar.classList.add('show');
    msg.textContent = state.errorMsg || 'Invalid JSON.';
  }
}

function setFormat(fmt) {
  state.format = fmt;
  document.querySelectorAll('.fmt-pill').forEach(btn => {
    const active = btn.dataset.fmt === fmt;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
  runConvert();
}

function showToast(msg, ms = 2200) {
  const el = document.getElementById('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), ms);
}

// ---------------------------------------------------------------------------
// Copy & Download
// ---------------------------------------------------------------------------
async function copyOutput() {
  const text = getOutputValue();
  if (!text) { showToast('Nothing to copy.'); return; }
  try {
    await navigator.clipboard.writeText(text);
    showToast('Copied to clipboard!');
    // Activation event: user took a converted result. Privacy: sends only the
    // chosen output format label — never the JSON content. Guarded so a
    // blocked/absent GA (injected by the web build) never throws.
    if (typeof gtag === 'function') gtag('event', 'convert', { format: state.format });
  } catch {
    showToast('Copy failed — select all and copy manually.');
  }
}

function downloadOutput() {
  const text = getOutputValue();
  if (!text) { showToast('Nothing to download.'); return; }
  const fmt  = FORMATS[state.format] || FORMATS.pretty;
  const blob = new Blob([text], { type: 'text/plain;charset=utf-8' });
  const url  = URL.createObjectURL(blob);
  const a    = Object.assign(document.createElement('a'), { href: url, download: `output.${fmt.ext}` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  // Activation event: user downloaded a converted result. Privacy: only the
  // format label is sent — never the JSON content. Guarded (see copyOutput).
  if (typeof gtag === 'function') gtag('event', 'convert', { format: state.format });
}

// ---------------------------------------------------------------------------
// File loading
// ---------------------------------------------------------------------------
function loadFile(file) {
  if (!file) return;
  if (file.size > 50 * 1024 * 1024) { showToast('File too large (max 50 MB).'); return; }
  if (file.size > 10 * 1024 * 1024) showToast('Large file — conversion may be slow.', 4000);
  const reader = new FileReader();
  reader.onload  = e => { const t = e.target.result; setInputValue(t); handleInput(t); };
  reader.onerror = () => showToast('Could not read the file.');
  reader.readAsText(file, 'utf-8');
}

// ---------------------------------------------------------------------------
// Sample JSON
// ---------------------------------------------------------------------------
const SAMPLE = JSON.stringify({
  id: 1,
  name: 'Alice Johnson',
  email: 'alice@example.com',
  active: true,
  score: 98.5,
  tags: ['developer', 'typescript', 'open-source'],
  address: { street: '123 Main St', city: 'Springfield', state: 'IL', zip: '62701' },
  orders: [
    { id: 101, item: 'Laptop',  qty: 1, price: 1299.99 },
    { id: 102, item: 'Mouse',   qty: 2, price: 29.99   },
    { id: 103, item: 'USB Hub', qty: 1, price: 49.99   },
  ],
}, null, 2);

// ---------------------------------------------------------------------------
// Event wiring
// ---------------------------------------------------------------------------
function initEvents() {
  // Format pills
  document.querySelectorAll('.fmt-pill').forEach(btn =>
    btn.addEventListener('click', () => setFormat(btn.dataset.fmt))
  );

  // Fallback textarea (Monaco not loaded)
  const fallback = document.getElementById('input-fallback');
  fallback.addEventListener('input', () => handleInput(fallback.value));

  // --- Input toolbar ---
  document.getElementById('btn-paste').addEventListener('click', async () => {
    try {
      const t = await navigator.clipboard.readText();
      setInputValue(t);
      handleInput(t);
    } catch {
      showToast('Clipboard access denied — use Ctrl+V to paste.');
    }
  });

  document.getElementById('btn-upload').addEventListener('click', () =>
    document.getElementById('file-input').click()
  );

  document.getElementById('file-input').addEventListener('change', e => {
    loadFile(e.target.files[0]);
    e.target.value = '';
  });

  document.getElementById('btn-sample').addEventListener('click', () => {
    setInputValue(SAMPLE);
    handleInput(SAMPLE);
  });

  document.getElementById('btn-clear').addEventListener('click', () => {
    setInputValue('');
    handleInput('');
  });

  // --- Format tools ---
  document.getElementById('btn-pretty').addEventListener('click', () => {
    if (state.valid !== true) { showToast('Fix invalid JSON first.'); return; }
    const t = JSON.stringify(state.parsed, null, 2);
    setInputValue(t); handleInput(t);
  });

  document.getElementById('btn-minify').addEventListener('click', () => {
    if (state.valid !== true) { showToast('Fix invalid JSON first.'); return; }
    const t = JSON.stringify(state.parsed);
    setInputValue(t); handleInput(t);
  });

  document.getElementById('btn-sort').addEventListener('click', () =>
    applyTransform(sortKeysDeep)
  );

  document.getElementById('btn-rm-empty').addEventListener('click', () =>
    applyTransform(d => removeEmptyDeep(d))
  );

  document.getElementById('btn-rm-null').addEventListener('click', () =>
    applyTransform(d => { const r = removeNullsDeep(d); return r !== undefined ? r : (Array.isArray(d) ? [] : {}); })
  );

  document.getElementById('btn-escape').addEventListener('click', () => {
    if (state.valid !== true) { showToast('Fix invalid JSON first.'); return; }
    const t = JSON.stringify(JSON.stringify(state.parsed));
    setInputValue(t); handleInput(t);
  });

  document.getElementById('btn-unescape').addEventListener('click', () => {
    try {
      const inner = JSON.parse(state.raw);
      if (typeof inner !== 'string') { showToast('Input is not an escaped JSON string.'); return; }
      setInputValue(inner); handleInput(inner);
    } catch {
      showToast('Could not unescape — input must be a quoted JSON string.');
    }
  });

  // --- Output toolbar ---
  document.getElementById('btn-copy').addEventListener('click', copyOutput);
  document.getElementById('btn-download').addEventListener('click', downloadOutput);

  // --- Drag & drop ---
  const workspace = document.querySelector('.app-workspace');
  workspace.addEventListener('dragover', e => { e.preventDefault(); workspace.classList.add('dragover'); });
  workspace.addEventListener('dragleave', e => { if (!workspace.contains(e.relatedTarget)) workspace.classList.remove('dragover'); });
  workspace.addEventListener('drop', e => {
    e.preventDefault();
    workspace.classList.remove('dragover');
    const file = e.dataTransfer.files[0];
    if (!file) return;
    if (!/\.json$/i.test(file.name) && file.type !== 'application/json') {
      showToast('Please drop a .json file.'); return;
    }
    loadFile(file);
  });
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
document.addEventListener('DOMContentLoaded', () => {
  initEvents();
  loadMonaco()
    .then(monaco => createEditors(monaco))
    .catch(err => console.warn('Monaco unavailable, using textarea fallback.', err));
});
