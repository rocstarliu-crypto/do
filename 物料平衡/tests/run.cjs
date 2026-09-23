/* node tests/run.cjs：验证实际计算边界和原附件中已发现的差异。 */
'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const core = require('../core.js');
const sample = JSON.parse(fs.readFileSync(path.join(__dirname, '..', '示例项目_聚合氯化铝.json'), 'utf8'));
const near = (a, b, tolerance = 1e-6) => assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b}`);

let r = core.run(core.clone(sample));
assert.equal(r.ok, true);
assert.equal(r.stages.length, 3);
assert.equal(r.reactions.length, 4);
near(r.mass.input, 20386.588965635532);
near(r.mass.input, r.mass.output);
near(r.product / sample.project.annualBatches * sample.project.annualBatches, r.product);
near(r.water.difference, 0);
for (const s of r.perStage) near(s.difference, 0);
assert.ok(r.warnings.some(x => x.includes('实际转化低于设定值')));
assert.ok(r.warnings.some(x => x.includes('目标相差')));
assert.ok(r.elements.find(x => x.name === 'Al').unknown);
assert.ok(r.outputs.some(x => x.category === '固废/滤渣'));
assert.ok(r.outputs.some(x => x.category === '损失/废气'));
near(sample.legacy.excelOriginalReportOutgoing - sample.legacy.excelOriginalIncoming, 0.00888478968, 1e-8);
assert.ok(sample.legacy.wordDustAl > sample.legacy.wordDustTotal);

// 31% 原液整体损失 0.01%：HCl 与水分别损失，绝不能把 1.67674 吨当成纯 HCl。
const acid = r.outputs.find(x => x.id === 'F02-loss');
near(acid.mass, sample.feeds[1].mass * 0.0001);
near(acid.components.HCl, acid.mass * 0.31);
near(acid.components.H2O, acid.mass * 0.69);

// 改变水组分应改变产品水量；不能改变化学元素来源。
const changed = core.clone(sample);
let low = 0, high = 1000;
for (let j = 0; j < 60; j++) {
  const mid = (low + high) / 2;
  changed.feeds[2].mass = mid;
  if (core.run(changed).product < 20000) low = mid;
  else high = mid;
}
changed.feeds[2].mass = (low + high) / 2;
const r2 = core.run(changed);
assert.ok(r2.ok);
near(r2.product, 20000, 1e-5);
near(r2.mass.difference, 0);
near(r2.elements.find(x => x.name === 'Al').input, r.elements.find(x => x.name === 'Al').input);

// 主、副反应依序竞争同一物质，第二个反应仅消耗第一反应留下的量。
const competing = core.clone(sample);
competing.stages[1].reactions[0].conversion = 0.5;
competing.stages[1].reactions.splice(1, 0, { id: 'R99', name: '竞争反应', role: '副反应', equation: 'Al2O3 + 6 HCl -> 2 AlCl3 + 3 H2O', pivot: 'Al2O3', conversion: 1 });
const rc = core.run(competing);
assert.equal(rc.ok, true);
assert.ok(rc.reactions[2].extentKmol > 0);
near(rc.reactions[2].before.Al2O3 - rc.reactions[2].after.Al2O3, rc.reactions[2].changes.Al2O3 * -1);
near(rc.mass.difference, 0);

// 分流按组分扣库存，不可凭空产生废气；模型需维持多出口闭合。
const routed = core.clone(sample);
routed.stages[2].routes.push({ id: 'G99', name: '显式气相', mode: 'fixed', components: { H2O: 0.003 }, phase: '气相', category: '废气' });
const rr = core.run(routed);
assert.ok(rr.ok);
near(rr.outputs.find(x => x.id === 'G99').mass, 0.003);
near(rr.mass.difference, 0);
const invalidRoute = core.clone(sample);
invalidRoute.stages[2].routes.push({ id: 'G99', name: '超额排放', mode: 'fixed', components: { H2O: 1e8 }, phase: '气相', category: '废气' });
assert.equal(core.run(invalidRoute).ok, false);

// 质量配比、摩尔质量和方程式不合法时停止出正式结果。
const invalidRatio = core.clone(sample);
invalidRatio.feeds[1].composition = { HCl: 0.31, H2O: 0.5 };
assert.equal(core.run(invalidRatio).ok, false);
const invalidMass = core.clone(sample);
invalidMass.species.HCl.molarMass = 37;
assert.equal(core.run(invalidMass).ok, false);
const invalidEq = core.clone(sample);
invalidEq.stages[0].reactions[0].equation = 'AlOH3 + HCl -> AlCl3 + H2O';
assert.equal(core.run(invalidEq).ok, false);
assert.ok(core.parseFormula('Al(OH)3').Al === 1 && core.parseFormula('Al(OH)3').H === 3);
assert.equal(core.parseFormula('UNKNOWN'), null);

// 可单工序无化学反应；未知组成须提示元素不完整。
const simple = { project: { name: '配液', annualBatches: 10, elements: ['Al'] },
  species: { H2O: { name: '水', formula: 'H2O', molarMass: 18 }, INSOL: { name: '未知固体', formula: '', molarMass: 1, elementsKnown: false } },
  feeds: [{ id: 'F1', name: '水', stageId: 'S1', mass: 90, composition: { H2O: 1 } }, { id: 'F2', name: '不明固体', stageId: 'S1', mass: 10, composition: { INSOL: 1 } }],
  stages: [{ id: 'S1', name: '配液', reactions: [], routes: [], productName: '产品', productPhase: '液相' }] };
const rs = core.run(simple);
assert.ok(rs.ok && rs.elements[0].unknown);
near(rs.product, 100);
near(rs.outputs[0].perBatch, 10);

console.log('通过：示例原值、总量/工序/水量闭合、酸液组分、目标试算、主副反应竞争、外排分流、输入错误、未知元素及批次换算。');
