/* 物料平衡独立界面：本地编辑、本地计算、项目文件与 Excel 可读 CSV 导出。 */
(function () {
  'use strict';
  const engine = globalThis.MaterialBalance;
  const sample = JSON.parse(document.getElementById('sample-data').textContent);
  const app = document.getElementById('app');
  const STORE = 'do-material-balance-project-v1';
  let model = engine.clone(sample), tab = 'overview', toastTimer, proposedWater = null;
  try {
    const saved = localStorage.getItem(STORE);
    if (saved) {
      const candidate = JSON.parse(saved);
      if (candidate.project && Array.isArray(candidate.feeds) && Array.isArray(candidate.stages) && candidate.species) model = candidate;
    }
  } catch (_) { /* 无本地存储权限时仍可用项目 JSON 文件。 */ }

  const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const n = x => Number.isFinite(Number(x)) ? Number(x) : 0;
  const f = (x, digits = 4) => Number.isFinite(Number(x)) ? Number(x).toLocaleString('zh-CN', { maximumFractionDigits: digits, minimumFractionDigits: digits }) : '—';
  const mass = (x, basis) => f(x / (basis || 1), 4);
  const compositionText = obj => Object.entries(obj || {}).map(([sid, share]) => sid + ':' + f(share * 100, 4) + '%').join(', ');
  const routeText = route => Object.entries(route.components || {}).map(([sid, amount]) => sid + ':' + f(route.mode === 'fixed' ? amount : amount * 100, 4) + (route.mode === 'fixed' ? '' : '%')).join(', ');
  const selected = (a, b) => a === b ? ' selected' : '';
  const input = (path, value, options = '') => `<input data-edit="${esc(path)}" value="${esc(value)}" ${options}>`;
  const field = (title, path, value, options = '', extra = '') => `<label class="field ${extra}">${esc(title)}${input(path, value, options)}</label>`;
  const head = (title, description, controls = '') => `<div class="page-head"><div><h1>${esc(title)}</h1><p>${esc(description)}</p></div><div class="page-tools">${controls}</div></div>`;
  const button = (label, action, arg = '', cls = 'ghost') => `<button type="button" class="button ${cls}" data-action="${esc(action)}" data-arg="${esc(arg)}">${esc(label)}</button>`;
  const table = (titles, rows) => `<div class="scroll-table"><table class="data-table"><thead><tr>${titles.map(t => `<th>${esc(t)}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div>`;
  const msg = (s, kind = '') => `<div class="info ${kind}">${esc(s)}</div>`;
  const percent = v => f(n(v) * 100, 3);
  const batch = () => Math.max(1, n(model.project.annualBatches));
  const stageName = id => (model.stages.find(s => s.id === id) || {}).name || id;
  const options = (values, value) => values.map(([id, name]) => `<option value="${esc(id)}"${selected(id, value)}>${esc(name)}</option>`).join('');
  const speciesName = sid => ((model.species[sid] || {}).name || sid);
  const sheetButton = (type, label) => button(label, 'csv', type, 'light');

  function showToast(s) {
    const node = document.getElementById('toast'); node.textContent = s; node.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => node.classList.remove('show'), 4200);
  }
  function status(r) {
    if (!r.ok) return ['不能计算', 'bad'];
    if (r.warnings.length || r.elements.some(e => e.unknown)) return ['计算完成 · 待核实', 'warn'];
    return ['计算完成 · 可复核', 'ok'];
  }
  function statusBox(r) {
    const [title, cls] = status(r);
    return `<span class="status-pill ${cls}">${esc(title)}</span>`;
  }
  function summary(r) {
    if (!r.ok) return msg('输入尚未形成可计算模型：' + r.errors.slice(0, 4).join('；'), 'error-box');
    return `<div class="grid">${[
      ['年投料', f(r.mass.input, 3) + ' t/a', '全部输入流股的湿重'],
      ['年产出', f(r.mass.output, 3) + ' t/a', '产品、固废、气相及其他输出'],
      ['批次产品', f(r.product / batch(), 4) + ' t/批', `${batch()} 批/年`],
      ['闭合差额', f(r.mass.difference, 7) + ' t/a', '输入 − 输出，目标为零']
    ].map(([title, value, sub]) => `<section class="card stat"><span class="label">${esc(title)}</span><div class="value">${esc(value)}</div><div class="sub">${esc(sub)}</div></section>`).join('')}</div>`;
  }
  function renderOverview(r) {
    let html = head('项目总览', '一个项目一份数据：按原料组分投料，逐工序反应及分流，自动形成年度、批次和元素账。', button('查看校核问题', 'tab', 'audit', 'light')) + summary(r);
    html += `<section class="card form-card"><h2>项目基准</h2><div class="fields">
      ${field('项目名称', 'project.name', model.project.name)}
      ${field('年批次数（批/年）', 'project.annualBatches', model.project.annualBatches, 'type="number" step="1" min="1"')}
      ${field('年运行小时（h/a）', 'project.annualHours', model.project.annualHours || 0, 'type="number" step="any" min="0"')}
      ${field('目标产品（t/a，可留 0）', 'project.productTarget', model.project.productTarget || 0, 'type="number" step="any" min="0"')}
      ${field('关注元素（英文符号，逗号分隔）', 'project.elements', (model.project.elements || []).join(', '), '', 'wide')}
      <label class="field full">建模依据及待确认事项<textarea data-edit="project.note">${esc(model.project.note || '')}</textarea></label>
    </div></section>`;
    const waterFeed = model.feeds.find(x => Object.keys(x.composition || {}).length === 1 && x.composition.H2O === 1);
    html += `<section class="card"><h2>目标产品与补水试算</h2><p class="note">只调整一股纯水投料，并显示预计产品量；原料纯度、化学计量和其他出口不变。目标本身不用于自动补平质量账。</p>
      <div class="toolbar">${waterFeed ? button('试算纯水投料', 'solve-water', waterFeed.id, 'light') : '<span class="status-warn">请先在原料中建立纯水流股。</span>'}
      ${proposedWater && proposedWater.feedId === waterFeed?.id ? `<span class="pill">建议 ${f(proposedWater.amount, 5)} t/a；预计产品 ${f(proposedWater.product, 5)} t/a</span>${button('采用试算量', 'apply-water', '', 'light')}` : ''}</div></section>`;
    html += `<section class="card"><h2>工艺脉络</h2>${model.stages.map((stage, index) => {
      const out = r.ok ? (r.stages[index]?.outlets || []).map(x => `${x.name} ${f(x.mass, 3)} t/a`).join('；') : (stage.filter ? '滤渣、产品' : '中间料');
      const inlet = model.feeds.filter(x => x.stageId === stage.id).map(x => x.name).join('、') || '上步中间料';
      return `<div class="flow-row"><div class="flow-node"><strong>输入</strong><small>${esc(inlet)}</small></div><div class="flow-arrow">→</div><div class="flow-node current-stage"><strong>${esc(stage.id + ' · ' + stage.name)}</strong><small>${esc(stage.description || '')}</small></div><div class="flow-arrow">→</div><div class="flow-node"><strong>${index + 1 === model.stages.length ? '最终流股' : '下一工序及分流'}</strong><small>${esc(out || '中间料')}</small></div></div>`;
    }).join('')}</section>`;
    html += `<section class="card"><h2>如何开始</h2><div class="note">① 在“原料与纯度”输入毛投料、组分及损失率；② 在“工序与反应”设置反应、转化率、气液固分流与过滤；③ 检查“年/批次物料表”“元素及水量”“校核与追溯”；④ 保存项目 JSON，按需导出 Excel 可打开的 CSV。输入及结果都在本机处理。</div></section>`;
    return html;
  }
  function renderFeeds(r) {
    let rows = model.feeds.map((feed, i) => `<tr>
      <td><strong>${esc(feed.id)}</strong></td><td>${input(`feeds.${i}.name`, feed.name, 'class="name-input"')}</td>
      <td><select data-edit="feeds.${i}.stageId">${options(model.stages.map(s => [s.id, s.name]), feed.stageId)}</select></td>
      <td>${input(`feeds.${i}.mass`, feed.mass, 'class="numinput" type="number" step="any" min="0"')}</td>
      <td>${input(`feeds.${i}.composition`, compositionText(feed.composition), 'class="composition-input" data-composition="1"')}${button('余量补水', 'fill-water', i, 'light small')}</td>
      <td>${input(`feeds.${i}.lossRatio`, percent(feed.lossRatio || 0), 'class="numinput" type="number" step="any" min="0" max="99.999" data-percent="1"')}</td>
      <td>${input(`feeds.${i}.phase`, feed.phase || '')}<span class="note">损失相态</span>${input(`feeds.${i}.lossPhase`, feed.lossPhase || '')}</td>
      <td>${button('删', 'delete-feed', i, 'danger small')}</td></tr>`).join('');
    let h = head('原料与纯度', '年毛投料以 t/a 输入。组分按湿基质量百分数填写，例如 HCl:31%, H2O:69%；固体杂质须单列。', button('添加原料', 'add-feed', '', 'light')) + summary(r);
    h += `<section class="card form-card"><h2>投料与组分</h2>${table(['编号', '原料', '加入工序', '毛投料 t/a', '组分：物质编号:百分数', '总损失 %', '相态', '操作'], rows)}
      <div class="toolbar"><span class="note">仅在点击对应原料的“余量补水”时填充余量；固体杂质不会默认视为水。</span></div>
      <p class="note">原料损失按整股原料的组分比例计入外排；若挥发/逸散只有某种组分，请在工序分流另行设置，原料损失率填 0。</p></section>`;
    const speciesRows = Object.entries(model.species).map(([id, sp]) => `<tr><td><strong>${esc(id)}</strong></td><td>${input(`species.${id}.name`, sp.name)}</td><td>${input(`species.${id}.formula`, sp.formula || '', 'placeholder="如 Al(OH)3"')}</td><td>${input(`species.${id}.molarMass`, sp.molarMass, 'type="number" step="any" min="0"')}</td><td>${sp.elementsKnown === false ? '组成未知，元素账有缺口' : '按化学式计算'}</td></tr>`).join('');
    h += `<section class="card form-card"><h2>物质字典与摩尔质量</h2>${table(['物质编号', '名称', '化学式', '摩尔质量 g/mol', '元素核算'], speciesRows)}<div class="toolbar">${button('新增物质', 'add-species', '', 'light')}</div><p class="note">物质编号在反应式与组分中通用；请输入真实化学式与对应摩尔质量。未确定成分可留空化学式并标记未知，元素账将提示不完整。</p></section>`;
    h += `<section class="card"><h2>输入来源</h2>${table(['原料', '当前工序', '录入依据'], model.feeds.map(x => `<tr><td>${esc(x.name)}</td><td>${esc(stageName(x.stageId))}</td><td>${esc(x.source || '手工输入')}</td></tr>`).join(''))}</section>`;
    return h;
  }
  function reactionRows(stage, si) {
    return (stage.reactions || []).map((rx, ri) => `<tr><td>${esc(rx.id || 'R')}</td>
      <td>${input(`stages.${si}.reactions.${ri}.name`, rx.name)}</td>
      <td><select data-edit="stages.${si}.reactions.${ri}.role">${options([['主反应', '主反应'], ['辅反应', '辅反应'], ['副反应', '副反应']], rx.role)}</select></td>
      <td>${input(`stages.${si}.reactions.${ri}.equation`, rx.equation, 'style="min-width:330px" placeholder="AlOH3 + 3 HCl -> AlCl3 + 3 H2O"')}</td>
      <td>${input(`stages.${si}.reactions.${ri}.pivot`, rx.pivot || '', 'style="min-width:86px"')}</td>
      <td>${input(`stages.${si}.reactions.${ri}.conversion`, percent(rx.conversion), 'type="number" step="any" data-percent="1" min="0" max="100" style="min-width:82px"')}</td>
      <td>${button('删', 'delete-reaction', `${si}:${ri}`, 'danger small')}</td></tr>`).join('');
  }
  function routeRows(stage, si) {
    return (stage.routes || []).map((route, ri) => `<tr><td>${input(`stages.${si}.routes.${ri}.name`, route.name)}</td>
      <td><select data-edit="stages.${si}.routes.${ri}.mode">${options([['fraction', '当前库存比例 %'], ['fixed', '年固定量 t/a']], route.mode)}</select></td>
      <td>${input(`stages.${si}.routes.${ri}.components`, routeText(route), `class="composition-input" data-route="${route.mode}" placeholder="H2O:5%"`)}</td>
      <td>${input(`stages.${si}.routes.${ri}.phase`, route.phase || '')}</td>
      <td><select data-edit="stages.${si}.routes.${ri}.category">${options([['废气', '废气'], ['废水', '废水'], ['固废', '固废'], ['副产物', '副产物'], ['外排', '外排'], ['产品', '产品']], route.category)}</select></td>
      <td>${button('删', 'delete-route', `${si}:${ri}`, 'danger small')}</td></tr>`).join('');
  }
  function renderStages(r) {
    let h = head('工序与反应', '按顺序计算：上一工序的剩余物料进入下一工序；各反应顺序执行，同一反应物由主反应和副反应竞争消耗。', button('添加工序', 'add-stage', '', 'light'));
    if (!r.ok) h += msg(r.errors.slice(0, 5).join('；'), 'error-box');
    for (const [i, stage] of model.stages.entries()) {
      const calc = r.ok ? r.stages[i] : null;
      h += `<section class="card stage-card form-card"><div class="stage-head"><div><h2>${esc(stage.id)} · ${esc(stage.name)}</h2><div class="stage-meta">${esc(stage.type || '工序')} · ${esc(stage.description || '暂无说明')}</div></div><div class="toolbar">
        ${button('上移', 'move-stage', `${i}:-1`, 'light small')}${button('下移', 'move-stage', `${i}:1`, 'light small')}${button('删除工序', 'delete-stage', i, 'danger small')}</div></div>
        ${calc ? `<div class="mini-kpi"><span>进入：${f(calc.inletMass)} t/a</span><span>离开：${f(calc.outletMass)} t/a</span><span>本工序差额：${f(calc.inletMass - calc.outletMass, 7)} t/a</span></div>` : ''}
        <div class="line"></div><div class="fields">${field('工序名称', `stages.${i}.name`, stage.name)}
          ${field('工序类型', `stages.${i}.type`, stage.type || '反应')}
          ${field('末端产品名', `stages.${i}.productName`, stage.productName || '', 'placeholder="仅最后工序使用"')}
          ${field('末端产品相态', `stages.${i}.productPhase`, stage.productPhase || '液相')}
          <label class="field full">工艺说明<textarea data-edit="stages.${i}.description">${esc(stage.description || '')}</textarea></label></div>
        <h3>反应式及基准（逐条依次消耗物料）</h3>${table(['编号', '名称', '类别', '计量反应式', '基准物质编号', '目标转化 %', '操作'], reactionRows(stage, i) || `<tr><td colspan="7" class="note">无反应；该工序可用于混合、分离或配液。</td></tr>`)}
        <div class="toolbar">${button('添加反应', 'add-reaction', i, 'light small')}</div>
        ${calc?.reactions?.length ? `<h3>本工序反应计算明细 <small class="collapse-note">进釜、反应量、结余；正数生成，负数消耗</small></h3>${table(['反应 / 基准', '物质', 'M g/mol', '计量系数', '反应前 t/a', '生成/消耗 t/a', '反应后 t/a'], calc.reactions.map(rx => Object.entries(rx.stoich).map(([sid, coeff]) => `<tr><td>${esc(rx.name + ' · ' + rx.pivot)}</td><td>${esc(speciesName(sid))}</td><td class="num">${f(model.species[sid].molarMass, 3)}</td><td class="num">${f(coeff, 2)}</td><td class="num">${f(rx.before[sid] || 0)}</td><td class="num">${f(rx.changes[sid] || 0)}</td><td class="num">${f(rx.after[sid] || 0)}</td></tr>`).join('')).join(''))}` : ''}
        <h3>外排或副产品分流（从本步反应后的库存取出）</h3>${table(['流股名', '设定方式', '组分:比例%或年量', '相态', '类别', '操作'], routeRows(stage, i) || `<tr><td colspan="6" class="note">无额外分流；剩余量进入下一工序或成为末端产品。</td></tr>`)}
        <div class="toolbar">${button('添加分流', 'add-route', i, 'light small')}</div>
        <h3>过滤（可选）</h3>${stage.filter ? `<div class="fields">
          ${field('滤饼干固含率 %', `stages.${i}.filter.dryFraction`, percent(stage.filter.dryFraction), 'type="number" min="0.0001" max="100" step="any" data-percent="1"')}
          ${field('产品夹带固相 / 可溶物 %', `stages.${i}.filter.productInsolubleRatio`, percent(stage.filter.productInsolubleRatio), 'type="number" min="0" max="100" step="any" data-percent="1"')}
          ${field('固相物质编号（逗号分隔）', `stages.${i}.filter.solidSpecies`, (stage.filter.solidSpecies || []).join(', '), 'data-list="1"')}
          ${field('滤渣流股名', `stages.${i}.filter.cakeName`, stage.filter.cakeName || '滤渣')}
          </div><div class="toolbar">${button('取消过滤设置', 'toggle-filter', i, 'danger small')}</div>` : `<div class="toolbar">${button('在本工序启用过滤', 'toggle-filter', i, 'light small')}</div>`}
        <p class="note">过滤按指定固体总量留一部分在产品，其余入滤饼，并从现有水中夹带；实际水不足会提示。分流以原物质为单位计入废气、废水、固废或副产物。</p>
      </section>`;
    }
    return h;
  }
  function streamRows(r, per) {
    const b = per ? batch() : 1;
    return r.stages.map(stage => {
      let rows = `<tr class="group"><td colspan="5">${esc(stage.id + ' · ' + stage.name)}　进入 ${mass(stage.inletMass, b)}　离开 ${mass(stage.outletMass, b)}　差额 ${mass(stage.inletMass - stage.outletMass, b)}</td></tr>`;
      for (const s of [...stage.inlet.map(x => [x, '投入/承接']), ...stage.outlets.map(x => [x, '产出/外排'])]) {
        const [stream, direction] = s;
        rows += `<tr><td>${esc(direction)}</td><td><strong>${esc(stream.name)}</strong><br><span class="component">${esc(stream.category + ' · ' + stream.phase)}</span></td><td>${esc(stream.from + ' → ' + stream.to)}</td><td class="num"><strong>${mass(stream.mass, b)}</strong></td><td class="component">${esc(stream.status)}</td></tr>`;
        for (const [sid, amount] of Object.entries(stream.components)) rows += `<tr><td></td><td class="component">　└ ${esc(speciesName(sid) + ' [' + sid + ']')}</td><td class="component">${f(amount / stream.mass * 100, 3)}%</td><td class="num component">${mass(amount, b)}</td><td></td></tr>`;
      }
      if (stage.ending && model.stages.at(-1).id !== stage.id) rows += `<tr><td>下步承接</td><td>${esc(stage.name)}中间料</td><td>${esc(stage.id + ' → 下一工序')}</td><td class="num">${mass(Object.values(stage.ending).reduce((a, x) => a + x, 0), b)}</td><td></td></tr>`;
      return rows;
    }).join('');
  }
  function renderResults(r) {
    let h = head('年/批次物料表', '年量与批量共用同一套流股和组分；批量 = 年量 ÷ 年批次数。可按表格复制或下载 Excel 可打开的 CSV。', `${sheetButton('mass', '导出年/批次表 CSV')}${sheetButton('reaction', '导出反应过程 CSV')}${button('打印当前表', 'print', '', 'light')}`) + summary(r);
    if (!r.ok) return h + msg(r.errors.join('；'), 'error-box');
    h += `<section class="card"><h2>年度工序物料账 <small class="collapse-note">t/a，包含每股主组分、副组分、水和其他物质</small></h2>${table(['方向', '流股/组成', '流向或含量', '数量 t/a', '备注'], streamRows(r, false))}</section>`;
    h += `<section class="card"><h2>单批次工序物料账 <small class="collapse-note">t/批，${batch()} 批/年</small></h2>${table(['方向', '流股/组成', '流向或含量', '数量 t/批', '备注'], streamRows(r, true))}</section>`;
    h += `<section class="card"><h2>反应量明细</h2>${table(['工序', '类型', '名称', '反应式', '实际进度 kmol/a', '目标进度 kmol/a'], r.reactions.map(x => `<tr><td>${esc(x.stage)}</td><td>${esc(x.role)}</td><td>${esc(x.name)}</td><td>${esc(x.equation)}</td><td class="num">${f(x.extentKmol, 5)}</td><td class="num">${f(x.theoreticalKmol, 5)}</td></tr>`).join('') || '<tr><td colspan="6">暂无反应</td></tr>')}</section>`;
    return h;
  }
  function renderElements(r) {
    let h = head('元素及水量', '元素按各物质化学式折算；未知化学组成保留未知标记，已知部分相等也不宣称全部元素闭合。', sheetButton('elements', '导出元素表 CSV'));
    if (!r.ok) return h + msg(r.errors.join('；'), 'error-box');
    h += `<section class="card"><h2>关注元素年平衡</h2>${table(['元素', '输入 t/a', '输出已知部分 t/a', '差额 t/a', '结论'], r.elements.map(el => `<tr><td><strong>${esc(el.name)}</strong></td><td class="num">${f(el.input, 6)}</td><td class="num">${f(el.output, 6)}</td><td class="num">${f(el.difference, 7)}</td><td>${el.unknown ? '<span class="status-warn">组成未知，不具备完整闭合条件</span>' : '<span class="status-ok">已知组分闭合</span>'}</td></tr>`).join(''))}<p class="note">结果来自原料、气相、滤渣、产品等全部外边界流股。未知物质可含关注元素，不能将它们的元素量当作 0。</p></section>`;
    h += `<section class="card"><h2>水量去向</h2>${table(['项目', 't/a', 't/批', '核算方法'], [
      ['投料组分带入水', r.water.input, '湿基原料中的 H2O'],
      ['反应净生水', r.water.reactionNet, '反应方程的水质量，负值表示耗水'],
      ['产品/滤渣/外排带走水', r.water.output, '全部外边界水'],
      ['闭合差额', r.water.difference, '输入 + 反应生水 − 输出']
    ].map(([name, val, method]) => `<tr><td>${esc(name)}</td><td class="num">${f(val, 6)}</td><td class="num">${f(val / batch(), 6)}</td><td>${esc(method)}</td></tr>`).join(''))}</section>`;
    h += `<section class="card"><h2>元素在各出口的分布</h2>${table(['出口/相态', ...r.elements.map(x => x.name), '总量 t/a'], r.outputs.map(x => `<tr><td>${esc(x.name + ' · ' + x.phase)}</td>${r.elements.map(el => {
      const xKnown = Object.entries(x.components).reduce((sum, [sid, amount]) => {
        const sp = model.species[sid], atoms = engine.parseFormula(sp.formula || sid);
        return sum + (atoms ? amount * (atoms[el.name] || 0) * (engine.ATOMS[el.name] || 0) / sp.molarMass : 0);
      }, 0);
      return `<td class="num">${f(xKnown, 6)}</td>`;
    }).join('')}<td class="num">${f(x.mass, 4)}</td></tr>`).join(''))}</section>`;
    return h;
  }
  function renderAudit(r) {
    const [title, cls] = status(r);
    let h = head('校核与追溯', '逐项检查输入组分、反应计量、工序质量、元素去向和源表差异；警告需要专业复核。', sheetButton('audit', '导出校核 CSV'));
    h += `<section class="card"><h2>当前状态 ${statusBox(r)}</h2>${r.errors.length ? msg('错误：' + r.errors.join('；'), 'error-box') : msg('模型可计算；各工序和项目总质量已按同一套组分流量核对。')}
      ${r.warnings.length ? `<div class="info warn-box"><strong>待处理 ${r.warnings.length} 项：</strong><ol class="audit-list">${r.warnings.map(w => `<li>${esc(w)}</li>`).join('')}</ol></div>` : '<p class="status-ok">当前无计算警告。</p>'}
      <p class="note">${esc(title)}：仅说明计算检查情况。物料真实性、反应路径、未检出成分、产品质量与 EIA 合规性需要工艺资料确认。未知组成存在时元素账不得标记全面闭合。</p></section>`;
    if (r.ok) h += `<section class="card"><h2>各工序及总质量核对</h2>${table(['边界', '输入 t/a', '输出 t/a', '差额 t/a', '检查'], [...r.perStage.map(x => [x.name, x.input, x.output, x.difference]), ['项目总量', r.mass.input, r.mass.output, r.mass.difference]].map(([name, a, z, d]) => `<tr><td>${esc(name)}</td><td class="num">${f(a, 6)}</td><td class="num">${f(z, 6)}</td><td class="num">${f(d, 8)}</td><td>${Math.abs(d) < 1e-6 ? '数值闭合' : '不闭合'}</td></tr>`).join(''))}</section>`;
    if (model.legacy) {
      const v = model.legacy;
      h += `<section class="card"><h2>原始材料中的差异提示</h2><p class="note">${esc((v.sourceFiles || []).join('、'))} 为录入依据；下表是原资料本身的待核问题，不会自动替用户改动原资料。</p>
      ${table(['检查事项', '原记录', '待核问题'], [
        ['Excel 年表总量', `${f(v.excelOriginalIncoming, 6)} / ${f(v.excelOriginalReportOutgoing, 6)} t/a`, `原结果多出 ${f(v.excelOriginalReportOutgoing - v.excelOriginalIncoming, 6)} t/a`],
        ['Word 铝元素输入/输出', `${f(v.wordAlInput, 2)} / ${f(v.wordAlShownOutgoing, 2)} t/a`, '原表铝元素未闭合；可能存在计量基准或抄录问题'],
        ['Word 颗粒物/颗粒物中的铝', `${f(v.wordDustTotal, 2)} / ${f(v.wordDustAl, 2)} t/a`, '铝质量超过颗粒物质量，原表内部矛盾'],
        ['气相图/表', `${f(v.wordGasDiagram, 2)} / ${f(v.wordGasTable, 2)} t/a`, '图与表不一致'],
        ['原附表 HCl 0.007 t/a', `${f(v.unallocatedFilterHCl, 3)} t/a`, '暂无法对应上游流股，未作为独立出口扣减']
      ].map(([a, z, q]) => `<tr><td>${esc(a)}</td><td>${esc(z)}</td><td>${esc(q)}</td></tr>`).join(''))}</section>`;
    }
    h += `<section class="card"><h2>模型说明与适用边界</h2><p class="note">${esc(model.project.note || '项目说明尚未录入')}</p>
      <p class="note">“物理输入 = 物理输出”由显式反应式和流股计算得到；目标产量只用于比较，不参与调平。数值闭合不证明化学机理或工艺参数正确。含未知物质或化学式未确认时，元素核对仅为部分核对。</p></section>`;
    return h;
  }

  function render() {
    const r = engine.run(model);
    const views = { overview: renderOverview, feeds: renderFeeds, stages: renderStages, results: renderResults, elements: renderElements, audit: renderAudit };
    app.innerHTML = (views[tab] || views.overview)(r) + '<div class="footer-note">计算和导出均在浏览器本机完成。保存项目 JSON 可迁移或备份；CSV 是结果快照，修改数据请返回本页后重新导出。</div>';
    for (const b of document.querySelectorAll('.nav-item')) b.classList.toggle('active', b.dataset.tab === tab);
  }
  function persist() {
    proposedWater = null;
    try { localStorage.setItem(STORE, JSON.stringify(model)); } catch (_) { showToast('自动存储失败，请点击“保存项目 JSON”备份。'); }
    render();
  }
  function parsePairs(text, mode) {
    const value = {};
    for (const fragment of String(text).split(/[,，;；\n]+/)) {
      if (!fragment.trim()) continue;
      const m = fragment.trim().match(/^([A-Za-z_][A-Za-z_0-9]*)\s*[:：]\s*(\d+(?:\.\d+)?)\s*%?$/);
      if (!m) throw Error('请用“物质编号:百分数”填写，用逗号分隔，例如 HCl:31%, H2O:69%');
      if (!model.species[m[1]]) throw Error('物质字典中未找到：' + m[1]);
      if (Object.hasOwn(value, m[1])) throw Error('组分重复：' + m[1]);
      value[m[1]] = mode === 'fixed' ? Number(m[2]) : Number(m[2]) / 100;
    }
    return value;
  }
  function edit(target) {
    const path = target.dataset.edit;
    if (!path || path.split('.').some(x => ['__proto__', 'prototype', 'constructor'].includes(x))) return;
    const parts = path.split('.'); let node = model;
    for (const key of parts.slice(0, -1)) { node = node[key]; if (!node) return; }
    const key = parts.at(-1), before = node[key];
    try {
      let value = target.value;
      if (target.dataset.composition) value = parsePairs(value);
      else if (target.dataset.route) value = parsePairs(value, target.dataset.route);
      else if (target.dataset.list || path === 'project.elements') value = value.split(/[,，;；]+/).map(x => x.trim()).filter(Boolean);
      else if (target.dataset.percent) value = Number(value) / 100;
      else if (target.type === 'number') value = Number(value);
      if (typeof value === 'number' && !Number.isFinite(value)) throw Error('请输入有效数值');
      node[key] = value;
      if (parts[0] === 'species' && key === 'formula') node.elementsKnown = !!engine.parseFormula(value);
      persist();
    } catch (e) { node[key] = before; showToast(e.message + '；本次修改未保存'); target.focus(); }
  }
  function download(filename, content, type = 'text/plain;charset=utf-8') {
    const url = URL.createObjectURL(new Blob([content], { type }));
    const a = document.createElement('a'); a.href = url; a.download = filename;
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 10000);
    showToast('已生成：' + filename);
  }
  function csvCell(value) {
    let s = String(value ?? '');
    // Excel 打开 CSV 时会执行 =、+、-、@ 开头的文本表达式；只给非数值文本加单引号。
    if (/^[\s]*[=+@-]/.test(s) && !/^[-+]?\d+(?:\.\d+)?$/.test(s.trim())) s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  }
  function asCsv(rows) { return '\ufeff' + rows.map(row => row.map(csvCell).join(',')).join('\r\n') + '\r\n'; }
  function csv(type) {
    const r = engine.run(model);
    if (!r.ok) { showToast('先修复校核页中的输入错误，再导出结果。'); return; }
    const rows = [];
    let filename;
    if (type === 'mass') {
      filename = '年批次物料表.csv'; rows.push(['项目', model.project.name], ['年批次', batch()], [], ['工序', '方向', '流股', '相态', '物质编号', '物质名称', '该物质年量 t/a', '该物质批量 t/批', '流股年量 t/a', '流股批量 t/批', '类别']);
      for (const stage of r.stages) for (const [s, direction] of [...stage.inlet.map(x => [x, '投入/承接']), ...stage.outlets.map(x => [x, '产出/外排'])]) {
        for (const [sid, amount] of Object.entries(s.components)) rows.push([stage.name, direction, s.name, s.phase, sid, speciesName(sid), amount, amount / batch(), s.mass, s.mass / batch(), s.category]);
      }
      rows.push([], ['总投入 t/a', r.mass.input], ['总产出 t/a', r.mass.output], ['闭合差额 t/a', r.mass.difference]);
    } else if (type === 'reaction') {
      filename = '各工序反应过程表.csv';
      rows.push(['项目', model.project.name], ['工序', '反应名称', '反应类别', '反应式', '基准物质', '目标进度 kmol/a', '实际进度 kmol/a', '物质编号', '名称', 'M g/mol', '计量系数', '反应前 t/a', '本反应生成/消耗 t/a', '反应后 t/a']);
      for (const rx of r.reactions) for (const [sid, coeff] of Object.entries(rx.stoich)) rows.push([rx.stage, rx.name, rx.role, rx.equation, rx.pivot, rx.theoreticalKmol, rx.extentKmol, sid, speciesName(sid), model.species[sid].molarMass, coeff, rx.before[sid] || 0, rx.changes[sid] || 0, rx.after[sid] || 0]);
    } else if (type === 'elements') {
      filename = '元素及水量平衡表.csv'; rows.push(['项目', model.project.name], ['元素', '输入 t/a', '输出已知 t/a', '差额 t/a', '组成是否未知']);
      for (const x of r.elements) rows.push([x.name, x.input, x.output, x.difference, x.unknown ? '是；不能宣称闭合' : '否']);
      rows.push([], ['水量', '输入 t/a', '反应净生水 t/a', '输出 t/a', '差额 t/a'], ['H2O', r.water.input, r.water.reactionNet, r.water.output, r.water.difference]);
    } else {
      filename = '计算校核清单.csv'; rows.push(['项目', model.project.name], ['状态', status(r)[0]], ['类别', '事项']);
      for (const e of r.errors) rows.push(['错误', e]);
      for (const w of r.warnings) rows.push(['待核实', w]);
      for (const x of r.perStage) rows.push(['工序质量差额 t/a', x.name + ': ' + x.difference]);
      rows.push(['项目质量差额 t/a', r.mass.difference]);
    }
    download(filename, asCsv(rows), 'text/csv;charset=utf-8');
  }
  function act(action, arg) {
    if (action === 'tab') { tab = arg; render(); app.focus(); return; }
    if (action === 'print') { window.print(); return; }
    if (action === 'csv') { csv(arg); return; }
    if (action === 'solve-water') {
      const feed = model.feeds.find(x => x.id === arg);
      const target = Number(model.project.productTarget);
      if (!(target > 0)) { showToast('请先填写大于零的目标产品量。'); return; }
      if (!feed || Object.keys(feed.composition).length !== 1 || feed.composition.H2O !== 1) { showToast('未找到纯水投料。'); return; }
      const work = engine.clone(model);
      const item = work.feeds.find(x => x.id === arg);
      function evaluate(amount) { item.mass = amount; return engine.run(work); }
      let lo = 0, hi = Math.max(1, target, feed.mass), low = evaluate(lo), high = evaluate(hi);
      if (!low.ok || !high.ok) { showToast('当前模型有输入错误，无法试算。'); return; }
      if (low.product > target + 1e-6) { showToast('即使纯水设为 0，产品仍超过目标；须复核其他投料或出口。'); return; }
      while (high.product < target && hi < 1e9) { hi *= 2; high = evaluate(hi); if (!high.ok) break; }
      if (!high.ok || high.product < target) { showToast('无法用当前纯水流股达到目标。'); return; }
      for (let i = 0; i < 60; i++) { const mid = (lo + hi) / 2; const trial = evaluate(mid); if (trial.product < target) lo = mid; else hi = mid; }
      const amount = (lo + hi) / 2;
      proposedWater = { feedId: arg, amount, product: evaluate(amount).product };
      render(); showToast('已试算，请核对建议量后点击“采用试算量”。'); return;
    }
    if (action === 'apply-water') {
      const feed = model.feeds.find(x => x.id === proposedWater?.feedId);
      if (!feed) { showToast('试算结果已过期，请重新试算。'); return; }
      feed.mass = proposedWater.amount; persist(); showToast('已将纯水投料填写为试算值。'); return;
    }
    if (action === 'add-feed') {
      const id = 'F' + String(Date.now()).slice(-7);
      model.feeds.push({ id, name: '新原料', stageId: model.stages[0].id, mass: 0, composition: { H2O: 1 }, phase: '液相', lossRatio: 0, source: '手工新增' });
    } else if (action === 'delete-feed') {
      if (!confirm('确认删除该原料？删除后该项目的计算输入会变化。')) return;
      model.feeds.splice(Number(arg), 1);
    } else if (action === 'add-species') {
      const id = prompt('请输入新的物质编号（大写英文或数字，例如 NaCl、M01）。在反应式和原料组分中使用相同编号。');
      if (id === null) return;
      if (!/^[A-Za-z_][A-Za-z_0-9]*$/.test(id) || Object.hasOwn(model.species, id)) { showToast('物质编号不合法或已经存在。'); return; }
      model.species[id] = { name: id, formula: '', molarMass: 1, elementsKnown: false };
    } else if (action === 'add-stage') {
      const id = 'S' + String(Date.now()).slice(-7);
      model.stages.push({ id, name: '新工序', type: '反应/配液', description: '', reactions: [], routes: [], productName: '末端产品', productPhase: '液相' });
    } else if (action === 'delete-stage') {
      const index = Number(arg), id = model.stages[index]?.id;
      if (model.stages.length <= 1) { showToast('至少保留一个工序。'); return; }
      if (model.feeds.some(f => f.stageId === id)) { showToast('先把该工序的原料改派到其他工序，再删除。'); return; }
      if (!confirm('确认删除工序及其反应、分流设置？')) return;
      model.stages.splice(index, 1);
    } else if (action === 'move-stage') {
      const [i, step] = arg.split(':').map(Number), target = i + step;
      if (target < 0 || target >= model.stages.length) return;
      const [item] = model.stages.splice(i, 1); model.stages.splice(target, 0, item);
    } else if (action === 'add-reaction') {
      model.stages[Number(arg)].reactions.push({ id: 'R' + String(Date.now()).slice(-7), name: '新反应', role: '主反应', equation: '', pivot: '', conversion: 1 });
    } else if (action === 'delete-reaction') {
      const [i, ri] = arg.split(':').map(Number);
      if (!confirm('删除此反应设置？')) return;
      model.stages[i].reactions.splice(ri, 1);
    } else if (action === 'add-route') {
      model.stages[Number(arg)].routes.push({ id: 'X' + String(Date.now()).slice(-7), name: '新分流', mode: 'fraction', components: {}, phase: '气相', category: '废气' });
    } else if (action === 'delete-route') {
      const [i, ri] = arg.split(':').map(Number);
      if (!confirm('删除此分流设置？')) return;
      model.stages[i].routes.splice(ri, 1);
    } else if (action === 'toggle-filter') {
      const st = model.stages[Number(arg)];
      if (st.filter && !confirm('确认取消该工序的过滤设置？滤渣会重新并入下游。')) return;
      st.filter = st.filter ? null : { dryFraction: 0.6, productInsolubleRatio: 0, solidSpecies: [], cakeName: '滤渣' };
    } else if (action === 'fill-water') {
      const index = Number(arg), field = app.querySelector(`[data-edit="feeds.${index}.composition"]`);
      if (!field || !model.feeds[index]) return;
      let comp;
      try { comp = parsePairs(field.value); } catch (err) { showToast(err.message); return; }
      const feed = model.feeds[index], sum = Object.values(comp).reduce((a, x) => a + x, 0);
      if (sum > 1 + 1e-9) { showToast('已有组分超过 100%，不能补水。'); return; }
      comp.H2O = (comp.H2O || 0) + Math.max(0, 1 - sum);
      feed.composition = comp;
    } else return;
    persist();
  }
  app.addEventListener('change', e => { if (e.target.dataset.edit) edit(e.target); });
  app.addEventListener('pointerdown', e => {
    const target = e.target.closest('[data-action="fill-water"]');
    if (target) { e.preventDefault(); act('fill-water', target.dataset.arg); }
  });
  document.addEventListener('click', e => {
    if (e.target.closest('[data-action="fill-water"]')) { if (e.detail === 0) act('fill-water', e.target.closest('[data-action]').dataset.arg); return; }
    const tabNode = e.target.closest('[data-tab]');
    if (tabNode) { act('tab', tabNode.dataset.tab); return; }
    const btn = e.target.closest('[data-action]');
    if (btn) act(btn.dataset.action, btn.dataset.arg || '');
  });
  document.getElementById('save-json').addEventListener('click', () => download((model.project.name || '物料平衡项目').replace(/[\\/:*?"<>|]/g, '_') + '.json', JSON.stringify(model, null, 2), 'application/json;charset=utf-8'));
  document.getElementById('restore-demo').addEventListener('click', () => {
    if (!confirm('载入示例将覆盖当前未导出的项目编辑。建议先保存项目 JSON。确认继续？')) return;
    model = engine.clone(sample); tab = 'overview'; persist();
  });
  document.getElementById('load-json').addEventListener('change', async e => {
    const file = e.target.files[0]; if (!file) return;
    try {
      if (file.size > 5e6) throw Error('项目文件超过 5 MB，请检查是否选错文件');
      const parsed = JSON.parse(await file.text());
      if (!parsed.project || !parsed.species || !Array.isArray(parsed.feeds) || !Array.isArray(parsed.stages) || !parsed.stages.length) throw Error('这不是可识别的物料平衡项目 JSON');
      if (!confirm('打开项目将覆盖当前未导出的编辑。确认继续？')) return;
      model = parsed; tab = 'overview'; persist(); showToast('已打开项目：' + model.project.name);
    } catch (err) { showToast('无法打开项目：' + err.message); }
    finally { e.target.value = ''; }
  });
  render();
})();
