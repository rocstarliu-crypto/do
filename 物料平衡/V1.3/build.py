from pathlib import Path
import re,zipfile,sys
root=Path(__file__).parent
source=Path(sys.argv[1]) if len(sys.argv)>1 else root/'baseline_V1.2.html'
if source.suffix=='.zip':
 with zipfile.ZipFile(source) as z:
  html=z.read(next(n for n in z.namelist() if n.lower().endswith('.html'))).decode('utf-8-sig')
else: html=source.read_text(encoding='utf-8-sig')
pat=re.compile(r'(<script\b[^>]*>)(.*?)(</script>)',re.S)
s=[m[2] for m in pat.finditer(html)]
assert len(s)==6, len(s)
def rep(i,a,b):
 assert a in s[i],a[:100];s[i]=s[i].replace(a,b)
def section(i,a,b,new):
 start=s[i].index(a);end=s[i].index(b,start);s[i]=s[i][:start]+new+s[i][end:]
# Engine: group conversion + selection, no virtual products; keep scaleP exactly.
rep(2,"X: 100, Y: '', manual", "X: 100, S: 100, manual")
rep(2,"      let Y = num(r.Y); Y = Y == null ? X : Math.max(0, Math.min(Y / 100, X));\n","")
section(2,"        key, nuKey: cR[kIdx], X, Y, scaleP, dev, vid: null };","  /* 去向解析 */",'''        key, nuKey: cR[kIdx], X, selection: num(r.S,100)/100, scaleP, dev };
      prep[u.id].push(pr);
    }
    const groups = new Map();
    prep[u.id].forEach(pr => { if(!groups.has(pr.key)) groups.set(pr.key,[]); groups.get(pr.key).push(pr); });
    groups.forEach(g=>{ let left=1; const X=g[0].X;
      g.forEach((pr,i)=>{ pr.X=X; const requested=pr.selection; pr.selection=i===g.length-1?left:Math.max(0,Math.min(left,requested));
        if(i<g.length-1 && requested!==pr.selection) warn('err','反应组选择性超过100%，请核对：'+pr.name,u.id);
        left=Math.max(0,left-pr.selection); pr.targetFraction=X*pr.selection; });
    });
  }

''')
section(2,"    for (const pr of prep[u.id]) {","    for (const k in cur) if (Math.abs(cur[k])",'''    // Freeze reaction demand before consuming any shared substance. Scarcity groups use a common limiting factor.
    const plans=prep[u.id].map(pr=>{ const nKeyIn=(pre[pr.key]||0)/S[pr.key].M;
      const xi=pr.targetFraction*nKeyIn/pr.nuKey, need={};
      pr.R.forEach(x=>add(need,x.sid,x.nu*xi*S[x.sid].M));
      return {pr,nKeyIn,xi,need,factor:1,limiter:null}; });
    const demand={}; plans.forEach(p=>Object.entries(p.need).forEach(([k,v])=>add(demand,k,v)));
    const parent=plans.map((_,i)=>i); const find=i=>parent[i]===i?i:(parent[i]=find(parent[i]));
    const join=(a,b)=>{parent[find(b)]=find(a);};
    // Preserve selectivity within a group; join groups only if a shared reagent is actually scarce.
    const byKey=new Map(); plans.forEach((p,i)=>{if(byKey.has(p.pr.key))join(i,byKey.get(p.pr.key));else byKey.set(p.pr.key,i);});
    const scarce=Object.keys(demand).filter(k=>demand[k]>Math.max(0,pre[k]||0)+1e-10);
    scarce.forEach(k=>{const ids=plans.map((p,i)=>p.need[k]>0?i:-1).filter(i=>i>=0);ids.slice(1).forEach(i=>join(ids[0],i));});
    const factors=new Map(); scarce.forEach(k=>{const i=plans.findIndex(p=>p.need[k]>0); if(i<0)return;
      const root=find(i), f=Math.max(0,pre[k]||0)/demand[k], old=factors.get(root); if(!old||f<old.f)factors.set(root,{f,k});});
    plans.forEach((p,i)=>{const lim=factors.get(find(i)); if(lim){p.factor=lim.f;p.limiter=lim.k;}});
    plans.forEach(({pr,nKeyIn,xi:target,factor,limiter})=>{
      const xi=target*factor, used={},made={};
      pr.R.forEach(x=>{const dm=x.nu*xi*S[x.sid].M;add(cur,x.sid,-dm);add(con,x.sid,dm);add(used,x.sid,dm);});
      pr.P.forEach(x=>{const dm=x.nu*xi*S[x.sid].M*pr.scaleP;add(cur,x.sid,dm);add(gen,x.sid,dm);add(made,x.sid,dm);});
      rlog.push({rid:pr.id,name:pr.name,key:pr.key,X:pr.X,selection:pr.selection,nKeyIn,xi,factor,limiter,
        convAct:nKeyIn>0?xi*pr.nuKey/nKeyIn:0,used,made,R:pr.R,P:pr.P,scaleP:pr.scaleP});
      if(factor<1-1e-9 && nKeyIn>0)warn('warn','工序“'+u.name+'”反应“'+pr.name+'”：'+S[limiter].name+'不足，各相关反应按比例缩减',u.id);
    });
    rlog.forEach(l=>{const group=rlog.filter(v=>v.key===l.key), total=group.reduce((a,v)=>a+v.convAct,0);l.groupConvAct=total;l.selectionAct=total>0?l.convAct/total:0;});
''')
# Stoich: calculate exact retained quantities against current guesses using original pre emission semantics.
rep(2,"function resolveFeeds(units, S, prep, warn) {","function resolveFeeds(units, S, prep, warn, upstream = {}) {")
rep(2,"  const calc = (x) => {",'''  const effective = (u, candidate, mass) => {
    const inlet=Object.assign({},upstream[u.id]||{}), fc={}, fm={};
    for(const f of u.feeds||[]){const m=f.id===candidate?mass:eff[f.id]||0;fm[f.id]=m;fc[f.id]={};
      for(const c of f.comp||[])if(S[c.sid]){const v=m*(feedPcts(f).val[c.id]||0)/100;fc[f.id][c.sid]=(fc[f.id][c.sid]||0)+v;inlet[c.sid]=(inlet[c.sid]||0)+v;}}
    const cur={...inlet};
    for(const row of u.emis||[]){if((row.when||'pre')!=='pre')continue;
      const frac=num(row.coef,0)/(row.cu==='kgt'?1000:100),sel=row.sid||'';if(!(frac>0)||!sel)continue;
      const match=k=>S[k]&&(sel==='*'||sel===k||sel==='*'+S[k].phase),take={},f=fc[row.bf];
      if(f){const E=frac*fm[row.bf];if(sel[0]!=='*')take[sel]=E;else{const w=Object.keys(f).filter(match).reduce((a,k)=>a+f[k],0);if(w>0)Object.keys(f).filter(match).forEach(k=>take[k]=E*f[k]/w);}}
      else Object.keys(inlet).filter(match).forEach(k=>take[k]=frac*inlet[k]);
      Object.entries(take).forEach(([k,v])=>{if(S[k])cur[k]=Math.max(0,(cur[k]||0)-v);});}
    return cur;
  };
  const calc = (x) => {''')
