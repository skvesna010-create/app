const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'app.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'polish.css'), 'utf8');

test('production polish is loaded after the design system', () => {
  const base = html.indexOf('href="style.css?');
  const polish = html.indexOf('href="polish.css?');
  assert.ok(base >= 0, 'base stylesheet is missing');
  assert.ok(polish > base, 'polish stylesheet must load after style.css');
});

test('all versioned CRM resources use one cache version', () => {
  const versions = [...html.matchAll(/(?:src|href)="(?:app|crm|style|polish)\.(?:js|css)\?v=([a-z0-9]+)"/g)].map(m => m[1]);
  assert.equal(versions.length, 4);
  assert.equal(new Set(versions).size, 1);
});

test('polish protects shrinking containers and long content', () => {
  assert.match(css, /\.card[\s\S]*?min-width:0/);
  assert.match(css, /overflow-wrap:anywhere/);
  assert.match(css, /\.tblwrap[^{]*\{[^}]*overflow-x:auto/);
  assert.match(css, /font-variant-numeric:tabular-nums/);
});

test('responsive layouts cover tablet and narrow phones', () => {
  for (const width of [1024, 768, 480, 360]) {
    assert.ok(css.includes(`@media (max-width:${width}px)`), `missing ${width}px layout`);
  }
  assert.match(css, /\.board\{grid-template-columns:minmax\(0,1fr\)\}/);
  assert.match(css, /\.kpis\{grid-template-columns:minmax\(0,1fr\)\}/);
});

test('dialogs and notifications remain inside the dynamic viewport', () => {
  assert.match(css, /100dvh/);
  assert.match(css, /\.toast\{max-width:calc\(100vw - 32px\)/);
  assert.match(css, /\.dpbody,\.mbody\{[^}]*overflow-x:hidden/);
});
