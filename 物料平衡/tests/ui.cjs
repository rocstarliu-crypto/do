/* 无浏览器依赖的页面状态和导出逻辑检查；不代替真实浏览器视觉验收。 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const base = path.join(__dirname, '..');
const html = fs.readFileSync(path.join(base, 'index.html'), 'utf8');
const source = fs.readFileSync(path.join(base, 'app.js'), 'utf8');
const embedded = html.match(/<script id="sample-data" type="application\/json">([\s\S]*?)<\/script>/);
assert.ok(embedded && !embedded[1].includes('__EMBED_SAMPLE_JSON__'));
const data = JSON.parse(embedded[1]);
assert.equal(data.stages.length, 3);
const listeners = {}, store = new Map(), blobs = [];
const classList = { add() {}, remove() {}, toggle() {} };
const app = { innerHTML: '', classList, addEventListener(name, fn) { listeners['app:' + name] = fn; }, focus() {}, querySelector() { return null; } };
const toast = { textContent: '', classList };
const nodes = {
  'sample-data': { textContent: embedded[1] }, app, toast,
  'save-json': { addEventListener(name, fn) { listeners['save:' + name] = fn; } },
  'restore-demo': { addEventListener(name, fn) { listeners['reset:' + name] = fn; } },
  'load-json': { addEventListener(name, fn) { listeners['load:' + name] = fn; } }
};
const document = {
  getElementById(id) { return nodes[id]; },
  querySelectorAll() { return Array.from({ length: 6 }, () => ({ dataset: { tab: 'overview' }, classList })); },
  addEventListener(name, fn) { listeners['doc:' + name] = fn; },
  createElement() { return { href: '', download: '', click() {}, remove() {} }; },
  body: { append() {} }
};
const localStorage = { getItem(key) { return store.get(key) || null; }, setItem(key, value) { store.set(key, value); } };
const engine = require('../core.js');
vm.runInNewContext(source, {
  document, localStorage, globalThis: { MaterialBalance: engine },
  URL: { createObjectURL(blob) { blobs.push(blob); return 'blob:fake'; }, revokeObjectURL() {} },
  Blob, setTimeout: () => 0, clearTimeout: () => {}, confirm: () => true, prompt: () => 'KCl', window: { print() {} }
}, { filename: 'app.js' });
assert.ok(app.innerHTML.includes('项目总览') && app.innerHTML.includes('聚合氯化铝'));

function click(action, arg) {
  const target = { dataset: { action, arg }, closest(selector) { if (selector === '[data-action]') return this; return null; } };
  listeners['doc:click']({ target, detail: 0 });
}
function edit(pathName, value, kind) {
  listeners['app:change']({ target: { dataset: { edit: pathName, ...(kind === 'percent' ? { percent: '1' } : {}) }, value: String(value), type: kind === 'number' ? 'number' : 'text', focus() {} } });
}
click('tab', 'stages');
assert.ok(app.innerHTML.includes('本工序反应计算明细'));
assert.ok(app.innerHTML.includes('过滤（可选）'));
click('tab', 'results');
assert.ok(app.innerHTML.includes('年度工序物料账') && app.innerHTML.includes('单批次工序物料账'));
click('tab', 'elements');
assert.ok(app.innerHTML.includes('组成未知'));
click('tab', 'feeds');
assert.ok(app.innerHTML.includes('HCl:31'));
edit('feeds.1.mass', 16000, 'number');
assert.ok(app.innerHTML.includes('输入尚未形成') === false);
assert.equal(JSON.parse(store.get('do-material-balance-project-v1')).feeds[1].mass, 16000);
edit('feeds.1.mass', data.feeds[1].mass, 'number');
click('tab', 'overview');
click('solve-water', 'F03');
assert.ok(app.innerHTML.includes('建议') && app.innerHTML.includes('采用试算量'));
click('apply-water', '');
const changed = JSON.parse(store.get('do-material-balance-project-v1'));
assert.ok(Math.abs(engine.run(changed).product - 20000) < 1e-6);
click('tab', 'audit');
assert.ok(app.innerHTML.includes('原始材料中的差异提示'));
click('csv', 'mass');
assert.equal(blobs.length, 1);
blobs[0].text().then(content => {
  assert.ok(content.startsWith('"项目"'));
  return blobs[0].arrayBuffer().then(bytes => {
    assert.deepEqual([...new Uint8Array(bytes).slice(0, 3)], [239, 187, 191]);
    return content;
  });
}).then(content => {
  assert.ok(content.includes('F02') === false); // CSV 的可复制结果采用流股名称及组分，不依赖原料编号。
  assert.ok(content.includes('31%盐酸'));
  click('csv', 'reaction');
  return blobs[1].text();
}).then(content => {
  assert.ok(content.includes('氢氧化铝酸溶'));
  assert.ok(content.includes('计量系数'));
  console.log('通过：离线入口、六个页面、编辑与自动保存、补水试算、导出年批次和逐反应 CSV。');
}).catch(e => { console.error(e); process.exitCode = 1; });