section(2,"    let dem = 0, skipped = false;","  };\n  // 循环依赖检测",'''    const base=effective(x.u,f.id,0); let dem=0,skipped=false;
    (prep[x.u.id]||[]).forEach(pr=>{
      const nu=pr.R.filter(a=>a.sid===own).reduce((a,v)=>a+v.nu,0);if(!nu)return;
      if(pr.key===own){skipped=true;return;}
      const nk=(base[pr.key]||0)/S[pr.key].M;dem+=nu/pr.nuKey*nk*pr.targetFraction;
    });
    const target=ex*dem*so.M; const gap=target-(base[own]||0);
    if(gap<=1e-10)return {mass:0,demand:dem,demandMass:dem*so.M,msg:dem>0?'':(skipped?'本计量物质也是关键组分，请核对':'')};
    // Bracket and bisect on actual retained active material, including pre-emissions.
    let lo=0,hi=Math.max(gap/wo,1),v=0;
    for(let i=0;i<50;i++){v=effective(x.u,f.id,hi)[own]||0;if(v>=target)break;hi*=2;}
    if(v<target)return {mass:0,demand:dem,demandMass:dem*so.M,msg:'无法通过投料补足有效物质（请检查组成及逸散系数）'};
    for(let i=0;i<48;i++){const mid=(lo+hi)/2;if((effective(x.u,f.id,mid)[own]||0)>=target)hi=mid;else lo=mid;}
    return {mass:hi,n:hi*wo/so.M,demand:dem,demandMass:dem*so.M,msg:''};
''')
# Keep upstream in automatic feed calculation: recalc each iteration (acyclic with upstream needs second pass).
rep(2,"  const RF = resolveFeeds(units, S, prep, warn); const feedInfo = RF.info;\n  let scale = 0;\n  for (const u of units) {", "  let feedInfo={},scale=0;\n  const buildFeeds=(up, emitWarnings)=>{const RF=resolveFeeds(units,S,prep,emitWarnings?warn:()=>{},up);feedInfo=RF.info;scale=0;feedList.length=0;\n  for (const u of units) {")
rep(2,"  const outsCur = {}; units.forEach", "  };\n  buildFeeds({},false);\n  const autoUp=units.some(u=>u.feeds.some(f=>f.mode==='stoich'));\n  const outsCur = {}; units.forEach")
rep(2,"let it = 0, converged = !hasBack; const MAXIT = hasBack ? 800 : 1;", "let it = 0, converged = !hasBack&&!autoUp; const MAXIT = hasBack||autoUp ? 800 : 1;")
rep(2,"    it++; let delta = 0;", "    it++; let delta = 0; if(autoUp&&it>1)buildFeeds(upIn,false);")
rep(2,"      const inlet = Object.assign({}, feedIn[u.id]);", "      upIn[u.id]=up; const inlet = Object.assign({}, feedIn[u.id]);")
rep(2,"    if (hasBack && delta < 1e-10 * Math.max(scale, 1))", "    if ((hasBack||autoUp) && it>1 && delta < 1e-10 * Math.max(scale, 1))")
rep(2,"if (hasBack && !converged)","if ((hasBack||autoUp) && !converged)")
# distinguish phase of emission; preserve names by default with stage suffix, allow presentation merge separately
rep(2,"cur[sid] -= m; const k = dest + '|' + sname;", "cur[sid] -= m; const k = when + '|' + dest + '|' + sname;")
rep(2,"name: sname, dest, comp: {}, pols:","name: sname, when, dest, comp: {}, pols:")
rep(2,"name: e.name, isEmis: true,", "name: e.name + (e.dest==='wastegas'&&!u.mergeGas?(e.when==='pre'?'（投料废气）':'（卸料废气/反应尾气）'):''), stage:e.when, isEmis: true,")
# custom category registry per calculation (same shared references, no stale entries)
rep(2,"const CATS = [", "const CATS = [")
rep(2,"const CAT_LABEL = {}; CATS.forEach", "const BASE_CATS=CATS.slice();\nconst CAT_LABEL = {}; CATS.forEach")
rep(2,"function solve(proj) {",'''function solve(proj) {
  CATS.splice(0,CATS.length,...BASE_CATS,...(proj.customCats||[]).filter(c=>Array.isArray(c)&&/^custom_[a-z0-9]+$/i.test(c[0])&&typeof c[1]==='string'));
  Object.keys(CAT_LABEL).forEach(k=>delete CAT_LABEL[k]);CATS.forEach(c=>CAT_LABEL[c[0]]=c[1]);''')
