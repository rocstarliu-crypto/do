// V1.3 workspace, loaded inside the original UI closure. Data stays local and device copies are independent.
const WK='eia-material-balance-workspace-v13', LK='eia-material-balance-chemicals-v13';
const clone=x=>JSON.parse(JSON.stringify(x));
function stored(key){try{return JSON.parse(localStorage.getItem(key)||'null')}catch(e){return null}}
function persist(key,obj){try{localStorage.setItem(key,JSON.stringify(obj));return true}catch(e){toast('浏览器保存失败，请及时导出JSON');return false}}
const seedText=`水|H2O|l
氢气|H2|g
氧气|O2|g
氮气|N2|g
二氧化碳|CO2|g
一氧化碳|CO|g
氯气|Cl2|g
氯化氢|HCl|g
氨|NH3|g
二氧化硫|SO2|g
硫化氢|H2S|g
一氧化氮|NO|g
二氧化氮|NO2|g
甲烷|CH4|g
乙烯|C2H4|g
丙烯|C3H6|g
硫酸|H2SO4|l
硝酸|HNO3|l
磷酸|H3PO4|l
氢氟酸（HF组分）|HF|l
氢氧化钠|NaOH|s
氢氧化钾|KOH|s
氢氧化钙|Ca(OH)2|s
氢氧化铝|Al(OH)3|s
氢氧化镁|Mg(OH)2|s
氧化铝|Al2O3|s
氧化钙|CaO|s
氧化镁|MgO|s
氧化铁|Fe2O3|s
氧化亚铁|FeO|s
氧化铜|CuO|s
氧化锌|ZnO|s
二氧化硅|SiO2|s
二氧化钛|TiO2|s
氯化钠|NaCl|s
氯化钾|KCl|s
氯化钙|CaCl2|s
氯化镁|MgCl2|s
氯化铝|AlCl3|s
三氯化铁|FeCl3|s
氯化亚铁|FeCl2|s
碳酸钠|Na2CO3|s
碳酸氢钠|NaHCO3|s
碳酸钙|CaCO3|s
硫酸钠|Na2SO4|s
硫酸钙|CaSO4|s
硫酸铜|CuSO4|s
硫酸铜五水合物|CuSO4·5H2O|s
硫酸铵|(NH4)2SO4|s
硝酸钠|NaNO3|s
硝酸钾|KNO3|s
过氧化氢|H2O2|l
甲醇|CH4O|l
乙醇|C2H6O|l
异丙醇|C3H8O|l
乙酸|C2H4O2|l
甲酸|CH2O2|l
乙酸乙酯|C4H8O2|l
乙醚|C4H10O|l
丙酮|C3H6O|l
苯|C6H6|l
甲苯|C7H8|l
二甲苯|C8H10|l
乙二醇|C2H6O2|l
甘油|C3H8O3|l
甲醛（组分）|CH2O|g
尿素|CH4N2O|s
铜|Cu|s
铁|Fe|s
铝|Al|s
锌|Zn|s`;
let library=stored(LK); if(!Array.isArray(library))library=seedText.split('\n').map((line,i)=>{const [name,comp,phase]=line.split('|');return {...E.newSubstance(name),id:'lib_'+i,comp,phase,review:true}});
let ws=stored(WK); const blank=()=>({name:'新装置',basis:{period:'year',unit:'t',batchesPerYear:300},substances:[],units:[E.newUnit('reactor','工序1')]});
function wsOK(w){return w&&Array.isArray(w.projects)&&w.projects.length&&w.projects.every(p=>Array.isArray(p.devices)&&p.devices.length&&p.devices.every(d=>d.data&&Array.isArray(d.data.units)&&Array.isArray(d.data.substances)))}
function activeP(){return ws.projects.find(p=>p.id===ws.pid)||ws.projects[0]}
function activeD(){const p=activeP();return p.devices.find(d=>d.id===ws.did)||p.devices[0]}
function wsInit(){if(!wsOK(ws)){const p={id:E.uid('p'),name:'示例项目',devices:[{id:E.uid('d'),data:U.loadProject()}]};ws={projects:[p],pid:p.id,did:p.devices[0].id};}ws.pid=activeP().id;ws.did=activeD().id;return U.normalize(clone(activeD().data));}
function wsSync(data){if(!wsOK(ws))return;activeD().data=clone(data);persist(WK,ws)}
window.EIAWorkspaceSync=wsSync;
function wsSwitch(p,d){wsSync(U.P);ws.pid=p.id;ws.did=d.id;UI.hist=[];setProject(clone(d.data),'res');persist(WK,ws)}
const btn=(act,label,id='')=>`<button class="ghost" data-act="${act}" data-id="${esc(id)}">${esc(label)}</button>`;
function workspaceHead(){const p=activeP(),d=activeD();return `<section class="panel wshead"><div class="row wrap"><label class="pf">项目<select id="wsProject">${ws.projects.map(a=>U.opt(a.id,a.name,p.id)).join('')}</select></label><label class="pf">当前装置<select id="wsDevice">${p.devices.map(a=>U.opt(a.id,a.data.name,d.id)).join('')}</select></label>${btn('wsManage','项目 / 装置管理')}${btn('libView','公共化学品库')}${btn('wsExport','导出全部项目')}${btn('wsImport','导入项目库')}</div></section>`}
function workspacePage(){return `<section class="panel"><h2>项目及装置管理</h2><p class="hint">装置独立计算，不进行项目汇总；切换前自动保存。</p><div class="row wrap">${btn('wsNewP','＋ 新建项目')}${btn('wsNewD','＋ 新建装置')}${btn('wsExport','导出全部')}${btn('wsImport','导入全部')}</div>${ws.projects.map(p=>`<div class="card"><div class="row wrap"><b>${esc(p.name)}</b>${btn('wsRenameP','改名',p.id)}${btn('wsCopyP','复制',p.id)}${btn('wsDelP','删除',p.id)}${btn('wsExportP','导出项目',p.id)}${btn('wsImportD','导入装置',p.id)}</div>${p.devices.map(d=>`<div class="row wrap"><b>${esc(d.data.name)}</b>${btn('wsOpen','切换',p.id+'|'+d.id)}${btn('wsRenameD','改名',p.id+'|'+d.id)}${btn('wsCopyD','复制',p.id+'|'+d.id)}${btn('wsDelD','删除',p.id+'|'+d.id)}${btn('wsExportD','导出装置',p.id+'|'+d.id)}</div>`).join('')}</div>`).join('')}</section>`}
let libFilter='',libSelected=new Set();
function libraryPage(){return `<section class="panel"><div class="row wrap"><h2>公共化学品库（${library.length}种）</h2>${btn('libAdd','＋ 新增')}${btn('libImport','导入JSON / Excel')}${btn('libExport','导出JSON')}${btn('libXlsx','导出Excel')}${btn('libToDevice','将选中物质导入当前装置')}</div><p class="hint">初始物质数据均标记请核对。摩尔质量留空时按原V1.2公式计算；相态、沸点等工程参数由用户核实。导入后装置独立保存。</p><label>搜索名称 / 化学式 <input id="libFilter" data-fk="libFilter" value="${esc(libFilter)}"></label><div class="row">${btn('libAll','全选当前筛选')}${btn('libClear','取消全选')}</div><div class="scroll"><table class="t form"><thead><tr><th>选中</th><th>物质名称</th><th>化学式/组成</th><th>摩尔质量</th><th>相态</th><th>沸点</th><th>分层</th><th>核对状态</th><th></th></tr></thead><tbody>${library.filter(s=>(s.name+' '+s.comp).toLowerCase().includes(libFilter.toLowerCase())).map(s=>`<tr><td><input type="checkbox" data-libsel="${esc(s.id)}" ${libSelected.has(s.id)?'checked':''}></td>${['name','comp','M','phase','bp','layer'].map(k=>k==='phase'||k==='layer'?`<td><select data-lib="${esc(s.id)}|${k}">${(k==='phase'?[['s','固'],['l','液'],['g','气']]:[['','自动'],['aq','水相'],['org','有机相']]).map(a=>U.opt(a[0],a[1],s[k])).join('')}</select></td>`:`<td><input data-lib="${esc(s.id)}|${k}" value="${esc(s[k])}" placeholder="${k==='M'?esc(E.resolveSubstance(s).Mformula||'自动'):'可填'}"></td>`).join('')}<td><label><input type="checkbox" data-lib="${esc(s.id)}|review" ${s.review?'checked':''}>请核对</label></td><td>${btn('libDel','删除',s.id)}</td></tr>`).join('')}</tbody></table></div></section>`}
function categoryPanel(){return `<div class="card"><b>自定义排出类别</b>${btn('catAdd','＋ 添加')}${(U.P.customCats||[]).map(c=>`<div class="row wrap">${esc(c[1])}${btn('catRename','改名',c[0])}${btn('catDelete','删除',c[0])}</div>`).join('')}</div>`}
function inputFile(accept,fn){const el=document.createElement('input');el.type='file';el.accept=accept;el.onchange=async()=>{const f=el.files[0];if(!f)return;try{await fn(f)}catch(e){toast('导入失败：'+e.message)}};el.click()}
function getName(label,value){const s=window.prompt(label,value||'');return s&&s.trim()}
function validDevice(d){return d&&Array.isArray(d.units)&&Array.isArray(d.substances)}
function libraryRows(rows){if(!Array.isArray(rows))throw Error('需要化学品数组');return rows.map(r=>{const name=String(r.name||r['物质名称']||'').trim(),comp=String(r.comp||r['化学式/组成']||'').trim();if(!name)return null;return {...E.newSubstance(name),comp,M:r.M??r['摩尔质量']??'',phase:['s','l','g'].includes(r.phase)?r.phase:'l',bp:r.bp??'',layer:['aq','org'].includes(r.layer)?r.layer:'',review:true}}).filter(Boolean)}
function actExtra(act,el){const d=el.dataset,p=activeP();let pair=(d.id||'').split('|'),pp=ws.projects.find(x=>x.id===pair[0]),dd=pp&&pp.devices.find(x=>x.id===pair[1]);
 switch(act){
 case 'wsManage': UI.tab='ws';requestRender();return true;
 case 'libView': UI.tab='lib';requestRender();return true;
 case 'wsNewP': {const name=getName('项目名称','新项目');if(name){wsSync(U.P);const a={id:E.uid('p'),name,devices:[{id:E.uid('d'),data:blank()}]};ws.projects.push(a);wsSwitch(a,a.devices[0]);}return true}
 case 'wsNewD': {const name=getName('装置名称','新装置');if(name){const a={id:E.uid('d'),data:{...blank(),name}};p.devices.push(a);wsSwitch(p,a)}return true}
 case 'wsOpen': if(pp&&dd)wsSwitch(pp,dd);return true;
 case 'wsRenameP': {if(pp){const name=getName('项目名称',pp.name);if(name){pp.name=name;persist(WK,ws);requestRender()}}return true}
 case 'wsCopyP': {if(pp){wsSync(U.P);const a=clone(pp);a.id=E.uid('p');a.name+='（副本）';a.devices.forEach(v=>v.id=E.uid('d'));ws.projects.push(a);persist(WK,ws);requestRender()}return true}
 case 'wsDelP': {if(pp&&ws.projects.length>1&&confirm('删除项目及全部装置？')){const active=pp.id===ws.pid;ws.projects=ws.projects.filter(x=>x.id!==pp.id);if(active){ws.pid=ws.projects[0].id;ws.did=ws.projects[0].devices[0].id;UI.hist=[];setProject(clone(activeD().data),'ws')}else{persist(WK,ws);requestRender()}}return true}
 case 'wsRenameD': {if(dd){const name=getName('装置名称',dd.data.name);if(name){dd.data.name=name;if(dd.id===ws.did&&pp.id===ws.pid){U.P.name=name;U.structural()}else{persist(WK,ws);requestRender()}}}return true}
 case 'wsCopyD': {if(dd){wsSync(U.P);const a=clone(dd);a.id=E.uid('d');a.data.name+='（副本）';pp.devices.push(a);persist(WK,ws);requestRender()}return true}
 case 'wsDelD': {if(dd&&pp.devices.length>1&&confirm('删除装置？')){const active=dd.id===ws.did&&pp.id===ws.pid;pp.devices=pp.devices.filter(x=>x.id!==dd.id);if(active){ws.did=pp.devices[0].id;UI.hist=[];setProject(clone(activeD().data),'ws')}else{persist(WK,ws);requestRender()}}return true}
 case 'wsExport': wsSync(U.P);doSave('EIA_workspace_V1.3.json',JSON.stringify(ws,null,2));return true;
 case 'wsExportP': if(pp){wsSync(U.P);doSave(safeName(pp.name)+'.json',JSON.stringify({projects:[pp],pid:pp.id,did:pp.devices[0].id},null,2))}return true;
 case 'wsExportD': if(dd){wsSync(U.P);doSave(safeName(dd.data.name)+'.json',JSON.stringify(dd.data,null,2))}return true;
 case 'wsImport': inputFile('.json',async f=>{const j=JSON.parse(await f.text());if(!wsOK(j))throw Error('项目库格式错误');wsSync(U.P);j.projects.forEach(p=>{const a=clone(p);a.id=E.uid('p');a.devices.forEach(v=>v.id=E.uid('d'));ws.projects.push(a)});persist(WK,ws);requestRender()});return true;
 case 'wsImportD': if(pp)inputFile('.json',async f=>{const j=JSON.parse(await f.text());if(!validDevice(j))throw Error('装置格式错误');pp.devices.push({id:E.uid('d'),data:U.normalize(j)});persist(WK,ws);requestRender()});return true;
 case 'libAdd': library.push({...E.newSubstance('新物质'),review:true});persist(LK,library);requestRender();return true;
 case 'libDel': if(confirm('删除公共库条目？已导入装置不受影响。')){library=library.filter(s=>s.id!==d.id);libSelected.delete(d.id);persist(LK,library);requestRender()}return true;
 case 'libAll': library.filter(s=>(s.name+' '+s.comp).toLowerCase().includes(libFilter.toLowerCase())).forEach(s=>libSelected.add(s.id));requestRender();return true;
 case 'libClear': libSelected.clear();requestRender();return true;
 case 'libToDevice': {snap();let n=0;library.filter(s=>libSelected.has(s.id)).forEach(s=>{if(!U.P.substances.some(x=>x.name===s.name&&x.comp===s.comp)){const a=clone(s);a.id=E.uid('s');U.P.substances.push(a);n++}});toast('已导入 '+n+' 种物质（重复项跳过）');U.structural();return true}
 case 'libExport': doSave('chemical_library_V1.3.json',JSON.stringify(library,null,2));return true;
 case 'libXlsx': (async()=>{await loadXlsx();const wb=XLSX.utils.book_new();XLSX.utils.book_append_sheet(wb,XLSX.utils.json_to_sheet(library),'化学品库');doSave('chemical_library_V1.3.xlsx',new Blob([XLSX.write(wb,{bookType:'xlsx',type:'array'})]))})().catch(e=>toast(e.message));return true;
 case 'libImport': inputFile('.json,.xlsx,.csv',async f=>{let a;if(f.name.toLowerCase().endsWith('.json'))a=JSON.parse(await f.text());else{await loadXlsx();const wb=XLSX.read(await f.arrayBuffer(),{type:'array'});a=XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]])}for(const s of libraryRows(a)){const old=library.find(x=>x.name===s.name&&x.comp===s.comp);if(!old)library.push(s)}persist(LK,library);requestRender()});return true;
 case 'catAdd': {const name=getName('新排出类别','其他');if(name){snap();(U.P.customCats||(U.P.customCats=[])).push(['custom_'+E.uid('c'),name]);U.structural()}return true}
 case 'catRename': {const c=(U.P.customCats||[]).find(x=>x[0]===d.id);if(c){const name=getName('类别名称',c[1]);if(name){snap();c[1]=name;U.structural()}}return true}
 case 'catDelete': {const used=U.P.units.some(u=>u.lossDest===d.id||u.outlets.some(o=>o.dest==='cat:'+d.id)||u.emis.some(e=>e.dest===d.id));if(used){toast('类别正在被使用，请先调整去向');return true}if(confirm('删除类别？')){snap();U.P.customCats=U.P.customCats.filter(c=>c[0]!==d.id);U.structural()}return true}
 default:return false;
 }}
function changeExtra(t){if(t.id==='wsProject'){const p=ws.projects.find(p=>p.id===t.value);if(p)wsSwitch(p,p.devices[0]);return true}if(t.id==='wsDevice'){const p=activeP(),d=p.devices.find(d=>d.id===t.value);if(d)wsSwitch(p,d);return true}if(t.id==='libFilter'){libFilter=t.value;requestRender();return true}if(t.dataset.libsel){if(t.checked)libSelected.add(t.dataset.libsel);else libSelected.delete(t.dataset.libsel);return true}if(t.dataset.lib){const [id,k]=t.dataset.lib.split('|'),s=library.find(s=>s.id===id);if(s){s[k]=k==='review'?t.checked:t.value;persist(LK,library)}return true}return false}
