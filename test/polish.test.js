const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(root, 'app.html'), 'utf8');
const css = fs.readFileSync(path.join(root, 'polish.css'), 'utf8');
const js = fs.readFileSync(path.join(root, 'polish.js'), 'utf8');

test('polish loads after the design system and CRM', () => {
  assert.ok(html.indexOf('href="polish.css?') > html.indexOf('href="style.css?'));
  assert.ok(html.indexOf('src="polish.js?') > html.indexOf('src="app.js?'));
  assert.ok(html.includes('class="app"') && html.includes('id="view"') && html.includes('id="side"'));
});

test('all versioned CRM resources use one cache version', () => {
  const versions = [...html.matchAll(/(?:src|href)="(?:app|crm|style|polish|objects-pro|estimate-pro|operations-pro|readiness-pro|materials-pro|smeta-ui|ux-pro|money-pro|agents-pro|word-export|intake)\.(?:js|css)\?v=([a-z0-9]+)"/g)].map(m => m[1]);
  assert.equal(versions.length, 16);
  assert.equal(new Set(versions).size, 1);
});

test('real CRM containers shrink and long content wraps', () => {
  assert.match(css, /\.dlay[\s\S]*?min-width:0/);
  assert.match(css, /\.cli b[\s\S]*?overflow-wrap:anywhere/);
  assert.match(css, /\.tw\{[^}]*overflow-x:auto/);
  assert.match(css, /font-variant-numeric:tabular-nums/);
  assert.match(css, /\.kpi b\{font-size:20px/);
});

test('narrow layouts keep cards and dialogs inside the viewport', () => {
  assert.ok(css.includes('@media (max-width:640px)'));
  assert.ok(css.includes('@media (max-width:380px)'));
  assert.match(css, /100dvh/);
  assert.match(css, /\.docg,\.cgrid,\.rbg\{grid-template-columns:minmax\(0,1fr\)\}/);
});

test('ruble formatting is nonbreaking and observes dynamic CRM screens', () => {
  assert.match(js, /replace\(\/ \+\(\?=₽\)\/g, '\\u00A0'\)/);
  assert.match(js, /new MutationObserver/);
  assert.match(js, /childList:true, subtree:true/);
});

test('deal panel keeps the phone, stages and customer path readable', () => {
  assert.match(css, /\.pcall a\.btn\{[^}]*white-space:nowrap/);
  assert.match(css, /\.pcall\{display:grid/);
  assert.match(css, /\.stbar\.sm\{display:grid/);
  assert.match(css, /\.stbar\.sm button\{[^}]*white-space:normal/);
  assert.match(css, /\.msteps\{display:grid[^}]*overflow:visible/);
  assert.match(css, /\.mst\{min-width:0/);
  assert.match(css, /\.peek \.pb\{overflow-x:hidden/);
});

test('long titles, client contacts and task metadata stay fully visible', () => {
  assert.match(css, /#ttl\{[^}]*display:block[^}]*white-space:normal[^}]*overflow:visible[^}]*-webkit-line-clamp:unset/);
  assert.match(css, /\.chead \.grow small,\.cli \.grow small,\.task \.grow small,\.att \.grow small\{[^}]*white-space:normal[^}]*overflow:visible[^}]*text-overflow:clip/);
});

test('desktop sidebar stays fixed and keeps its own vertical scroll', () => {
  assert.match(css, /@media \(min-width:861px\)\{[\s\S]*?\.side\{[^}]*position:fixed[^}]*overflow-y:auto/);
  assert.match(css, /@media \(min-width:861px\)\{[\s\S]*?\.main\{grid-column:2\}/);
  assert.match(css, /html\.navmini \.side\{width:68px\}/);
  assert.match(css, /@media \(min-width:861px\)\{[\s\S]*?html,body\{overflow-x:clip\}/);
});

test('objects workspace loads before the isolated CRM startup', () => {
  assert.ok(html.indexOf('src="objects-pro.js?') > html.indexOf('src="crm.js?'));
  assert.ok(html.indexOf('src="objects-pro.js?') < html.indexOf('src="intake.js?'));
  const intake = fs.readFileSync(path.join(root, 'intake.js'), 'utf8');
  const objects = fs.readFileSync(path.join(root, 'objects-pro.js'), 'utf8');
  assert.match(intake, /window\.DPRO_PATCHES/);
  assert.match(objects, /\/\* ================= запуск =================/);
  assert.ok(objects.includes("$('.smtot, .smsum', w)"));
  assert.match(css, /\.objkpis\{/);
  assert.match(css, /\.smfind\{/);
  assert.match(css, /\.smquick\{/);
});


test('estimate Pro loads after objects and before isolated startup', () => {
  assert.ok(html.indexOf('src="estimate-pro.js?') > html.indexOf('src="objects-pro.js?'));
  assert.ok(html.indexOf('src="estimate-pro.js?') < html.indexOf('src="intake.js?'));
  const estimate = fs.readFileSync(path.join(root, 'estimate-pro.js'), 'utf8');
  assert.match(estimate, /window\.DPRO_PATCHES/);
  assert.match(estimate, /start: '\/\* ================= запуск ================='/);
  assert.match(estimate, /function estWorkPicker\(/);
  assert.match(estimate, /function estSectionsDlg\(/);
  assert.match(estimate, /function estCustomWorkDlg\(/);
  assert.match(estimate, /xlsClient = function/);
  assert.match(estimate, /x\.smSections = o\.smSections/);
  assert.match(css, /\.estsections\{/);
  assert.match(css, /\.est-pick-target\{/);
  assert.match(css, /\.est-line-sec\{/);
});