# keep base sample but remove Y entirely from engine factories
rep(2,"key, X, Y, manual: false", "key, X, S:100, manual: false")
# UI: group conversion, default last selection, matrix view
rep(3,"const KEY = 'eia-material-balance-v2';", "const KEY = 'eia-material-balance-v13';")
rep(3,"    v.outlets = (u.outlets", "    v.reactions.forEach(r=>{delete r.Y;});\n    v.outlets = (u.outlets")
section(3,"  const X = +r.X || 0, Y =", "}\nfunction refreshLive",'''  const l=R&&R.ev[uId]&&R.ev[uId].rlog.find(x=>x.rid===rid);
  return `<span class="${status ? 'okt' : 'muted'}">${status ? '✓ 已配平' : '手动系数'}：</span><b class="eq">${eq}</b><br><span class="muted">${mk}${l?' · 选择性 '+fmt(l.selection*100,2)+'%':''}</span>`;
'''.replace('R.ev[uId]','R.ev[uid]').replace('x.rid===rid','x.rid===rid'))
# Determine actual parameter names, fix below after build check
rep(3,"  const cards = u.reactions.map(r => {\n    const base = `units/#${u.id}/reactions/", "  const cards = u.reactions.map(r => {\n    const group=u.reactions.filter(q=>(q.key||q.reactants[0]?.sid)===(r.key||r.reactants[0]?.sid)); const first=group[0]===r,last=group[group.length-1]===r; const rem=Math.max(0,100-group.slice(0,-1).reduce((a,q)=>a+(Number(q.S)||0),0));\n    const base = `units/#${u.id}/reactions/")
rep(3,"      <div class=\"scroll\"><table class=\"t rxn\"><thead>", "      ${UI.rxVertical ? `<div class=\"scroll\"><table class=\"t rxn\"><thead>")
rep(3,"</tfoot></table></div>\n      <div class=\"row wrap\"><button class=\"ghost\" data-act=\"addSpecies\"",'''</tfoot></table></div>` : (()=>{const all=[...r.reactants.map((x,i)=>({x,i,side:'R',key:'reactants'})),...r.products.map((x,i)=>({x,i,side:'P',key:'products'}))];const cell=(a,k)=>live(a.side,a.i,k);return `<div class="scroll"><table class="t rxn rxmatrix"><thead><tr><th>参数</th><th colspan="${r.reactants.length||1}">反应物 →</th><th colspan="${r.products.length||1}">产物</th></tr></thead><tbody><tr><th>物质</th>${all.map(a=>`<td>${sel(`${base}/${a.key}/#${a.x.id}/sid`,subOpts(a.x.sid,'选择物质'),{r:1})}<button class="x" data-act="delSpecies" data-id="${r.id}" data-side="${a.key}" data-cid="${a.x.id}">×</button></td>`).join('')}</tr><tr><th>摩尔系数</th>${all.map(a=>manual&&!(d&&d.ref&&d.ref.x.id===a.x.id)?`<td>${inp(`${base}/${a.key}/#${a.x.id}/nu`,a.x.nu,{t:'n',cls:'w-num mono'})}</td>`:cell(a,'coef')).join('')}</tr>${[['摩尔比','ratio'],['摩尔质量','M'],['质量比','mr'],['实际消耗 / 生成 '+mbl(),'act']].map(([n,k])=>`<tr><th>${n}</th>${all.map(a=>cell(a,k)).join('')}</tr>`).join('')}</tbody></table></div>`;})()}
      <div class="row wrap"><button class="ghost" data-act="addSpecies"''')
