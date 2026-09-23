/* 物料平衡 V1.0：无外部依赖的计算内核。所有物料质量均以 t/a 保存。 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  root.MaterialBalance = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const ATOMS = { H: 1, O: 16, Al: 27, Cl: 35.5, Ca: 40, Mg: 24, Na: 23, S: 32, C: 12, N: 14, Fe: 56, K: 39, Si: 28 };
  const EPS = 1e-9;
  const clone = value => JSON.parse(JSON.stringify(value));
  const total = components => Object.values(components).reduce((a, b) => a + b, 0);
  const add = (target, species, amount) => { target[species] = (target[species] || 0) + amount; };
  const copy = object => Object.assign({}, object);

  function parseFormula(formula) {
    if (!formula || !/^[A-Za-z0-9()]+$/.test(formula)) return null;
    const tokens = formula.match(/[A-Z][a-z]?|\d+|[()]/g);
    if (!tokens || tokens.join('') !== formula) return null;
    const stack = [{}];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (token === '(') { stack.push({}); continue; }
      if (token === ')') {
        if (stack.length === 1) return null;
        const group = stack.pop();
        const factor = /^\d+$/.test(tokens[i + 1] || '') ? Number(tokens[++i]) : 1;
        for (const [element, count] of Object.entries(group)) add(stack[stack.length - 1], element, count * factor);
        continue;
      }
      if (/^\d+$/.test(token) || !Object.hasOwn(ATOMS, token)) return null;
      const factor = /^\d+$/.test(tokens[i + 1] || '') ? Number(tokens[++i]) : 1;
      add(stack[stack.length - 1], token, factor);
    }
    return stack.length === 1 ? stack[0] : null;
  }

  function parseReaction(equation) {
    const halves = String(equation || '').split(/\s*(?:->|→|=>)\s*/);
    if (halves.length !== 2 || !halves[0] || !halves[1]) throw new Error('反应式须写为：AlOH3 + 3 HCl -> AlCl3 + 3 H2O');
    const stoich = {};
    for (let side = 0; side < 2; side++) {
      for (const part of halves[side].split(/\s+\+\s+/)) {
        const m = part.trim().match(/^(?:(\d+(?:\.\d+)?)\s*\*?\s*)?([A-Za-z_][A-Za-z_0-9]*)$/);
        if (!m) throw new Error('反应物请用化学式或物质编号，物质之间用空格＋空格隔开：' + part);
        const number = m[1] ? Number(m[1]) : 1;
        if (!(number > 0)) throw new Error('化学计量系数须大于零');
        add(stoich, m[2], (side ? 1 : -1) * number);
      }
    }
    if (!Object.values(stoich).some(x => x < 0) || !Object.values(stoich).some(x => x > 0)) throw new Error('反应式须包含反应物和产物');
    return stoich;
  }

  function validate(model) {
    const errors = [], warnings = [];
    if (!model || !model.project || !Array.isArray(model.stages) || !model.stages.length || !Array.isArray(model.feeds) || !model.species) return { errors: ['项目、工序、原料或物质字典缺失'], warnings };
    const batches = Number(model.project.annualBatches);
    if (!(batches > 0)) errors.push('年批次必须大于零');
    const ids = new Set();
    for (const [sid, entry] of Object.entries(model.species)) {
      if (!(Number(entry.molarMass) > 0)) errors.push('物质 ' + sid + ' 的摩尔质量必须大于零');
      const atoms = parseFormula(entry.formula || sid);
      if (entry.formula && !atoms && entry.elementsKnown !== false) warnings.push('物质 ' + sid + ' 的化学式未识别，元素平衡不完整');
      if (atoms && Math.abs(Object.entries(atoms).reduce((s, [a, n]) => s + ATOMS[a] * n, 0) - Number(entry.molarMass)) > 0.05) errors.push('物质 ' + sid + ' 的化学式与摩尔质量不符');
    }
    for (const stage of model.stages) {
      if (!stage.id || ids.has(stage.id)) errors.push('工序编号必须填写且不能重复');
      ids.add(stage.id);
      if (!Array.isArray(stage.reactions) || !Array.isArray(stage.routes)) errors.push('工序 ' + stage.id + ' 缺少反应或分流表');
      for (const reaction of stage.reactions || []) {
        try {
          const stoich = parseReaction(reaction.equation);
          for (const sid of Object.keys(stoich)) {
            if (!model.species[sid]) errors.push('反应 ' + reaction.name + ' 使用未知物质 ' + sid);
            else if (!parseFormula(model.species[sid].formula || sid)) errors.push('反应 ' + reaction.name + ' 使用无法识别化学式的物质 ' + sid);
          }
        } catch (e) { errors.push('工序 ' + stage.name + '：' + e.message); }
        if (!(Number(reaction.conversion) >= 0 && Number(reaction.conversion) <= 1)) errors.push('反应 ' + reaction.name + ' 的转化率须为 0～100%');
      }
      if (stage.filter && (!(stage.filter.dryFraction > 0 && stage.filter.dryFraction <= 1) || !(stage.filter.productInsolubleRatio >= 0 && stage.filter.productInsolubleRatio <= 1))) errors.push('过滤固含率或产品不溶物比例超出范围');
      if (stage.filter) for (const sid of stage.filter.solidSpecies || []) if (!model.species[sid]) errors.push('过滤工序 ' + stage.name + ' 使用未知固体组分 ' + sid);
      for (const route of stage.routes || []) {
        if (!['fraction', 'fixed'].includes(route.mode)) errors.push('分流 ' + route.name + ' 须选择按比例或固定年量');
        for (const [sid, setting] of Object.entries(route.components || {})) {
          if (!model.species[sid]) errors.push('分流 ' + route.name + ' 使用未知物质 ' + sid);
          if (!Number.isFinite(Number(setting)) || Number(setting) < 0 || (route.mode === 'fraction' && Number(setting) > 1)) errors.push('分流 ' + route.name + ' 的流量或比例无效');
        }
      }
    }
    const feedIds = new Set();
    for (const f of model.feeds) {
      if (!f.id || feedIds.has(f.id)) errors.push('原料编号不能为空或重复');
      feedIds.add(f.id);
      if (!ids.has(f.stageId)) errors.push('原料 ' + f.name + ' 指向不存在的工序');
      if (!(Number(f.mass) >= 0)) errors.push('原料 ' + f.name + ' 的总量不得为负');
      if (!(Number(f.lossRatio || 0) >= 0 && Number(f.lossRatio || 0) < 1)) errors.push('原料 ' + f.name + ' 的投料损失率须为 0～不足 100%');
      const sum = Object.values(f.composition || {}).reduce((a, b) => a + Number(b), 0);
      if (Math.abs(sum - 1) > 1e-8) errors.push('原料 ' + f.name + ' 组分合计须为 100%，目前为 ' + (sum * 100).toFixed(6) + '%');
      for (const [sid, ratio] of Object.entries(f.composition || {})) {
        if (!model.species[sid]) errors.push('原料 ' + f.name + ' 使用未知组分 ' + sid);
        if (!(Number(ratio) >= 0 && Number(ratio) <= 1)) errors.push('原料 ' + f.name + ' 的组分比例超出范围');
      }
    }
    return { errors, warnings };
  }

  function elementsOf(components, species, element) {
    let amount = 0, unknown = 0;
    for (const [sid, mass] of Object.entries(components)) {
      if (Math.abs(mass) <= EPS) continue;
      const cfg = species[sid];
      const atoms = parseFormula(cfg.formula || sid);
      if (!atoms) { unknown += mass; continue; }
      amount += mass * (atoms[element] || 0) * ATOMS[element] / Number(cfg.molarMass);
    }
    return { amount, unknown };
  }

  function run(model) {
    const audit = validate(model);
    if (audit.errors.length) return { ok: false, ...audit };
    const stages = [], streams = [], reactionLedger = [], inputs = {}, outputTotals = {}, b = Number(model.project.annualBatches);
    const getName = sid => (model.species[sid] && model.species[sid].name) || sid;
    const pushStream = (id, name, from, to, category, phase, components, status = '') => {
      const positive = Object.fromEntries(Object.entries(components).filter(([, m]) => m > EPS));
      const stream = { id, name, from, to, category, phase, components: positive, mass: total(positive), perBatch: total(positive) / b, status };
      if (stream.mass > EPS) streams.push(stream);
      return stream;
    };
    let carried = {};
    for (let i = 0; i < model.stages.length; i++) {
      const stage = model.stages[i], current = copy(carried), inlet = [], exits = [], reactionRows = [], next = model.stages[i + 1];
      if (i) inlet.push(pushStream(stage.id + '-in', model.stages[i - 1].name + '中间料', model.stages[i - 1].id, stage.id, '中间料', '混合', carried));
      for (const feed of model.feeds.filter(f => f.stageId === stage.id)) {
        const full = {};
        for (const [sid, fraction] of Object.entries(feed.composition)) {
          const m = Number(feed.mass) * Number(fraction);
          add(inputs, sid, m);
          add(full, sid, m);
        }
        inlet.push(pushStream(feed.id, feed.name, '项目外', stage.id, '原料', feed.phase || '液/固', full));
        const loss = {}, ratio = Number(feed.lossRatio || 0);
        for (const [sid, m] of Object.entries(full)) { add(loss, sid, m * ratio); add(current, sid, m * (1 - ratio)); }
        if (ratio) exits.push(pushStream(feed.id + '-loss', feed.name + '投料损失', stage.id, '项目外', '损失/废气', feed.lossPhase || '气相/颗粒物', loss, '按原料组分等比例损失'));
      }
      const beforeReaction = copy(current);
      for (const r of stage.reactions) {
        const nu = parseReaction(r.equation), terms = Object.entries(nu), reactants = terms.filter(([, n]) => n < 0);
        const beforeThis = copy(current);
        const pivot = r.pivot || reactants[0][0];
        if (!(nu[pivot] < 0)) { audit.errors.push('反应 ' + r.name + ' 的基准物质不是反应物'); continue; }
        const masses = terms.map(([sid, n]) => n * Number(model.species[sid].molarMass));
        const equationMass = masses.reduce((a, v) => a + v, 0);
        if (Math.abs(equationMass) > 0.05) { audit.errors.push('反应 ' + r.name + ' 的方程式质量不守恒：' + equationMass + ' g/计量份'); continue; }
        for (const element of Object.keys(ATOMS)) {
          const delta = terms.reduce((sum, [sid, n]) => sum + n * (parseFormula(model.species[sid].formula || sid)?.[element] || 0), 0);
          if (Math.abs(delta) > 1e-7) { audit.errors.push('反应 ' + r.name + ' 的 ' + element + ' 元素不守恒'); break; }
        }
        const wanted = Math.max(0, (current[pivot] || 0) * 1000 / (-nu[pivot] * Number(model.species[pivot].molarMass)) * Number(r.conversion));
        const limited = Math.min(...reactants.map(([sid, n]) => Math.max(0, current[sid] || 0) * 1000 / (-n * Number(model.species[sid].molarMass))));
        const extent = Math.min(wanted, limited);
        if (wanted - extent > 1e-6) audit.warnings.push('工序 ' + stage.name + ' 的“' + r.name + '”受其他反应物限制，实际转化低于设定值（缺额 ' + (wanted - extent).toFixed(3) + ' kmol/a）');
        const changes = {};
        for (const [sid, n] of terms) {
          const mass = n * extent * Number(model.species[sid].molarMass) / 1000;
          changes[sid] = mass;
          add(current, sid, mass);
          if (current[sid] < -1e-7) audit.errors.push('工序 ' + stage.name + ' 中 ' + getName(sid) + ' 消耗超过可用量');
          if (Math.abs(current[sid]) < EPS) current[sid] = 0;
        }
        const record = { stage: stage.name, name: r.name, role: r.role || '主反应', equation: r.equation, pivot, extentKmol: extent, theoreticalKmol: wanted, stoich: nu, before: beforeThis, changes, after: copy(current) };
        reactionRows.push(record); reactionLedger.push(record);
      }
      if (stage.filter) {
        const f = stage.filter, dry = Number(f.dryFraction), insol = Number(f.productInsolubleRatio), solids = {};
        for (const sid of f.solidSpecies || []) if (current[sid] > EPS) solids[sid] = current[sid];
        const solidsMass = total(solids), solubleMass = Math.max(0, total(current) - solidsMass);
        const productSolid = Math.min(solidsMass, solubleMass * insol), cakeSolidMass = Math.max(0, solidsMass - productSolid);
        const cake = {};
        for (const [sid, m] of Object.entries(solids)) { cake[sid] = cakeSolidMass * m / solidsMass; current[sid] -= cake[sid]; }
        const targetWater = cakeSolidMass * (1 / dry - 1), actualWater = Math.min(targetWater, current.H2O || 0);
        if (targetWater - actualWater > 1e-7) audit.warnings.push('工序 ' + stage.name + ' 水不足，滤渣含固率目标未达到');
        if (actualWater) { add(cake, 'H2O', actualWater); current.H2O -= actualWater; }
        exits.push(pushStream(stage.id + '-cake', f.cakeName || '滤渣', stage.id, '项目外', '固废/滤渣', '固相夹带水', cake));
      }
      for (const route of stage.routes) {
        const out = {};
        for (const [sid, setting] of Object.entries(route.components || {})) {
          if (!model.species[sid]) { audit.errors.push('分流 ' + route.name + ' 中存在未知物质 ' + sid); continue; }
          const raw = route.mode === 'fixed' ? Number(setting) : (current[sid] || 0) * Number(setting);
          if (!Number.isFinite(raw) || raw < -EPS) { audit.errors.push('分流 ' + route.name + ' 存在无效流量/比例'); continue; }
          if (route.mode !== 'fixed' && setting > 1 + EPS) { audit.errors.push('分流 ' + route.name + ' 的比例超过 100%'); continue; }
          if (raw - (current[sid] || 0) > 1e-7) { audit.errors.push('分流 ' + route.name + ' 超过剩余 ' + getName(sid) + ' 库存'); continue; }
          current[sid] = Math.max(0, (current[sid] || 0) - raw); out[sid] = raw;
        }
        exits.push(pushStream(route.id, route.name, stage.id, '项目外', route.category || '副产物', route.phase || '未指定', out));
      }
      carried = Object.fromEntries(Object.entries(current).filter(([, mass]) => mass > EPS));
      if (!next) exits.push(pushStream(stage.id + '-product', stage.productName || '产品', stage.id, '项目外', '产品', stage.productPhase || '液相', carried));
      for (const stream of exits) if (stream.category !== '中间料') for (const [sid, m] of Object.entries(stream.components)) add(outputTotals, sid, m);
      stages.push({ id: stage.id, name: stage.name, inlet: inlet.filter(x => x.mass > EPS), beforeReaction, reactions: reactionRows, outlets: exits.filter(x => x.mass > EPS), ending: carried, inletMass: inlet.reduce((sum, x) => sum + x.mass, 0), outletMass: exits.reduce((sum, x) => sum + x.mass, 0) + (next ? total(carried) : 0) });
    }
    const inputsMass = total(inputs), outputs = streams.filter(s => s.to === '项目外' && s.category !== '原料'), outputsMass = outputs.reduce((s, x) => s + x.mass, 0);
    const missing = [];
    for (const [sid, m] of Object.entries(inputs)) if (!parseFormula(model.species[sid].formula || sid) && m > EPS) missing.push(sid);
    const elements = (model.project.elements || ['Al', 'Cl', 'Ca', 'Mg']).map(el => {
      if (!ATOMS[el]) return { name: el, input: 0, output: 0, difference: 0, unknown: true };
      const a = elementsOf(inputs, model.species, el), z = elementsOf(outputTotals, model.species, el);
      return { name: el, input: a.amount, output: z.amount, difference: a.amount - z.amount, unknown: !!(a.unknown || z.unknown), unknownMass: Math.max(a.unknown, z.unknown) };
    });
    const perStage = stages.map(s => ({ name: s.name, input: s.inletMass, output: s.outletMass, difference: s.inletMass - s.outletMass }));
    const waterGenerated = reactionLedger.reduce((sum, r) => sum + (r.changes.H2O || 0), 0);
    const water = { input: inputs.H2O || 0, reactionNet: waterGenerated, output: outputTotals.H2O || 0, difference: (inputs.H2O || 0) + waterGenerated - (outputTotals.H2O || 0) };
    const product = outputs.filter(s => s.category === '产品').reduce((sum, s) => sum + s.mass, 0);
    const desired = Number(model.project.productTarget || 0);
    if (desired && Math.abs(product - desired) > 0.01) audit.warnings.push('产品与目标相差 ' + (product - desired).toFixed(4) + ' t/a；请核实投料、组分及分流，系统不会偷偷调整水量');
    if (missing.length) audit.warnings.push('以下物质的元素组成未知，元素平衡只能核对已知部分：' + [...new Set(missing)].join('、'));
    if (Math.abs(inputsMass - outputsMass) > 1e-6) audit.errors.push('项目总质量不守恒，请检查工序、分流与组分');
    if (perStage.some(s => Math.abs(s.difference) > 1e-6)) audit.errors.push('至少一个工序质量不守恒');
    if (elements.some(e => !e.unknown && Math.abs(e.difference) > 1e-6)) audit.errors.push('至少一个已知组分元素不守恒');
    return { ok: !audit.errors.length, errors: [...new Set(audit.errors)], warnings: [...new Set(audit.warnings)], project: model.project, species: model.species, inputs, outputs, streams, stages, reactions: reactionLedger, mass: { input: inputsMass, output: outputsMass, difference: inputsMass - outputsMass }, perStage, water, elements, product, annualBatches: b, legacy: model.legacy || null };
  }

  return { run, validate, parseFormula, parseReaction, ATOMS, clone };
});