rep(3,"${inp(`${base}/X`, r.X, { t: 'n', cls: 'w-num mono' })}","${first?inp(`${base}/X`,r.X,{t:'n',cls:'w-num mono',r:1}):esc(group[0].X)}")
rep(3,"<label class=\"pf\">收率 Y<span class=\"inl\">${inp(`${base}/Y`, r.Y, { t: 'n', cls: 'w-num mono', ph: '= X' })}<em>%</em></span></label>","<label class=\"pf\">选择性 S<span class=\"inl\">${last?esc(rem):inp(`${base}/S`,r.S,{t:'n',cls:'w-num mono',r:1})}<em>%</em></span></label>")
section(3,"      <p class=\"hint small\">转化率 X =", "  }).join('');\n  return `<div class=\"row between\"><p class=\"hint\">一个工序",'''      <p class="hint small">同一基准物质共用总转化率，各反应选择性合计100%，最后一项自动补足。其他物质按计量比例计算。</p></div>`;
''')
rep(3,"<button class=\"btn\" data-act=\"addRxn\">＋ 添加反应</button>","<button class=\"ghost\" data-act=\"rxView\">${UI.rxVertical?'横向矩阵':'原竖表'}</button><button class=\"btn\" data-act=\"addRxn\">＋ 添加反应</button>")
# Keep 3 original report fields re-labelled meaningfully
rep(5,"sel = l.convAct > 0 ? l.yieldAct / l.convAct * 100 : null", "sel = l.selectionAct*100")
rep(5,"fmt(l.convAct * 100, 2)","fmt(l.groupConvAct * 100, 2)")
rep(5,"fmt(l.Y * 100, 2)","fmt(l.selection * 100, 2)")
rep(5,"fmt(l.yieldAct * 100, 2)","fmt(l.convAct * 100, 2)")
rep(5,"设定收率 %</th><th>实际收率 %</th><th>选择性 %", "设定选择性 %</th><th>本反应实际转化 %</th><th>实际选择性 %")
rep(5,"转化率与收率","转化率与选择性")
rep(5,"，收率 ${l.nKeyIn > 0 ? fmt(l.convAct * 100, 2) : '—'}%（设定 ${fmt(l.selection * 100, 2)}%）", "，本反应实际转化 ${l.nKeyIn > 0 ? fmt(l.convAct * 100, 2) : '—'}%，设定选择性 ${fmt(l.selection * 100, 2)}%")
s[5]=re.sub(r'实际收率 = .*?</p>', '选择性为同一基准已转化物质在各反应间的分配。</p>',s[5],count=1)
rep(5,"。“未识别副产物”是转化率与选择性之差折算出的虚拟物质。","。")
rep(4,"转化率、收率、产污系数", "转化率、选择性、产污系数")
rep(5,"case 'tab': UI.tab", "case 'rxView': UI.rxVertical=!UI.rxVertical;return requestRender();\n    case 'tab': UI.tab")
rep(5,"  r.obj[r.key] = v;", "  r.obj[r.key] = v;\n  if(/\\/reactions\\/#[^/]+\\/X$/.test(path)){const un=U.unit(path.split('/')[1].slice(1));un.reactions.filter(q=>(q.key||q.reactants[0]?.sid)===(r.obj.key||r.obj.reactants[0]?.sid)).forEach(q=>q.X=v);}")
# Outlets: support additional slots even for fixed-rule units, original initial two protected. Display cards and actual amounts.
rep(3,"const fixed = UNIT_TYPES[u.type].fixedN > 0;", "const fixed = UNIT_TYPES[u.type].fixedN > 0;")
rep(3,"${fixed || u.outlets.length <= 1 ? ''", "${(fixed && k<UNIT_TYPES[u.type].fixedN) || u.outlets.length <= 1 ? ''")
rep(3,"${fixed ? '' : '<button class=\"btn\" data-act=\"addOutlet\">＋ 出料口</button>'}", "<button class=\"btn\" data-act=\"addOutlet\">＋ 出料口</button>")
rep(3,"value=\"${eff && eff[k] != null ? +eff[k].toFixed(3) : ''}\"></td>", "value=\"${eff && eff[k] != null ? +eff[k].toFixed(3) : ''}\"><small>${r?fmt(toB(r.outs[k]?.[sid]||0),3):''} ${unitB()}/批 · ${r?fmt(toA(r.outs[k]?.[sid]||0),3):''} t/a</small></td>")
rep(3,"<td>${ov ? `<button class=\"ghost sm\"", "<td>${eff?fmt(eff.reduce((a,b)=>a+b,0),2)+'% ':''}${ov ? `<button class=\"ghost sm\"")
rep(3,"${heads}<th>损耗 %</th>","${heads}<th>损耗 %</th>")
rep(3,"${mrows || '<tr><td colspan=\"9\" class=\"empty\">本工序暂无物料。</td></tr>'}</tbody></table></div>`;",'''${mrows || '<tr><td colspan="9" class="empty">本工序暂无物料。</td></tr>'}</tbody></table></div><div class="row wrap">${u.outlets.map((o,k)=>`<div class="card"><b>${esc(o.name)}</b><p>${r?fmt(toA(sumO(r.outs[k])),3):'0'} t/a</p><button class="ghost" data-act="bulkSplit" data-id="${o.id}">全部分至此出口</button>${r?Object.entries(r.outs[k]).filter(([id,v])=>v>0).map(([id,v])=>`<p class="small">${esc(sName(id))} ${fmt(toA(v),3)} t/a</p>`).join(''):''}</div>`).join('')}</div>`;''')
rep(5,"case 'resetSplit':", "case 'bulkSplit': {if(!u||!U.R)return;snap();Object.keys(U.R.ev[u.id].cur).forEach(sid=>{u.split[sid]=Object.fromEntries(u.outlets.map(o=>[o.id,o.id===d.id?100:0]));});return U.structural();}\n    case 'resetSplit':")
# Separate emission sections using same table rows; default names and stage
rep(3,"function viewEmis(u) {", "function viewEmis(u, stage) {")
rep(3,"  const rows = (u.emis || []).map(r => {", "  const rows = (u.emis || []).filter(r=>!stage||(r.when||'pre')===stage).map(r => {")
rep(3,"<button class=\"btn\" data-act=\"addEmis\">＋ 添加产污系数</button>","<button class=\"btn\" data-act=\"addEmis\" data-v=\"${stage||'pre'}\">＋ 添加产污系数</button>")
# find call and wrap
s[3]=s[3].replace('viewEmis(u)', '''`<h4>① 投料废气</h4>${viewEmis(u,'pre')}<h4>② 卸料废气／反应尾气</h4>${viewEmis(u,'post')}<label>${chk(`units/#${u.id}/mergeGas`,!!u.mergeGas,{r:1})} 合并显示</label>`''')
rep(5,"u.emis.push(E.newEmis());", "u.emis.push(Object.assign(E.newEmis(),{when:d.v||'pre'}));")
# custom categories + library + multiple project workspace implemented in separate JS appended below
# Workspace and library management, integrated into existing app (not replacing any V1.2 tab).
rep(3,"function save() { clearTimeout(saveT);", "function save() { if(window.EIAWorkspaceSync)window.EIAWorkspaceSync(P);clearTimeout(saveT);")
rep(3,"本工具不内置物质库。", "可从公共化学品库多选导入，也可自行新增。")
rep(5,"页面不内置物质库；", "公共库初始数据请核对；")
rep(5,"function headerHtml() {", (root/'workspace.js').read_text()+"\nfunction headerHtml() {")
rep(5,"项目名称${U.inp('name'", "装置名称${U.inp('name'")
rep(5,"+ tabsHtml() +", "+ workspaceHead() + tabsHtml() +")
rep(5,"function bodyHtml() {", "function bodyHtml() { if(UI.tab==='lib')return libraryPage();if(UI.tab==='ws')return workspacePage();")
rep(5,"if (UI.tab === 'proc') { const u = U.curUnit();", "if (UI.tab === 'proc') { const u = U.curUnit();")
rep(5,"${u ? U.unitEditor(u) :", "${u ? U.unitEditor(u)+categoryPanel() :")
rep(5,"  switch (act) {\n    case 'rxView':", "  if(actExtra(act,el))return;\n  switch (act) {\n    case 'rxView':")
rep(5,"const t = e.target; if (!t || !t.dataset) return;", "const t = e.target; if (!t || !t.dataset) return;if(changeExtra(t))return;")
rep(5,"U.P = U.loadProject(); UI.unit", "U.P = wsInit(); UI.unit")
# Main new button creates a project instead of replacing the current device; examples create separate devices.
rep(5,"case 'newProj': snap(); return setProject({ name: '新项目', basis: { period: 'year', unit: 't', batchesPerYear: 300 }, substances: [], units: [E.newUnit('reactor', '工序1')] }, 'subs');", "case 'newProj': return actExtra('wsNewP',el);")
rep(5,"case 'example': snap(); UI.rtab = 'mat'; return setProject(UI.exSel === 'etac' ? E.exampleProject() : E.examplePAC(), 'res');", "case 'example': {const p=activeP(),d={id:E.uid('d'),data:UI.exSel==='etac'?E.exampleProject():E.examplePAC()};p.devices.push(d);UI.rtab='mat';return wsSwitch(p,d);}")
rep(5,"snap(); setProject(j, 'res'); toast('已载入项目：' + (U.P.name || ''));", "const p=activeP(),d={id:E.uid('d'),data:U.normalize(j)};p.devices.push(d);wsSwitch(p,d);toast('已载入独立装置：'+U.P.name);")
rep(5,"const nf = E.newFeed(); const w", "const nf = E.newFeed(); if(u.feeds.length&&u.reactions.length){nf.mode='stoich';nf.excess=1;}const w")
rep(5,"  if (/\/(reactants|products)\/#[^/]+\/sid$/.test(path)) fixKeys();", "  if (/\/(reactants|products)\/#[^/]+\/sid$/.test(path)) fixKeys();\n  if(/\/feeds\/#[^/]+\/comp\/#[^/]+\/sid$/.test(path)){const a=path.split('/'),un=U.unit(a[1].slice(1)),f=un.feeds.find(f=>f.id===a[3].slice(1));if(f&&f.mode==='stoich'&&!f.own&&v)f.own=v;}")
# Keep warnings for invalid feed composition and dependency cycles; deduplicate iterative warnings.
rep(2,"const warn = (lvl, msg, unit) => W.push({ lvl, msg, unit: unit || null });", "const seenWarn=new Set();const warn = (lvl,msg,unit)=>{const k=lvl+'|'+msg+'|'+(unit||'');if(!seenWarn.has(k)){seenWarn.add(k);W.push({lvl,msg,unit:unit||null});}};")
rep(2,"const RF=resolveFeeds(units,S,prep,emitWarnings?warn:()=>{},up);", "const RF=resolveFeeds(units,S,prep,warn,up);")
# Mark invalid composition as error, preserve existing raw input and alert (no silent normalization).
rep(2,"if (fp.over) warn('warn',", "if (fp.over) warn('err',")
# Prevent unsafe implicit category HTML injection (custom names are user-entered).
s[5]=s[5].replace('${c[1]}','${esc(c[1])}').replace('${CAT_LABEL[s.dest.cat]}','${esc(CAT_LABEL[s.dest.cat])}')
# Keep a copy of raw emission records for traceability; merged gas presentation built only from raw streams.
rep(2,"  const terminals = streams.filter", "  const rawStreams=streams.slice();\n  for(const u of units){if(!u.mergeGas)continue;const g=streams.filter(s=>s.uid===u.id&&s.dest.kind==='cat'&&s.dest.cat==='wastegas');if(g.length<2)continue;const merged={...g[0],key:u.id+':gasMerged',name:'废气（合并）',comp:{},pols:{},polComp:{},isEmis:true};for(const st of g){for(const [k,v] of Object.entries(st.comp)){merged.comp[k]=(merged.comp[k]||0)+v;if(!st.pols){const n=S[k].name;merged.pols[n]=(merged.pols[n]||0)+v;const pc=merged.polComp[n]||(merged.polComp[n]={});pc[k]=(pc[k]||0)+v;}}for(const [k,v] of Object.entries(st.pols||{}))merged.pols[k]=(merged.pols[k]||0)+v;for(const [n,c] of Object.entries(st.polComp||{})){const pc=merged.polComp[n]||(merged.polComp[n]={});for(const [k,v] of Object.entries(c))pc[k]=(pc[k]||0)+v;}}streams.splice(0,streams.length,...streams.filter(s=>!g.includes(s)),merged);}\n  const terminals = streams.filter")
rep(2,"units, ev, dest, streams, terminals, byCat", "units, ev, dest, streams, rawStreams, terminals, byCat")
# Flow copy numbers use display streams, not a second tally of underlying emissions.
section(4,"    un.outlets.forEach((o, k) => { const ds = r.dest[i][k]; push('出料：'", "    if (sum(ev.loss)", "    r.streams.filter(st=>st.uid===un.id&&!st.isLoss).forEach(st=>{const ds=st.dest;push((st.isEmis?'产污：':'出料：')+st.name+(ds.kind==='unit'?' → 工序'+(ds.idx+1):' → '+CAT_LABEL[ds.cat]),sum(st.comp),st.comp,st.pols?{pols:st.pols}:null);});\n")
# Explicit group-X edit rerender and direct gas-phase waste outlet label without treating all gases as waste.
rep(2,"name: o.name || '出料', dest: dest[i][k],", "name: (o.name||'出料')+(!u.mergeGas&&dest[i][k].kind==='cat'&&dest[i][k].cat==='wastegas'?'（卸料废气/反应尾气）':''), dest: dest[i][k],")
# Preserve previous outlet override rows on adding/deleting a custom outlet.
rep(5,"u.outlets = u.outlets.filter(o => o.id !== d.id); u.split = {};", "u.outlets = u.outlets.filter(o => o.id !== d.id);Object.values(u.split||{}).forEach(row=>delete row[d.id]);")
# Display total water and each unit in paired report table, retain prior detail below.
rep(5,"function viewWater() {", "function pairedBalance(title,ins,outs){const n=Math.max(ins.length,outs.length),sumRows=a=>a.reduce((t,x)=>t+x[1],0),cell=x=>x?`<td>${esc(x[0])}</td><td class=\"num\">${fmt(U.toB(x[1]),3)}</td><td class=\"num\">${fmt(U.toA(x[1]),3)}</td>`:'<td>—</td><td>—</td><td>—</td>';return `<section class=\"panel\"><h3>${esc(title)}</h3>${wrap(`<thead><tr><th colspan=\"3\">投入</th><th colspan=\"3\">产出</th></tr><tr><th>名称</th><th>${U.unitL()}/批</th><th>t/a</th><th>名称</th><th>${U.unitL()}/批</th><th>t/a</th></tr></thead><tbody>${Array.from({length:n},(_,i)=>'<tr>'+cell(ins[i])+cell(outs[i])+'</tr>').join('')}<tr class=\"tot\">${cell(['合计',sumRows(ins)])}${cell(['合计',sumRows(outs)])}</tr><tr><td colspan=\"6\">差值：${fmt(U.toA(sumRows(ins)-sumRows(outs)),6)} t/a</td></tr></tbody>`)}</section>`;}\nfunction waterPaired(){const R=U.R,W=R.waterOf;const all=(u)=>{const rr=u?R.ev[u.id]:null;const ins=R.feedList.filter(f=>!u||f.uid===u.id).map(f=>['原料带水·'+f.name,W(f.comp)]);const outs=(u?R.streams.filter(s=>s.uid===u.id):R.terminals).map(s=>[s.name,W(s.comp)]);if(u)ins.push(['上游转入',W(rr.up)]);const ls=u?rr.rlog:R.rlogs;ls.forEach(l=>{ins.push(['反应生成·'+l.name,W(l.made)]);outs.push(['反应消耗·'+l.name,W(l.used)])});return pairedBalance(u?u.name+' 水平衡':'全装置水平衡',ins.filter(x=>x[1]>EPS),outs.filter(x=>x[1]>EPS))};return all(null)+R.units.map(all).join('')};\nfunction viewWater() { return waterPaired()+det('more_water_detail','原水平衡核查明细',viewWaterOriginal()); }\nfunction viewWaterOriginal() {")
rep(5,"function viewElement() {\n  return U.v3.viewElement3()", "function elementPaired(){const R=U.R,el=U.v3.effEl();const mass=c=>R.elOf(c).el[el]||0;const one=(u)=>{const it=elItems(u?u.id:'all');return pairedBalance((u?u.name:'全装置')+' '+el+' 元素平衡',it.ins.map(x=>[x.label,mass(x.comp)]).filter(x=>x[1]>EPS),it.outs.map(x=>[x.label,mass(x.comp)]).filter(x=>x[1]>EPS))};return one(null)+R.units.map(one).join('')}\nfunction viewElement() {\n  return U.v3.viewElement3()+elementPaired()")
rep(5,"['dest', '物质去向', viewDest], ['streams', '流股明细', viewStreams]", "['streams', '流股明细', viewStreams], ['dest', '物质去向（辅助）', viewDest]")
rep(5,"return U.v3.viewMat3() + det('more_mat'", "return U.v3.viewMat3() + det('more_batch','分工序物料核查明细',viewBatch()) + det('more_mat'")
# Disclose development status in artifact, not a falsely certified stable release.
rep(5,"<h1>环评物料平衡编制</h1>","<h1>环评物料平衡编制 V1.3 开发测试版</h1>")
# Original V3.1 gas/solid/liquid allocation shortcut, backed by V1.2 per-outlet split.
rep(3,"function viewOut(u) {",(root/'phase_panel.js').read_text()+"\nfunction viewOut(u) {")
rep(3,"const body = UI.sub === 'rxn' ? viewRxn(u) : UI.sub === 'out' ? viewOut(u)","const body = UI.sub === 'rxn' ? viewRxn(u) : UI.sub === 'out' ? phasePanel(u)+viewOut(u)")
rep(3,"${viewEmis(u,'post')}<label>","${viewEmis(u,'post')}${phasePanel(u,true)}<label>")
rep(3,"else extra = `<span class=\"muted small\">${k === 0", "else extra = k>=UNIT_TYPES[u.type].fixedN ? '<span class=\"muted small\">自定义出料</span>' : `<span class=\"muted small\">${k === 0")
rep(5,"case 'bulkSplit':", "case 'phaseInit': {if(!u)return;snap();u.phasePanel={};for(const [k,name,dest] of [['g','气相','cat:wastegas'],['s','固相','next'],['l','液相','next']]){let o=u.outlets.find(x=>x.name===name);if(!o){o={id:E.uid('o'),name,dest,accept:[],ratio:0};u.outlets.push(o)}u.phasePanel[k]=o.id;}return U.structural();}\n    case 'phaseBulk': {if(!u||!u.phasePanel||!U.R)return;snap();const ids=['g','s','l'].map(k=>u.phasePanel[k]);Object.keys(U.R.ev[u.id].cur).forEach(sid=>{u.split[sid]=Object.fromEntries(u.outlets.map(o=>[o.id,o.id===ids[Number(d.v)]?100:0]));});return U.structural();}\n    case 'bulkSplit':")
rep(5,"  if (t.dataset.split) {", "  if(t.dataset.phaseMap){const [uid,k]=t.dataset.phaseMap.split('|'),u=U.unit(uid);if(!u||!u.phasePanel)return;if(Object.entries(u.phasePanel).some(([a,b])=>a!==k&&b===t.value)){toast('三个相态必须对应不同出口');return requestRender()}snap();u.phasePanel[k]=t.value;return U.structural();}\n  if(t.dataset.phaseEdit){const [uid,sid,idx]=t.dataset.phaseEdit.split('|'),u=U.unit(uid),r=U.R.ev[uid];if(!u||!u.phasePanel||!r)return;const ids=['g','s','l'].map(k=>u.phasePanel[k]),a=ids.map(oid=>(r.eff[sid]||[])[u.outlets.findIndex(o=>o.id===oid)]||0);const j=Number(idx);a[j]=Math.min(100-a[1-j],Math.max(0,Number(t.value)||0));a[2]=Math.max(0,100-a[0]-a[1]);snap();u.split[sid]=Object.fromEntries(u.outlets.map(o=>[o.id,ids.includes(o.id)?a[ids.indexOf(o.id)]:0]));return U.structural();}\n  if (t.dataset.split) {")
# Adding outlets must not redistribute the original automatically allocated material (empty accept for generic phase units).
rep(5,"name: '出料' + (u.outlets.length + 1), dest: 'next', accept: ['s', 'l', 'g'], ratio: ''", "name: '出料' + (u.outlets.length + 1), dest: 'next', accept: [], ratio: 0")
# Clear phase mapping only when mapped outlet is removed; preserve all unrelated manual splits.
rep(5,"Object.values(u.split||{}).forEach(row=>delete row[d.id]);", "Object.values(u.split||{}).forEach(row=>delete row[d.id]);if(u.phasePanel&&Object.values(u.phasePanel).includes(d.id))delete u.phasePanel;")
# Target back-calculation: one selected baseline feed varied; global scaling independently checked.
rep(4,"function viewScale() {",(root/'backcalc.js').read_text()+"\nfunction viewScale() {")
rep(4,"  const f = info.factor;\n  return `<section", "  const f = info.factor;\n  return `<section")
rep(4,"'当前没有“产品”类去向的物料，无法按产量折算。请在出料口把成品的去向设为“产品”，或改用“按某项投料量折算”。'}</p></section>`;", "'当前没有“产品”类去向的物料，无法按产量折算。请在出料口把成品的去向设为“产品”，或改用“按某项投料量折算”。'}</p>${mode==='prod'?backcalcPanel():''}</section>`;")
# Expose action on original v3 delegated handler.
rep(4,"function applyScale() {", "function applyScale() {")
# Add action via shared U.v3 exported object, not a second click listener.
rep(4,"window.EIAUI.v3", "window.EIAUI.v3") if 'window.EIAUI.v3' in s[4] else None
# Actual export is U.v3 = {...}; use direct replacement.
rep(4,"U.v3 = {", "U.v3 = { backcalcTrial,")
rep(5,"case 'rxView':", "case 'backTrial': U.v3.backcalcTrial();return requestRender();\n    case 'rxView':")
# Set readable pre/post prefixes in flow diagram; full original names remain tooltips.
rep(5,"esc(cut(o.s.name, 5))", "esc(o.s.stage==='pre'?'投料废气':o.s.stage==='post'?'卸料废气':o.s.name.includes('卸料废气')?'卸料废气':cut(o.s.name,5))")
# No false quality green flag when invalid source composition exists.
rep(3,"${okc ? '✓ 质量闭合' : '✗ 质量不闭合'}", "${ne?'⚠ 输入或参数有错误，需核对':okc?'✓ 质量闭合':'✗ 质量不闭合'}")
rep(3,"class=\"chip ${okc ? 'ok' : 'err'}\"", "class=\"chip ${okc&&!ne ? 'ok' : 'err'}\"")
# Preserve feed warnings on final iteration only. Validate explicit component sum independently.
rep(2,"const autoUp=units.some", "const baseWarnings=W.slice();const autoUp=units.some")
rep(2,"it++; let delta = 0; if(autoUp&&it>1)buildFeeds(upIn,false);", "it++;let delta=0;if(it>1){W.length=0;seenWarn.clear();baseWarnings.forEach(w=>warn(w.lvl,w.msg,w.unit));if(autoUp){const old={...feedMass};buildFeeds(upIn,false);Object.keys(feedMass).forEach(k=>delta+=Math.abs(feedMass[k]-(old[k]||0)));}}")
# Add explicit feed/formula calculation detail to source output.
rep(3,"h += ` <span class=\"muted\">（计量物质的化学计量需求 ${fmt(inf.demandMass, 4)} ${mbl()}）</span>`;", "h += ` <span class=\"muted\">（化学计量需求 ${fmt(inf.demandMass,4)} ${mbl()}；×过量系数，扣除上游有效量，再按组分及投料逸散反算整股）</span>`;")
# Raw manual weights retained for discrepancy reporting; original normalised result remains the allocation basis.
rep(3,"${eff?fmt(eff.reduce((a,b)=>a+b,0),2)+'% ':''}${ov ?", "${ov?`<span class=\"${Math.abs(u.outlets.reduce((a,o)=>a+Math.max(0,Number(ov[o.id])||0),0)-100)<1e-6?'okt':'amber'}\">填入 ${fmt(u.outlets.reduce((a,o)=>a+Math.max(0,Number(ov[o.id])||0),0),2)}% · 实际 ${eff?fmt(eff.reduce((a,b)=>a+b,0),2):'0'}%</span> `:eff?fmt(eff.reduce((a,b)=>a+b,0),2)+'% ':''}${ov ?")
rep(5,"esc(o.s.stage==='pre'?'投料废气':o.s.stage==='post'?'卸料废气':", "esc(o.s.dest.cat==='wastegas'&&o.s.stage==='pre'?'投料废气':o.s.dest.cat==='wastegas'&&o.s.stage==='post'?'卸料废气':")
# Explicit calculation basis total row in matrix, so vertical mode remains intact and horizontal view has the totals as well.
rep(3,"['质量比','mr'],['实际消耗 / 生成 '+mbl(),'act']", "['质量比','mr'],['计量质量 ν×M','nuM'],['实际消耗 / 生成 '+mbl(),'act']")
rep(3,"case 'M': return fmt(row.sp.M, 3);", "case 'M': return fmt(row.sp.M,3);case 'nuM':return row.c>0?fmt(row.c*row.sp.M,4):'—';")
# Add selected-row copy to other substances, retaining existing bulk fill.
rep(3,"title=\"恢复自动分配\">↺ 自动</button>", "title=\"恢复自动分配\">↺ 自动</button>")
rep(3,"${ov ? `<button class=\"ghost sm\" data-act=\"resetSplit\"", "<button class=\"ghost sm\" data-act=\"copySplit\" data-id=\"${u.id}\" data-sid=\"${sid}\">复制至全部物质</button>${ov ? `<button class=\"ghost sm\" data-act=\"resetSplit\"")
rep(5,"case 'bulkSplit':", "case 'copySplit': {if(!u||!U.R)return;const rr=U.R.ev[u.id],a=rr.eff[d.sid];if(!a)return;snap();Object.keys(rr.cur).forEach(sid=>{u.split[sid]=Object.fromEntries(u.outlets.map((o,i)=>[o.id,a[i]||0]));});return U.structural();}\n    case 'bulkSplit':")
# Clicking a manual override copies exact raw entered percentage; do not call it an unmodified raw input when recalculated.
# Save source script blocks and offline file
html=pat.sub(lambda m: m[1]+s.pop(0)+m[3],html, count=6)
html=html.replace('<title>环评物料平衡编制','<title>环评物料平衡编制 V1.3').replace('<h1>环评物料平衡编制</h1>','<h1>环评物料平衡编制 V1.3</h1>')
html=html.replace('</head>','<style>.rxmatrix th:first-child{position:sticky;left:0;background:var(--panel,#fff);min-width:90px}.rxmatrix td{min-width:80px}.rxmatrix select{max-width:120px;width:100%}.rxmatrix th{white-space:nowrap}.rxmatrix small{display:block}.matrix td small{display:block;white-space:nowrap;font-size:10px}</style></head>')
(root/'EIA_Material_Balance_V1.3_Dev.html').write_text(html,encoding='utf-8')
