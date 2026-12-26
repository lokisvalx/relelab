//app.js
'use strict';
const $ = id => document.getElementById(id);
const sheet = $('sheet'), surface = $('surface');

function distToSegment(p, a, b){
 const l2=(b[0]-a[0])**2+(b[1]-a[1])**2;
 if(l2===0)return Math.hypot(p[0]-a[0],p[1]-a[1]);
 let t=((p[0]-a[0])*(b[0]-a[0])+(p[1]-a[1])*(b[1]-a[1]))/l2;
 t=Math.max(0,Math.min(1,t));
 return Math.hypot(p[0]-(a[0]+t*(b[0]-a[0])), p[1]-(a[1]+t*(b[1]-a[1])));
}
function getLabelPosition(c, wide, wires, placed=[]){
 const width=(c.name||'').length*8+4;
 const quarter=c.r===90||c.r===270;
 const halfW=(c.type==='junction'?8:quarter?36:wide+6), halfH=quarter?wide+6:36;
 const box=(x,y,anchor)=>{
  const left=c.x+x-(anchor==='start'?0:anchor==='end'?width:width/2);
  return [left,c.y+y-11,left+width,c.y+y+4];
 };
 const overlap=(a,b)=>a[0]<b[2]&&a[2]>b[0]&&a[1]<b[3]&&a[3]>b[1];
 const cost=b=>{
  let n=0;
  for(const w of wires)for(const [p,q] of segments(w.points)){
   if(overlap(b,[Math.min(p[0],q[0])-3,Math.min(p[1],q[1])-3,Math.max(p[0],q[0])+3,Math.max(p[1],q[1])+3]))n+=10;
  }
  for(const other of doc.parts){
   if(other.id===c.id)continue;
   const r=other.type==='junction'?8:28;
   if(overlap(b,[other.x-r,other.y-r,other.x+r,other.y+r]))n+=6;
  }
  for(const other of placed)if(overlap(b,other))n+=8;
  return n;
 };
 const at=gap=>({
  right:{x:halfW+gap,y:4,anchor:'start'},
  left:{x:-halfW-gap,y:4,anchor:'end'},
  top:{x:0,y:-halfH-gap,anchor:'middle'},
  bottom:{x:0,y:halfH+gap+10,anchor:'middle'}
 });
 let options=[];
 if(c.labelPos&&c.labelPos!=='auto'&&at(4)[c.labelPos])options=[at(4)[c.labelPos]];
 else for(const gap of [4,16,30]){
  const p=at(gap);options.push(p.right,p.left,p.top,p.bottom);
  for(const side of [p.right,p.left])options.push({...side,y:-22},{...side,y:30});
 }
 let best=options[0],score=Infinity;
 for(const o of options){
  const s=cost(box(o.x,o.y,o.anchor));
  if(s<score){best=o;score=s;}
  if(!s)break;
 }
 placed.push(box(best.x,best.y,best.anchor));
 return best;
}
function defaultPart(type,extra={}){
 const base=kindOf(type).prefix;
 let i=1;
 while(doc.parts.some(c=>tag(c)===(base+i))) i++;
 const autoName=base+i;
 let related=null;
 if(type==='km'){
  related=doc.parts.find(part=>part.type==='power'&&!doc.parts.some(coil=>coil.type==='km'&&(coil.linkedTo===part.id||tag(coil)===tag(part))));
 }
 const name=related?related.name:autoName;
 const linkedTo=related?related.id:undefined;
 return {id:uid(),type,name,linkedTo,x:5000,y:5000,r:0,labelPos:'auto',poles:['power','thermal'].includes(type)?3:1,phase:'L1',voltage:type==='dc'?24:230,minVoltage:190,maxVoltage:250,impulse:2,pause:2,trigger:'power',order:'pulse',initial:type==='breaker',...extra};
}
function syncContactorLinks(){
 const contactors=doc.parts.filter(part=>part.type==='power');
 const coils=doc.parts.filter(part=>part.type==='km');
 for(const coil of coils){
  let linked=contactors.find(part=>part.id===coil.linkedTo);
  if(!linked&&coil.name){
   linked=contactors.find(part=>tag(part)===tag(coil));
  }
  if(linked){
   coil.linkedTo=linked.id;
   coil.name=linked.name;
  }else{
   coil.linkedTo=undefined;
  }
 }
}
function emptyDoc(){ return {title:'Без названия',parts:[],wires:[]}; }
function example(){
 const parts=[], wires=[];
 function add(type,name,x,y,opts={}) {
  const c=defaultPart(type,{name,x,y,...opts});parts.push(c);return c.id;
 }
 function w(a,i,b,j,bends=[]){wires.push({id:uid(),a:[a,i],b:[b,j],bends});}
 const feed=add('three','X1',180,100), q=add('breaker','QF1',160,190,{poles:3}), k=add('power','KM1',160,290), motor=add('motor','M1',160,420);
 for(let i=0;i<3;i++){w(feed,i,q,2*i);w(q,2*i+1,k,2*i);w(k,2*i+1,motor,i);}
 const phase=add('ac','L1',480,100), stop=add('stop','SB1',480,180), start=add('start','SB2',480,280), hold=add('no','KM1',590,280), a=add('junction','',480,225), b=add('junction','',480,335), coil=add('km','KM1',480,405), neutral=add('ac','N',480,488,{phase:'N',r:180}), lamp=add('lamp','HL1',700,405), n=add('junction','',480,453);
 w(phase,0,stop,0);w(stop,1,a,0);w(a,0,start,0);w(a,0,hold,0,[[590,225]]);w(start,1,b,0);w(hold,1,b,0,[[590,335]]);w(b,0,coil,0);w(coil,1,n,0);w(n,0,neutral,0);w(b,0,lamp,0,[[700,335]]);w(lamp,1,n,0,[[700,453]]);
 return {title:'Пуск двигателя с самоподхватом',parts,wires};
}
let doc={title:'',parts:[],wires:[]};
try{doc=validate(JSON.parse(localStorage.getItem('relelab-v1')))||emptyDoc();}catch{doc=emptyDoc();}
const settingsKey='relelab-ui-settings-v1';
let uiSettings={theme:'day',font:'Segoe UI',weight:'500',grid:10,gridVisible:true,crosshair:true};
try{uiSettings={...uiSettings,...JSON.parse(localStorage.getItem(settingsKey)||'{}')};}catch{}
let documents=[],activeDocumentId='';
let tabFile=null,isDesktop=false,draftTimer=0;
const sessionKey='relelab-session-v1';
function syncActiveDocument(){
 const current=documents.find(item=>item.id===activeDocumentId);
 if(current){current.doc=structuredClone(doc);current.title=doc.title||'Без названия';current.file=tabFile;}
}
function isDirty(item){
 if(item.saved)return item.saved!==JSON.stringify(item.doc);
 return item.doc.parts.length>0||item.doc.wires.length>0;
}
function persistSession(){
 syncActiveDocument();
 try{
  localStorage.setItem(sessionKey,JSON.stringify({active:activeDocumentId,documents:documents.map(({id,title,doc,saved})=>({id,title,doc,saved}))}));
 }catch{setAppStatus('Не удалось сохранить сеанс: хранилище переполнено');}
 if(isDesktop){
  clearTimeout(draftTimer);
  draftTimer=setTimeout(()=>desktopApi('draft',{Data:{...doc,customSymbols}}).catch(()=>{}),500);
 }
}
function stashTab(){
 syncActiveDocument();
 const current=documents.find(item=>item.id===activeDocumentId);
 if(current){current.undo=undo;current.redo=redo;}
}
function activateTab(item){
 activeDocumentId=item.id;
 doc=structuredClone(item.doc);
 tabFile=item.file||null;
 undo=item.undo||[];redo=item.redo||[];
 selected.clear();zoom=1;autoFit=true;setMode('select');
 commit();
 setAppStatus(tabFile?tabFile.name:'Черновик без файла');
}
function readRecent(){
 try{const list=JSON.parse(localStorage.getItem('relelab-recent-v2')||'[]');return Array.isArray(list)?list:[];}catch{return [];}
}
function recordRecent(label,content=doc){
 if(!content.parts.length)return;
 const list=[{name:label,data:{...content,customSymbols}},...readRecent().filter(item=>item.name!==label)].slice(0,8);
 while(list.length){
  try{localStorage.setItem('relelab-recent-v2',JSON.stringify(list));return;}catch{list.pop();}
 }
}
function openRecent(entry){
 const next=validate(structuredClone(entry.data));
 if(next)openDocumentTab(next,entry.name);
}
function renderDocumentTabs(){
 const host=$('documentTabs');if(!host)return;
 syncActiveDocument();
 host.innerHTML=documents.map(item=>'<div role="tab" tabindex="0" class="document-tab'+(item.id===activeDocumentId?' active':'')+'" data-tab="'+item.id+'"><span class="tab-dot"></span><span class="tab-label">'+esc(item.title||'Без названия')+'</span><button type="button" class="tab-close" data-close-tab="'+item.id+'" aria-label="Закрыть '+esc(item.title||'схему')+'">×</button></div>').join('');
}
function switchDocument(id){
 const target=documents.find(item=>item.id===id);if(!target||id===activeDocumentId)return;
 stop();stashTab();activateTab(target);
}
function openDocumentTab(next,label,file=null){
 stop();stashTab();
 next.title=label||next.title||'Без названия';
 const item={id:uid(),title:next.title,doc:structuredClone(next),file};
 if(file||next.parts.length)item.saved=JSON.stringify(item.doc);
 const index=documents.findIndex(d=>d.id===activeDocumentId);
 const current=documents[index];
 if(current&&!current.doc.parts.length&&!current.doc.wires.length&&!current.file)documents[index]=item;
 else documents.push(item);
 activateTab(item);
 recordRecent(item.title,next);
}
function closeDocumentTab(id,force=false){
 syncActiveDocument();
 const index=documents.findIndex(item=>item.id===id);if(index<0)return;
 const item=documents[index];
 if(!force&&isDirty(item)){
  modal('Закрыть без сохранения?','<p>В схеме «'+esc(item.title)+'» есть несохранённые изменения.</p>','Закрыть без сохранения',()=>{closeDocumentTab(id,true);});
  return;
 }
 recordRecent(item.title,item.doc);
 const wasActive=id===activeDocumentId;
 if(wasActive)stop();else stashTab();
 documents.splice(index,1);
 if(!documents.length)documents.push({id:uid(),title:'Без названия',doc:{title:'Без названия',parts:[],wires:[]}});
 if(wasActive)activateTab(documents[Math.max(0,index-1)]);
 else persistSession(),renderDocumentTabs();
}
function closeAllDocuments(force=false){
 syncActiveDocument();
 if(!force&&documents.some(isDirty)){
  modal('Закрыть всё?','<p>Есть несохранённые изменения. Они будут потеряны.</p>','Закрыть всё',()=>{closeAllDocuments(true);});
  return;
 }
 stop();
 for(const item of documents)recordRecent(item.title,item.doc);
 documents=[{id:uid(),title:'Без названия',doc:{title:'Без названия',parts:[],wires:[]}}];
 activateTab(documents[0]);
}
documents=[{id:uid(),title:doc.title||'Без названия',doc:structuredClone(doc)}];activeDocumentId=documents[0].id;
let hadSession=false;
try{
 const session=JSON.parse(localStorage.getItem(sessionKey)||'null');
 const restored=(session?.documents||[]).filter(item=>item&&validate(item.doc));
 if(restored.length){
  documents=restored;
  const active=restored.find(item=>item.id===session.active)||restored[0];
  activeDocumentId=active.id;doc=structuredClone(active.doc);hadSession=true;
 }
}catch{}
let mode='select', selected=new Set(), pending=null, bends=[], adding=null, move=null, pan=null, cursor=null, zoom=1, autoFit=true, running=false, centered=false;
let dividerDrag=null;
let undo=[],redo=[], model=null, runtime=new Map(), audio=null,sound=null;
let probes = [];
let journalStart = 0;
let journalEntries = [];
function addEvent(text, time = performance.now(), tag = '') {
 journalEntries.unshift({text, time: Math.round((time - journalStart)/1000), tag});
 if(journalEntries.length > 200) journalEntries.pop();
 if(!$('journalPanel')?.hidden) renderJournal();
}
function renderJournal(){
 const list = $('journalEntries');
 if(!list) return;
 list.innerHTML = journalEntries.map(e=>'<li><span class="journal-time">['+e.time+'с]</span> '+esc(e.text)+'</li>').join('');
}
function probePin(endpoint) {
 const idx = probes.findIndex(ep => key(ep) === key(endpoint));
 if (idx >= 0) probes.splice(idx, 1);
 else {
  probes.push(endpoint);
  if (probes.length > 2) probes.shift();
 }
 refreshMeter();
 render();
}
function refreshMeter() {
 const panel = $('measurePanel');
 const text = $('measureText');
 if (!panel || !text) return;
 panel.hidden = (mode !== 'meter');
 if (mode !== 'meter') return;
 if (probes.length === 0) {
  text.textContent = 'Установите щупы на выводы схемы';
  return;
 }
 const [p1, p2] = probes;
 const v1 = model?.voltages?.get(p1[0]) ?? 0;
 const v2 = p2 ? (model?.voltages?.get(p2[0]) ?? 0) : 0;
 text.textContent = `Щуп 1: ${p1[0].slice(0,4)}:${p1[1]}${p2 ? ' | Щуп 2: '+p2[0].slice(0,4)+':'+p2[1] : ''} — U: ${Math.abs(v1 - v2).toFixed(1)} В`;
}
if($('clearProbes')) $('clearProbes').onclick = () => { probes = []; refreshMeter(); render(); };
function initEducation() {
 const panel = $('lessonPanel');
 if (panel) panel.hidden = true;
}
function refreshTools() {
 ['select', 'wire', 'node', 'meter'].forEach(id => {
  const el = $(id);
  if (el) el.classList.toggle('chosen', id === mode);
 });
}
function beginDivider(e, container) {
 dividerDrag = { startX: e.clientX, initial: doc.divider ?? 400 };
}
function dragDivider(e) {
 if (!dividerDrag) return;
 const dx = e.clientX - dividerDrag.startX;
 doc.divider = Math.max(90, Math.min(2000, dividerDrag.initial + dx));
 render();
}
function finishDivider() {
 if (!dividerDrag) return;
 dividerDrag = null;
 checkpoint();
 commit();
}
function applySettings(){
 document.body.classList.toggle('theme-night',uiSettings.theme==='night');
 document.documentElement.style.setProperty('--ui-font-family',uiSettings.font);
 document.documentElement.style.setProperty('--ui-font-weight',uiSettings.weight);
 if($('settingFont'))$('settingFont').value=uiSettings.font;
 if($('settingWeight'))$('settingWeight').value=uiSettings.weight;
 if($('settingTheme'))$('settingTheme').value=uiSettings.theme;
 if($('settingGrid'))$('settingGrid').value=uiSettings.grid;
 if($('settingGridVisible'))$('settingGridVisible').checked=uiSettings.gridVisible!==false;
 if($('settingCrosshair'))$('settingCrosshair').checked=uiSettings.crosshair!==false;
 $('sheet').style.cursor=uiSettings.crosshair!==false?'crosshair':'default';
}
function save(){
 try{syncContactorLinks();localStorage.setItem('relelab-v1',JSON.stringify(doc));}catch{}
 persistSession();
}
function checkpoint(){undo.push(JSON.stringify(doc));if(undo.length>80)undo.shift();redo=[];}
function commit(){save();render();properties();}
function restore(from,to){if(!from.length)return;stop();to.push(JSON.stringify(doc));doc=JSON.parse(from.pop());selected.clear();setMode('select');commit();}
function get(id){return doc.parts.find(c=>c.id===id);}
const key = endpoint => Array.isArray(endpoint) ? endpoint.join(':') : String(endpoint);
function point(endpoint){
 if(!endpoint||!Array.isArray(endpoint))return [0,0];
 const c=get(endpoint[0]);
 if(!c)return [0,0];
 const pts=ports(c);
 const p=pts[endpoint[1]]||pts[0]||[0,0];
 const x=p[0]||0, y=p[1]||0, angle=(c.r||0)*Math.PI/180;
 return [c.x+Math.round(x*Math.cos(angle)-y*Math.sin(angle)),c.y+Math.round(x*Math.sin(angle)+y*Math.cos(angle))];
}
function route(a,b,via=[]){
 const result=[a];
 for(const p of [...via,b]){
  const last=result.at(-1);
  if(last[0]!==p[0]&&last[1]!==p[1]){
   // Один ортогональный угол. Из двух равных вариантов выбираем тот,
   // который не проходит через корпуса уже размещённых элементов.
   const candidates=[[p[0],last[1]],[last[0],p[1]]];
   const score=corner=>[ [last,corner],[corner,p] ].reduce((sum,[u,v])=>sum+segmentPenalty(u,v),0);
   result.push(score(candidates[1])<score(candidates[0])?candidates[1]:candidates[0]);
  }
  if(last[0]!==p[0]||last[1]!==p[1])result.push(p);
 }
 return result.filter((p,i)=>!i||p[0]!==result[i-1][0]||p[1]!==result[i-1][1]);
}
function segmentPenalty(a,b){
 if(a[0]!==b[0]&&a[1]!==b[1])return 100000;
 let penalty=0;
 for(const c of doc.parts){
  if(c.type==='junction')continue;
  const w=Math.max(24,...ports(c).map(p=>Math.abs(p[0])+9))+8;
  const left=c.x-w,right=c.x+w,top=c.y-36,bottom=c.y+36;
  const hit=a[0]===b[0]
   ? a[0]>left&&a[0]<right&&Math.max(a[1],b[1])>top&&Math.min(a[1],b[1])<bottom
   : a[1]>top&&a[1]<bottom&&Math.max(a[0],b[0])>left&&Math.min(a[0],b[0])<right;
  if(hit)penalty+=10000;
 }
 return penalty+Math.abs(b[0]-a[0])+Math.abs(b[1]-a[1]);
}
function segments(points){return points.slice(1).map((p,i)=>[points[i],p]);}
function plain(points){return points.length?'M'+points.map(p=>p.join(' ')).join('L'):'';}
function wirePath(points, vertical){
 let d='M'+points[0].join(' ');
 for(const [a,b] of segments(points)){
  if(a[1]===b[1]){
   const sign=Math.sign(b[0]-a[0]);
   const xs=[...new Set(vertical.filter(([x,min,max])=>x>Math.min(a[0],b[0])+8&&x<Math.max(a[0],b[0])-8&&a[1]>min&&a[1]<max).map(v=>v[0]))].sort((x,y)=>sign*(x-y));
   let end=a[0];
   for(const x of xs){
    if(Math.abs(x-end)<11)continue;
    d+='L'+(x-sign*5)+' '+a[1]+' Q'+x+' '+(a[1]-11)+' '+(x+sign*5)+' '+a[1];
    end=x;
   }
  }
  d+='L'+b.join(' ');
 }
 return d;
}
function size(){
 const baseW=Math.max(10000,...doc.parts.map(c=>c.x+100),...doc.wires.flatMap(w=>w.bends.map(b=>b[0]+40)));
 const baseH=Math.max(10000,...doc.parts.map(c=>c.y+100),...doc.wires.flatMap(w=>w.bends.map(b=>b[1]+40)));
 const base=autoFit?Math.min(1,surface.clientWidth/baseW):1;
 const scale=Math.max(.1,base*zoom);
 const w=Math.max(baseW,surface.clientWidth/scale),h=Math.max(baseH,surface.clientHeight/scale);
 sheet.setAttribute('width',Math.ceil(w*scale));sheet.setAttribute('height',Math.ceil(h*scale));
 sheet.setAttribute('viewBox','0 0 '+w+' '+h);
 if(!centered){centered=true;requestAnimationFrame(()=>{surface.scrollLeft=Math.max(0,(surface.scrollWidth-surface.clientWidth)/2);surface.scrollTop=Math.max(0,(surface.scrollHeight-surface.clientHeight)/2);});}
 $('fit').textContent=Math.round(scale*100)+'%';
 return [w,h];
}
function render(){
 const [width,height]=size();
 const scale=Number(sheet.getAttribute('width'))/width;
 const voltage=doc.mains??230;
 $('mains').value=voltage;
 $('mainsReadout').textContent=voltage+' В';
 $('mainsLine').textContent=Math.round(voltage*Math.sqrt(3))+' В между фазами';
 const wires=doc.wires.map(w=>({w,points:route(point(w.a),point(w.b),w.bends)}));
 const vertical=wires.flatMap(({points})=>segments(points).filter(([a,b])=>a[0]===b[0]).map(([a,b])=>[a[0],Math.min(a[1],b[1]),Math.max(a[1],b[1])]));
 let grid=(uiSettings.gridVisible===false?'':'<defs><pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="0" cy="0" r="1" fill="#dae2ef"/></pattern></defs><rect width="100%" height="100%" fill="url(#grid)"/>');
 const placed=[];
 const insertedImages=(doc.images||[]).map(image=>'<g class="inserted-image" data-image="'+image.id+'" transform="translate('+image.x+' '+image.y+')"><image href="'+esc(image.src)+'" width="'+(image.width||180)+'" height="'+(image.height||120)+'" preserveAspectRatio="xMidYMid meet"/><rect width="'+(image.width||180)+'" height="'+(image.height||120)+'" fill="none" stroke="'+(selected.has(image.id)?colors.blue:'none')+'"/></g>').join('');
 const insertedLinks=(doc.links||[]).map(link=>'<a class="inserted-link" data-link="'+link.id+'" href="'+esc(link.url)+'" target="_blank"><text x="'+link.x+'" y="'+link.y+'" fill="'+(selected.has(link.id)?colors.blue:'#165b91')+'" text-decoration="underline">'+esc(link.label)+'</text></a>').join('');
 sheet.innerHTML=grid+wires.map(({w,points})=>{
  const state=model?.wire.get(w.id);
  const color=state==='fault'?colors.fault:state==='live'?colors.live:selected.has(w.id)?colors.blue:colors.ink;
  const d=wirePath(points,vertical);
  return '<g data-wire="'+w.id+'" style="color:'+color+'"><path class="wire" d="'+d+'"/><path class="wireHit" d="'+d+'"/></g>';
 }).join('')+insertedImages+insertedLinks+doc.parts.map(c=>{
  const pts=ports(c), wide=Math.max(24,...pts.map(p=>Math.abs(p[0])+9)), picked=selected.has(c.id), active=model?.active.has(c.id);
  const closed=model?.closed.has(c.id)??restClosed(c);
  const color=active?colors.live:picked?colors.blue:colors.ink;
  const box=c.type==='junction'?'<rect x="-8" y="-8" width="16" height="16"':'<rect x="'+(-wide-6)+'" y="-35" width="'+(wide*2+12)+'" height="70" rx="0"';
  const fill=c.type==='lamp'&&active?'<circle r="15" fill="#ffdf6d"/>':'';
  const terminal=pts.map(([x,y,label],i)=>{
   const pin=key([c.id,i]);
   const probe=probes.findIndex(ep=>key(ep)===pin);
   const pinName=terminalLabel(c,x,y,label,i);
   return '<circle class="terminal'+(probe>=0?' probe'+probe:'')+'" data-pin="'+i+'" cx="'+x+'" cy="'+y+'" r="'+(c.type==='junction'?5:3)+'"/>'+pinName;
  }).join('');
  const labelCfg=sources.includes(c.type)||c.type==='junction'?null:getLabelPosition(c, wide, wires, placed);
  return '<g class="component'+(model?.reversed.has(c.id)?' reversed':'')+'" data-part="'+c.id+'" transform="translate('+c.x+' '+c.y+')" style="color:'+color+'"><g transform="rotate('+c.r+')">'+box+' fill="'+(picked?'#C9E4F8':'transparent')+'" stroke="'+(picked?'#3B78A8':'none')+'" opacity=".86"/>'+fill+'<g class="symbol">'+symbol(c,active,closed)+'</g>'+terminal+'</g>'+(labelCfg?txt(labelCfg.x,labelCfg.y,c.name,13,labelCfg.anchor):'')+'</g>';
 }).join('')+'<g id="placement" pointer-events="none"></g>'+'<g id="pendingWire" pointer-events="none"></g>'+(move?.box?'<rect x="'+move.box.x+'" y="'+move.box.y+'" width="'+move.box.w+'" height="'+move.box.h+'" fill="#C9E4F8" fill-opacity=".72" stroke="#3B78A8" stroke-dasharray="5 4" pointer-events="none"/>':'');
 renderPlacement();
 renderPending();
 refreshTools();
 $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;
 $('run').classList.toggle('running',running);
 $('run').innerHTML=running?'Остановить':'Симуляция';
 if($('stopSimulation'))$('stopSimulation').hidden=!running;
 const status=$('status');status.className=model?.fault?'fault':running?'live':'';
 status.innerHTML='<i></i> '+(model?.fault?'КЗ · '+esc(model.fault):model?.unstable?'Неустойчивое состояние':running?'Симуляция активна':'Редактирование');
 $('hint').textContent=adding?'Щёлкните для размещения · R — повернуть · Esc — отмена':pending?'Выберите вывод или провод · клик по полю — изгиб':mode==='node'?'Щёлкните по проводу, чтобы добавить узел':mode==='wire'?'Выберите начальный вывод или провод':'Пробел — нажать · R — повернуть';
 renderDocumentTabs();
}
function renderPending(){
 const layer=$('pendingWire');
 if(!layer)return;
 if(!pending||!cursor){layer.innerHTML='';return;}
 const d=plain(route(point(pending),cursor,bends));
 layer.innerHTML='<path d="'+d+'" style="fill:none;stroke:#2457db;stroke-width:2.5;stroke-dasharray:6 4"/><circle cx="'+cursor[0]+'" cy="'+cursor[1]+'" r="4.5" style="fill:#2457db"/>';
}
function renderPlacement(){
 const overlay=$('placement');
 if(!overlay)return;
 if(!adding||!cursor){overlay.innerHTML='';return;}
 const [x,y]=cursor;
 const terminals=ports(adding);
 const labelX=adding.r%180===0?Math.max(26,...terminals.map(pin=>Math.abs(pin[0])+13)):40;
 const pins=terminals.map(([px,py,label],i)=>'<circle class="terminal" cx="'+px+'" cy="'+py+'" r="3"/><g>'+terminalLabel(adding,px,py,label,i)+'</g>').join('');
 overlay.innerHTML='<g class="placementPreview" transform="translate('+x+' '+y+')"><g transform="rotate('+adding.r+')"><g class="symbol">'+symbol(adding,false,restClosed(adding))+'</g>'+pins+'</g>'+txt(labelX,4,adding.name,12,'start')+'</g>';
}
function potential(c,i){
 if(c.type==='dc')return 'DC '+tag(c)+' '+(i?'−':'+');
 return 'AC '+(c.type==='ac'?c.phase:ports(c)[i][2]);
}
function electrical(outputs){
 const parent=new Map(), active=new Set(), closed=new Set(), wire=new Map(), nets=new Map(), idleMains=new Set();
 function root(k){while(parent.get(k)!==k){parent.set(k,parent.get(parent.get(k)));k=parent.get(k);}return k;}
 function join(a,b){parent.set(root(a),root(b));}
 const p=(c,i)=>key([c.id,i]);
 for(const c of doc.parts)ports(c).forEach((_,i)=>parent.set(p(c,i),p(c,i)));
 for(const w of doc.wires)join(key(w.a),key(w.b));
 for(const c of doc.parts){
  const rt=runtime.get(c.id), enabled=outputs.has(tag(c)), t=c.type;
  if(t==='thermal'){
   if(rt?.manual)active.add(c.id);
   for(let i=0;i<c.poles;i++)join(p(c,i*2),p(c,i*2+1));
   continue;
  }
  if(t==='pass'||t==='change'){
   const state=t==='pass'?rt?.manual:enabled;
   join(p(c,0),p(c,state?2:1));
   if(state)active.add(c.id);
   continue;
  }
  const on=t==='breaker'?rt?.manual:['switch','start','latchNo'].includes(t)?rt?.manual:['stop','latchNc'].includes(t)?!rt?.manual:t==='power'||t==='no'?enabled:t==='nc'||t==='thermalNc'?!enabled:t==='thermalNo'?enabled:false;
  if(!on)continue;
  closed.add(c.id);
  for(let i=0;i<(multipole.includes(t)?c.poles:1);i++)join(p(c,i*2),p(c,i*2+1));
 }
 for(const c of doc.parts.filter(c=>sources.includes(c.type)))ports(c).forEach((_,i)=>{
  const r=root(p(c,i));
  if(c.type!=='dc'&&(doc.mains??230)===0){idleMains.add(r);return;}
  if(!nets.has(r))nets.set(r,new Set());
  nets.get(r).add(potential(c,i));
 });
 const conflicts=[...nets.values()].filter(n=>n.size>1);
 const read=(c,i)=>{const n=nets.get(root(p(c,i)));return n?.size===1?[...n][0]:null;};
 const terminalState=endpoint=>{
  const terminal=key(endpoint);
  if(!parent.has(terminal))return null;
  const net=root(terminal);
  return {net,potentials:[...(nets.get(net)??[])],idleAC:idleMains.has(net)};
 };
 for(const w of doc.wires){
  const n=nets.get(root(key(w.a)));
  if(n?.size>1)wire.set(w.id,'fault');
  else if(n?.size)wire.set(w.id,'live');
 }
 const powered=new Map(), voltages=new Map(), reversed=new Set();
 for(const c of doc.parts.filter(c=>loads.includes(c.type))){
  const a=read(c,0),b=read(c,1);
  const power=c.type==='motor'?new Set([a,b,read(c,2)]).size===3&&[a,b,read(c,2)].every(x=>/^AC L[123]$/.test(x)):compatible(a,b);
  if(power&&c.type==='motor'){
   const u=Number(a.slice(-1)),v=Number(b.slice(-1));
   if((v-u+3)%3===2)reversed.add(c.id);
  }
  const signal=c.type==='timer'&&!!a&&read(c,2)===a;
  if(c.type==='voltage'){
   const ac=power&&a.startsWith('AC ')&&b.startsWith('AC ');
   const mains=doc.mains??230;
   const measured=ac?(a==='AC N'||b==='AC N'?mains:mains*Math.sqrt(3)):0;
   voltages.set(c.id,Math.round(measured));
   if(ac&&measured>=c.minVoltage&&measured<=c.maxVoltage)powered.set(c.id,{signal:false});
   if(outputs.has(tag(c)))active.add(c.id);
   continue;
  }
  if(power)powered.set(c.id,{signal});
  if(power&&(!['timer','pulse'].includes(c.type)||outputs.has(tag(c))))active.add(c.id);
 }
 return {active,closed,wire,powered,voltages,reversed,terminalState,fault:conflicts.map(n=>[...n].map(v=>v.replace(/^AC /,'')).join(' ↔ ')).join(' · ')};
}
function compatible(a,b){
 if(!a||!b||a===b)return false;
 if(a.startsWith('AC ')&&b.startsWith('AC '))return true;
 return a.startsWith('DC ')&&b.startsWith('DC ')&&a.slice(0,-2)===b.slice(0,-2);
}
let relayOutputs=new Set(), lastVisual='';
function compute(now,quiet=false){
 const seen=new Set();
 let outputs=relayOutputs, state;
 for(let i=0;i<48;i++){
  const signature=[...outputs].sort().join('\x00');
  if(seen.has(signature)){state.unstable=true;break;}
  seen.add(signature);
  state=electrical(outputs);
  const next=new Set(doc.parts.filter(c=>c.type==='thermal'&&runtime.get(c.id)?.manual&&tag(c)).map(tag)), updates=[];
  for(const c of doc.parts.filter(c=>coils.includes(c.type))){
   const rt=runtime.get(c.id), p=state.powered.get(c.id);
   if(c.type==='pulse'){
    const latched=p&&!rt.lastPower?!rt.latched:!!rt.latched;
    if(latched&&tag(c))next.add(tag(c));
    updates.push([rt,{latched,lastPower:!!p}]);
   }else if(c.type==='timer'){
    const start=p&&(c.trigger==='power'||p.signal)?rt.since??now:null;
    const ms=now-start, pulse=1000*c.impulse,pause=1000*c.pause;
    const position=ms%(pulse+pause);
    const on=c.order==='pause'?position>=pause:position<pulse;
    if(start!==null&&on&&tag(c))next.add(tag(c));
    updates.push([rt,{since:start}]);
   }else if(p&&tag(c))next.add(tag(c));
  }
  if([...next].sort().join('\x00')===signature){
   for(const [rt,values] of updates)Object.assign(rt,values);
   relayOutputs=outputs;
   break;
  }
  outputs=next;
  if(i===47)state.unstable=true;
 }
 if(quiet)return state;
 if(running)logChanges(model,state,now);
 model=state;
 const visual=JSON.stringify([[...state.active],[...state.closed],[...state.wire],state.fault,state.unstable,[...state.voltages],[...state.reversed]]);
 if(visual!==lastVisual){lastVisual=visual;render();refreshDeviceStatus();}
 else if(mode==='meter')refreshMeter();
 const ring=!state.fault&&doc.parts.some(c=>c.type==='bell'&&state.active.has(c.id));
 bell(ring);
}
function bell(on){
 if(!audio||!!sound===on)return;
 if(!on){sound.forEach(node=>{node.stop();node.disconnect();});sound=null;return;}
 const source=audio.createOscillator(), mod=audio.createOscillator();
 const gain=audio.createGain(), depth=audio.createGain();
 source.type='triangle';source.frequency.value=790;mod.frequency.value=12;gain.gain.value=.045;depth.gain.value=.04;
 mod.connect(depth).connect(gain.gain);source.connect(gain).connect(audio.destination);source.start();mod.start();
 sound=[source,mod];
}
let timerHandle=0;
function run(){
 if(running){stop();return;}
 try{audio??=new AudioContext();audio.resume().catch(()=>{});}catch{}
 running=true;pending=null;bends=[];adding=null;lastVisual='';relayOutputs=new Set();
 runtime=new Map(doc.parts.map(c=>[c.id,{manual:!!c.initial}]));
 journalStart=performance.now();
 addEvent('Симуляция запущена',journalStart);
 setMode('select');compute(journalStart);
 timerHandle=setInterval(()=>compute(performance.now()),40);
}
function stop(){
 if(!running){render();return;}
 addEvent('Симуляция остановлена',performance.now());
 running=false;clearInterval(timerHandle);model=null;bell(false);render();properties();
}
function operate(pressed){
 if(!running)return;
 for(const id of selected){
  const c=get(id), rt=runtime.get(id);
  if(!c||!rt||!manual.includes(c.type))continue;
  const prior=rt.manual;
  if(momentary.includes(c.type))rt.manual=pressed;
  else if(pressed)rt.manual=!rt.manual;
  if(prior!==rt.manual&&c.type!=='thermal')addEvent(c.name+' · '+(momentary.includes(c.type)||buttonTypes.includes(c.type)?(rt.manual?'нажата':'отпущена'):(rt.manual?'положение 1':'положение 0')),performance.now());
 }
 compute(performance.now());
}
function toggleHold(){
 if(!running)return;
 for(const id of selected){
  const c=get(id), rt=runtime.get(id);
  if(!c||!rt||!manual.includes(c.type))continue;
  const prior=rt.manual;
  rt.manual=!rt.manual;
  if(prior!==rt.manual&&c.type!=='thermal')addEvent(c.name+' · '+(rt.manual?'зажата':'отпущена'),performance.now());
 }
 compute(performance.now());
 properties();
 render();
}
function coords(e){
 const p=new DOMPoint(e.clientX,e.clientY).matrixTransform(sheet.getScreenCTM().inverse());
 return [p.x,p.y];
}
const gridPoint=p=>p.map(n=>Math.max(20,snap(n)));
function setMode(value){
 mode=value;pending=null;bends=[];adding=null;
 if(value!=='meter')probes=[];
 ['select','wire','node','meter'].forEach(id=>$(id).classList.toggle('chosen',id===value));
 render();
}
function settings(c, prefix){
 let identityFields='', elecFields='', geomFields='';
 function input(name,label,value,type='text',extra=''){
  return '<label>'+label+'<input id="'+prefix+name+'" name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>';
 }
 function options(name,label,value,opts){
  return '<label>'+label+'<select id="'+prefix+name+'" name="'+name+'">'+opts.map(([v,t])=>'<option value="'+v+'" '+(String(value)===String(v)?'selected':'')+'>'+t+'</option>').join('')+'</select></label>';
 }
 if(c.type!=='junction'){
  if(c.type==='km'){
   const contactors=doc.parts.filter(p=>p.type==='power');
   if(contactors.length>0){
    const currentName=c.name||contactors[0].name;
    const opts=[
     ...contactors.map(p=>[p.name, 'Катушка контактора '+p.name]),
     ['KM'+(contactors.length+1), 'Новый контактор KM'+(contactors.length+1)]
    ];
    if(!opts.some(([v])=>v===currentName)) opts.unshift([currentName, 'Катушка '+currentName]);
    identityFields+=options('name', 'Привязка катушки', currentName, opts);
   }else{
    identityFields+=input('name', 'Обозначение катушки', c.name||'KM1', 'text', 'maxlength="24" required');
   }
  }else{
   identityFields+=input('name', 'Обозначение', c.name, 'text', 'maxlength="24" required');
  }
 }
 if(multipole.includes(c.type))identityFields+=options('poles','Полюса',c.poles,[1,2,3,4].map(n=>[n,n]));
 if(c.type==='ac')identityFields+=options('phase','Проводник',c.phase,['L1','L2','L3','N'].map(v=>[v,v]));

 if(c.type==='dc')elecFields+=input('voltage','Напряжение DC, В',c.voltage,'number','required min="1" max="1000"');
 if(['breaker','switch','pass','latchNo','latchNc'].includes(c.type))elecFields+=options('initial','Начальное положение',c.initial?1:0,[[1,c.type==='pass'?'11–14':buttonTypes.includes(c.type)?'Нажата':'Включён'],[0,c.type==='pass'?'11–12':buttonTypes.includes(c.type)?'Отпущена':'Выключен']]);
 if(c.type==='voltage'){
  elecFields+=input('minVoltage','Минимум, В',c.minVoltage,'number','required min="1" max="600"');
  elecFields+=input('maxVoltage','Максимум, В',c.maxVoltage,'number','required min="1" max="600"');
 }
 if(c.type==='timer'){
  elecFields+=input('impulse','Импульс, с',c.impulse,'number','required min="0.1" max="86400" step="0.1"');
  elecFields+=input('pause','Пауза, с',c.pause,'number','required min="0.1" max="86400" step="0.1"');
  elecFields+=options('trigger','Запуск цикла',c.trigger,[['power','По питанию A1/A2'],['signal','По входу S']]);
  elecFields+=options('order','Начать с',c.order,[['pulse','Импульса'],['pause','Паузы']]);
 }

 geomFields+=input('x','Координата X',c.x,'number','required');
 geomFields+=input('y','Координата Y',c.y,'number','required');
 geomFields+=options('r','Угол поворота',c.r,[[0,'0°'],[90,'90°'],[180,'180°'],[270,'270°']]);
 geomFields+=options('labelPos','Положение подписи',c.labelPos||'auto',[['auto','Автоматически'],['right','Справа'],['bottom','Снизу'],['left','Слева'],['top','Сверху']]);

 let html='';
 if(identityFields) html+='<details open class="prop-group"><summary>Идентификация и связи</summary><div class="prop-group-body">'+identityFields+'</div></details>';
 if(elecFields) html+='<details open class="prop-group"><summary>Электрические параметры</summary><div class="prop-group-body">'+elecFields+'</div></details>';
 html+='<details class="prop-group"><summary>Геометрия и отображение</summary><div class="prop-group-body">'+geomFields+'</div></details>';
 return '<div class="inspector-fields">'+html+'</div>';
}
function readSettings(container,c){
 for(const field of container.querySelectorAll('[name]')){
  if(!field.checkValidity()){field.reportValidity();return false;}
 }
 const min=container.querySelector('[name=minVoltage]'),max=container.querySelector('[name=maxVoltage]');
 if(min&&Number(min.value)>Number(max.value)){
  max.setCustomValidity('Максимум должен быть не ниже минимума');max.reportValidity();max.setCustomValidity('');return false;
 }
 for(const field of container.querySelectorAll('[name]')){
  if(field.name==='x'||field.name==='y'||field.name==='r'){
   c[field.name]=Number(field.value);
  } else if(field.name==='labelPos'){
   c[field.name]=field.value;
  } else if(field.name==='initial'){
   c[field.name]=field.value==='1';
  } else if(field.type==='number'||field.name==='poles'){
   c[field.name]=Number(field.value);
  } else {
   c[field.name]=field.value.trim();
  }
 }
 return true;
}
const dialog=$('dialog');
let dialogCallback=null;
function modal(title,body,action,callback){
 $('dialogTitle').textContent=title;$('dialogBody').innerHTML=body;
 $('dialogActions').innerHTML='<button value="cancel" formnovalidate>Закрыть</button>'+(action?'<button value="ok" class="primary">'+action+'</button>':'');
 dialogCallback=callback;dialog.showModal();
}
dialog.querySelector('form').addEventListener('submit',e=>{
 if(e.submitter?.value==='ok'&&dialogCallback?.()===false)e.preventDefault();
});
dialog.addEventListener('close',()=>{if(adding)sheet.focus({preventScroll:true});});
function configure(type,at){
 if(running||dialog.open)return;
 const c=defaultPart(type);
 modal(kindOf(type).label,settings(c,'config-')+devicePhoto(c),'Добавить',()=>{
  if(!readSettings($('dialogBody'),c))return false;
  setMode('select');selected.clear();
  adding=c;cursor=at?gridPoint(at):null;render();properties();
 });
}
function place(c,at){
 checkpoint();[c.x,c.y]=gridPoint(at);doc.parts.push(c);selected=new Set([c.id]);adding=null;commit();
}
const devicePhotos = {
 "pulse": ["EKF RIO-1", "https://ekfgroup.com/ru/catalog/products/impulsnoe-rele-rio-1-ekf-proxima", "pulse.webp"],
 "thermal": [
  "EKF РТЭ-1310",
  "https://ekfgroup.com/ru/catalog/products/rele-teplovoe-rte-1310-4-6a-ekf-proxima",
  "thermal.webp"
 ],
 "voltage": [
  "EKF RV-5A",
  "https://ekfgroup.com/ru/catalog/products/rele-napryazheniya-parall-podkl-rv-5a-ekf-proxima",
  "voltage.webp"
 ],
 "latch": [
  "EKF SB-35",
  "https://ekfgroup.com/ru/catalog/products/knopka-vypirayushhaya-sb-35-s-fiksaciej-1no-1nc-sinyaya-ip65-ekf",
  "latch.webp"
 ],
 "button": [
  "EKF SB-21",
  "https://ekfgroup.com/ru/catalog/products/knopka-sb-21-ploskaya-bez-fiksacii-1no-1ns-sinyaya-ip65-ekf",
  "button.webp"
 ],
 "contactor": [
  "EKF КМЭ 9 А",
  "https://ekfgroup.com/ru/catalog/products/kontaktor-kme-malogabaritnyj-9a-400v-1no-ekf-basic",
  "contactor.webp"
 ],
 "timer": [
  "EKF RT-10",
  "https://ekfgroup.com/ru/catalog/products/rele-vremeni-10-ustanavl-funkc-rt-10-ekf-proxima",
  "timer.webp"
 ],
 "relay": [
  "EKF РП 25/4",
  "https://ekfgroup.com/ru/catalog/products/rele-promezhutochnoe-rp-25-4-10a-24v-as-ekf-proxima",
  "relay.webp"
 ],
 "breaker": [
  "EKF ВА 47-63",
  "https://ekfgroup.com/ru/catalog/products/avtomaticheskij-vyklyuchatel-3p-16a-c-4-5ka-va-47-63-ekf-proxima",
  "breaker.webp"
 ],
 "dc": [
  "EKF DR-60W-24",
  "https://ekfgroup.com/ru/catalog/products/blok-pitaniya-24v-dr-60w-24-ekf-proxima",
  "dc.webp"
 ],
 "lamp": [
  "EKF AD16-22HS",
  "https://ekfgroup.com/ru/catalog/products/matrica-svetodiodnaya-ad16-22hs-belaya-24v-ac-dc-ip65-ekfproxima",
  "lamp.webp"
 ],
 "bell": [
  "EKF ЗД-47",
  "https://ekfgroup.com/ru/catalog/products/zvonok-zd-47-ekf-proxima",
  "bell.webp"
 ],
 "pass": [
  "EKF Минск ERV10-025-10",
  "https://ekfgroup.com/ru/catalog/products/minsk-vyklyuchatel-1-klavishnyj-sp-pro-odnoj-10a-belyj-ekf-basic",
  "pass.webp"
 ],
 "switch": [
  "EKF Минск ERV10-021-10",
  "https://ekfgroup.com/ru/catalog/products/minsk-vyklyuchatel-1-klavishnyj-sp-10a-belyj-ekf-basic",
  "switch.webp"
 ],
 "motor": [
  "Трёхфазный двигатель",
  "https://commons.wikimedia.org/wiki/File:Three_Phase_Induction_Motor.jpg",
  "motor.jpg"
 ]
};
const photoAlias = {power:'contactor',km:'contactor',coil:'relay',no:'relay',nc:'relay',change:'relay',start:'button',stop:'button',latchNo:'latch',latchNc:'latch',thermalNc:'thermal'};
function devicePhoto(c){
 const linked=['no','nc','change'].includes(c.type)
  ? doc.parts.find(part=>tag(part)===tag(c)&&[...coils,'thermal','power'].includes(part.type))
  : null;
 const type=linked?.type??c.type;
 const photo=devicePhotos[photoAlias[type]??type];
 if(!photo)return '';
 const [name,url,file]=photo;
 const attribution=type==='motor'?'<br>KishanMalaviyaatCHETAK ELECTRICALS · <a target="_blank" rel="noopener" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>':'';
 const image='<img src="photos/'+file+'" alt="'+esc(name)+'">';
 return '<figure class="devicePhoto"><button type="button" class="photoThumb" aria-label="Увеличить фото '+esc(name)+'" aria-haspopup="dialog">'+image+'</button><div class="photoHover" popover="manual" aria-hidden="true">'+image+'</div><figcaption>Пример реального аппарата<br><a target="_blank" rel="noopener" href="'+url+'">'+esc(name)+'</a>'+attribution+'</figcaption></figure>';
}
const photoViewer=$('photoViewer');
function showPhotoPreview(button){
 if(photoViewer.open||!matchMedia('(hover: hover)').matches)return;
 const preview=button.nextElementSibling;
 if(typeof preview.showPopover!=='function'||preview.matches(':popover-open'))return;
 preview.showPopover();
 const rect=button.getBoundingClientRect();
 const {offsetWidth:width,offsetHeight:height}=preview;
 const gap=10;
 let x=rect.right+gap;
 if(x+width+gap>innerWidth)x=rect.left-width-gap;
 let y=rect.top;
 if(x<gap){
  x=Math.min(rect.left,innerWidth-width-gap);
  y=rect.top-height-gap;
  if(y<gap)y=rect.bottom+gap;
 }
 preview.style.left=Math.max(gap,x)+'px';
 preview.style.top=Math.max(gap,Math.min(y,innerHeight-height-gap))+'px';
}
function hidePhotoPreview(button){
 const preview=button?.nextElementSibling;
 if(typeof preview?.hidePopover==='function'&&preview.matches(':popover-open'))preview.hidePopover();
}
for(const container of [$('props'),$('dialogBody')]){
 container.addEventListener('pointerover',e=>{
  const button=e.target.closest('.photoThumb');
  if(button&&e.pointerType!=='touch'&&!button.contains(e.relatedTarget))showPhotoPreview(button);
 });
 container.addEventListener('pointerout',e=>{
  const button=e.target.closest('.photoThumb');
  if(button&&!button.contains(e.relatedTarget))hidePhotoPreview(button);
 });
 container.addEventListener('click',e=>{
  const button=e.target.closest('.photoThumb');
  if(!button)return;
  hidePhotoPreview(button);
  const image=button.querySelector('img');
  $('photoTitle').textContent=image.alt;
  $('fullPhoto').alt=image.alt;
  $('fullPhoto').src=image.src;
  photoViewer.showModal();
 });
}
dialog.addEventListener('close',()=>hidePhotoPreview($('dialogBody').querySelector('.photoThumb')));
photoViewer.addEventListener('click',e=>{if(e.target===photoViewer)photoViewer.close();});
function restClosed(c){
 if(c.type==='latchNc')return !c.initial;
 return normallyClosed.includes(c.type)||(['breaker','switch','latchNo'].includes(c.type)&&c.initial);
}
function refreshDeviceStatus(){
 const el=$('deviceStatus'), c=selected.size===1?get([...selected][0]):null;
 if(!el||!c||!running)return;
 if(c.type==='voltage')el.textContent=(model?.voltages.get(c.id)??0)+' В · '+(model?.active.has(c.id)?'В допустимом диапазоне':'Реле отпущено');
 if(c.type==='thermal'){
  const tripped=runtime.get(c.id)?.manual;
  el.textContent=tripped?'Сработало · 95–96 разомкнут':'Готово · 95–96 замкнут';
  if($('operate'))$('operate').textContent=tripped?'Сбросить':'Тест / отключить';
 }
}
function properties(){
 const panel=$('props'), c=selected.size===1?get([...selected][0]):null;
 panel.hidden=!c||c.type==='junction'||!!adding;
 if(panel.hidden)return;
 panel.innerHTML='<div class="inspector-head"><strong>'+kindOf(c.type).label+' · '+esc(c.name)+'</strong></div>'+
  (running?(manual.includes(c.type)?'<div class="inspector-operate"><button id="operate" class="primary">'+(c.type==='thermal'?'Тест / отключить':'Нажать')+'</button>'+(momentary.includes(c.type)?'<button id="holdOperate" class="secondary">'+(runtime.get(c.id)?.manual?'Отпустить':'Зажать')+'</button>':''):''):settings(c,'prop-'))+
  (running&&['voltage','thermal'].includes(c.type)?'<div id="deviceStatus"></div>':'')+
  devicePhoto(c)+
  '<div class="inspector-actions"><button id="propRotate" title="Повернуть (R)">Повернуть</button><button id="propDuplicate" title="Дублировать">Копировать</button><button id="propDelete" title="Удалить (Del)">Удалить</button><button id="propCenter" title="Центрировать">Центр</button></div>';

 refreshDeviceStatus();
 if($('hideProps'))$('hideProps').onclick=()=>{hidePhotoPreview(panel.querySelector('.photoThumb'));panel.hidden=true;};
 $('propRotate').onclick=()=>rotate();
 $('propDuplicate').onclick=()=>{copySelection(false);pasteSelection();};
 $('propDelete').onclick=()=>remove();
 $('propCenter').onclick=()=>{if(c){autoFit=false;zoom=1;surface.scrollTo(Math.max(0,c.x-surface.clientWidth/2),Math.max(0,c.y-surface.clientHeight/2));render();}};

 if(running&&$('operate')){
  const b=$('operate');b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);operate(true);};
  b.onpointerup=b.onpointercancel=()=>operate(false);
  b.onclick=e=>{if(!e.detail){operate(true);setTimeout(()=>operate(false),150);}};
 }
 if(running&&$('holdOperate')){
  $('holdOperate').onclick=()=>toggleHold();
 }
 panel.onchange=()=>{
  const next={...c};
  if(!readSettings(panel,next))return;
  checkpoint();Object.assign(c,next);
  syncContactorLinks();
  doc.wires=doc.wires.filter(w=>[w.a,w.b].every(([id,i])=>id!==c.id||i<ports(c).length));
  commit();
 };
}
function catalog(){
 const query=$('search').value.toLowerCase().trim();
 const customGroup=['Пользовательские УГО',Object.entries(customSymbols).map(([id,d])=>[customType(id),d.name||'Без названия',d.prefix||'UGO'])];
 $('catalog').innerHTML=[...groups,customGroup].map(([name,list])=>{
  const filtered=list.filter(([type,label])=>label.toLowerCase().includes(query)||(!query)||type.includes(query));
  return filtered.length?'<details open><summary>'+name+' <small>'+filtered.length+'</small></summary><div class="cards">'+filtered.map(([t,label])=>'<button draggable="true" class="card" data-type="'+t+'"><svg viewBox="-65 -36 130 72" aria-hidden="true"><g class="symbol" style="stroke-width:3">'+symbol(defaultPart(t,{poles:t==='power'?2:1}),false,normallyClosed.includes(t))+'</g></svg><span>'+label+'</span></button>').join('')+'</div></details>':'';
 }).join('')||'<p>Компоненты не найдены</p>';
 $('catalog').querySelectorAll('.card').forEach(b=>{
  b.onclick=()=>configure(b.dataset.type);
  b.ondragstart=e=>e.dataTransfer.setData('text/plain',b.dataset.type);
 });
}

function setAppStatus(message){
 if(typeof showFileStatus==='function')showFileStatus(message);
 else if($('saved'))$('saved').textContent=message;
}

$('search').oninput=catalog;
if($('customSymbol'))$('customSymbol').onclick=()=>openCustomEditor();
if($('toggleProps'))$('toggleProps').onclick=()=>{
 const panel=$('props');
 if(panel.hidden&&selected.size===1){properties();panel.hidden=false;}
 else panel.hidden=true;
};
sheet.ondragover=e=>{if(!running)e.preventDefault();};
sheet.ondrop=e=>{e.preventDefault();const type=e.dataTransfer.getData('text/plain');if(Object.hasOwn(kinds,type)&&type!=='junction')configure(type,coords(e));};
function tap(endpoint){
 if(!pending){pending=endpoint;bends=[];render();return;}
 if(key(endpoint)!==key(pending)&&!doc.wires.some(w=>(key(w.a)===key(pending)&&key(w.b)===key(endpoint))||(key(w.b)===key(pending)&&key(w.a)===key(endpoint)))){
  checkpoint();doc.wires.push({id:uid(),a:pending,b:endpoint,bends:[...bends]});save();
 }
 pending=null;bends=[];render();
}
function split(id,at){
 const w=doc.wires.find(w=>w.id===id), pts=route(point(w.a),point(w.b),w.bends);
 let nearest=null,index=0,distance=Infinity;
 for(const [i,[a,b]] of segments(pts).entries()){
  const xy=at.map((v,j)=>Math.min(Math.max(Math.min(a[j],b[j]),snap(v)),Math.max(a[j],b[j])));
  const d=Math.hypot(at[0]-xy[0],at[1]-xy[1]);
  if(d<distance){nearest=xy;index=i;distance=d;}
 }
 if(!nearest)return null;
 if(nearest.every((v,i)=>v===pts[0][i]))return w.a;
 if(nearest.every((v,i)=>v===pts.at(-1)[i]))return w.b;
 checkpoint();
 const n=defaultPart('junction',{x:nearest[0],y:nearest[1]});doc.parts.push(n);
 const ep=[n.id,0], b=w.b;w.b=ep;w.bends=pts.slice(1,index+1);
 doc.wires.push({id:uid(),a:ep,b,bends:pts.slice(index+1,-1)});save();
 return ep;
}
sheet.addEventListener('pointerdown',e=>{
 if(e.button===1){e.preventDefault();pan={x:e.clientX,y:e.clientY,left:surface.scrollLeft,top:surface.scrollTop};surface.classList.add('panning');sheet.setPointerCapture(e.pointerId);return;}
 if(e.button!==0)return;
 sheet.focus({preventScroll:true});
 const at=coords(e);
 if(e.target.dataset.divider&&!adding&&!pending&&mode==='select'){
  beginDivider(e,sheet);
  return;
 }
 const part=e.target.closest('[data-part]')?.dataset.part,w=e.target.closest('[data-wire]')?.dataset.wire,image=e.target.closest('[data-image]')?.dataset.image,link=e.target.closest('[data-link]')?.dataset.link;
 const pinTarget=e.target.closest?.('[data-pin]'),pin=pinTarget?.getAttribute('data-pin');
 const pinPart=pinTarget?.closest('[data-part]')?.dataset.part||part;
 if(mode==='meter'){if(part&&pin!==undefined)probePin([part,+pin]);return;}
 if(adding){place(adding,at);return;}
 if(!running&&(mode==='select'||mode==='wire')&&pin!==undefined&&pinPart){
  if(pending)tap([pinPart,+pin]);
  else{
   mode='wire';
   pending=[pinPart,+pin];
   bends=[];
   cursor=gridPoint(at);
   ['select','wire','node','meter'].forEach(id=>$(id).classList.toggle('chosen',id==='wire'));
   render();
  }
  return;
 }
 if(!running&&(mode==='wire'||mode==='node'||pending)){
  if(w){const ep=split(w,at);if(ep&&mode!=='node')tap(ep);else render();}
  else if(mode==='node'){place(defaultPart('junction'),at);selected.clear();render();properties();}
  else if(pending){bends.push(gridPoint(at));render();}
  return;
 }
 if(part||w||image||link){
  const id=part||w||image||link;
  if(e.shiftKey&&selected.has(id))selected.delete(id);
  else if(e.shiftKey||!selected.has(id)){
   if(!e.shiftKey)selected.clear();selected.add(id);
  }
  if(part&&!running&&selected.has(id))move={start:at,initial:doc.parts.filter(c=>selected.has(c.id)).map(c=>[c,c.x,c.y]),wireInitial:doc.wires.filter(w=>selected.has(w.id)||(selected.has(w.a[0])&&selected.has(w.b[0]))).map(w=>[w,w.bends]),dragged:false};
  render();properties();
 }else{
  if(!e.shiftKey)selected.clear();
  if(!running&&mode==='select')move={start:at,box:{x:at[0],y:at[1],w:0,h:0},prior:new Set(selected)};
  render();properties();
 }
 if(move||pan)sheet.setPointerCapture(e.pointerId);
});
sheet.addEventListener('pointermove',e=>{
 if(!move&&!pan&&!pending&&!adding&&!dividerDrag)return;
 const at=coords(e);cursor=gridPoint(at);
 if(dividerDrag){dragDivider(e);return;}
 if(pan){e.preventDefault();surface.scrollLeft=pan.left-(e.clientX-pan.x);surface.scrollTop=pan.top-(e.clientY-pan.y);return;}
 if(adding){renderPlacement();return;}
 if(pending&&!move){renderPending();return;}
 if(move){
  const [x,y]=move.start,dx=at[0]-x,dy=at[1]-y;
  if(move.box){
   const box=move.box={x:Math.min(x,at[0]),y:Math.min(y,at[1]),w:Math.abs(dx),h:Math.abs(dy)};
   const inside=p=>p[0]>=box.x&&p[0]<=box.x+box.w&&p[1]>=box.y&&p[1]<=box.y+box.h;
   selected=new Set([...move.prior,...doc.parts.filter(c=>inside([c.x,c.y])).map(c=>c.id),...(doc.images||[]).filter(image=>inside([image.x,image.y])).map(image=>image.id),...(doc.links||[]).filter(link=>inside([link.x,link.y])).map(link=>link.id),...doc.wires.filter(w=>route(point(w.a),point(w.b),w.bends).every(inside)).map(w=>w.id)]);
  }else if(move.dragged||Math.hypot(dx,dy)>5){
   if(!move.dragged){checkpoint();move.dragged=true;}
   const sx=Math.max(snap(dx),20-Math.min(...move.initial.map(([,x0])=>x0)));
   const sy=Math.max(snap(dy),40-Math.min(...move.initial.map(([,x0,y0])=>y0)));
   for(const [c,x0,y0] of move.initial){c.x=x0+sx;c.y=y0+sy;}
   for(const [w,original] of move.wireInitial)w.bends=original.map(([a,b])=>[a+sx,b+sy]);
  }
 }
 render();
});
sheet.addEventListener('dblclick',e=>{
 if(running){
  const part=e.target.closest?.('[data-part]')?.dataset.part;
  if(part){
   const c=get(part);
   if(c&&manual.includes(c.type)){
    selected.clear();selected.add(part);
    const rt=runtime.get(part);
    if(rt){
     rt.manual=!rt.manual;
     addEvent(c.name+' · '+(rt.manual?'зажата':'отпущена'),performance.now());
     compute(performance.now());
     render();properties();
    }
   }
  }
  return;
 }
 if(adding||pending)return;
 const wire=e.target.closest?.('[data-wire]')?.dataset.wire;
 if(!wire)return;
 e.preventDefault();
 const endpoint=split(wire,coords(e));
 if(endpoint){selected.clear();selected.add(endpoint[0]);setMode('select');save();render();properties();}
});
function finishMove(){
 finishDivider();
 if(pan){pan=null;surface.classList.remove('panning');render();properties();return;}
 if(!move)return;
 if(move.dragged)save();
 move=null;render();properties();
}
sheet.onpointerup=sheet.onpointercancel=finishMove;
function rotate(){
 if(adding){adding.r=(adding.r+90)%360;renderPlacement();return;}
 if(running||!doc.parts.some(c=>selected.has(c.id)))return;
 checkpoint();for(const c of doc.parts)if(selected.has(c.id))c.r=(c.r+90)%360;
 commit();
}
function remove(){
 if(running||!selected.size)return;
 checkpoint();doc.parts=doc.parts.filter(c=>!selected.has(c.id));doc.wires=doc.wires.filter(w=>!selected.has(w.id)&&!selected.has(w.a[0])&&!selected.has(w.b[0]));doc.images=(doc.images||[]).filter(image=>!selected.has(image.id));doc.links=(doc.links||[]).filter(link=>!selected.has(link.id));
 selected.clear();setMode('select');commit();
}
let clipboard=null;
function copySelection(cut){
 if(running)return;
 const parts=doc.parts.filter(c=>selected.has(c.id));
 if(!parts.length)return;
 const ids=new Set(parts.map(c=>c.id));
 clipboard=structuredClone({parts,wires:doc.wires.filter(w=>ids.has(w.a[0])&&ids.has(w.b[0])),count:0});
 if(cut)remove();
}
function pasteSelection(){
 if(!clipboard||running)return;
 const offset=30*(++clipboard.count);
 const {parts,wires}=structuredClone(clipboard);
 const ids=new Map();
 checkpoint();
 for(const c of parts){
  const id=uid();ids.set(c.id,id);c.id=id;c.x+=offset;c.y+=offset;
 }
 for(const w of wires){
  w.id=uid();w.a[0]=ids.get(w.a[0]);w.b[0]=ids.get(w.b[0]);
  w.bends=w.bends.map(([x,y])=>[x+offset,y+offset]);
 }
 doc.parts.push(...parts);doc.wires.push(...wires);
 selected=new Set(ids.values());setMode('select');commit();
}
const boardKey=e=>!dialog.open&&!photoViewer.open&&!$('settingsDialog')?.open&&!e.target.closest?.('input, select, textarea, button, summary');
let spaceHeld=false;
window.addEventListener('keydown',e=>{
 if(adding&&!dialog.open&&!photoViewer.open&&e.code==='KeyR'&&!e.ctrlKey&&!e.metaKey&&!e.target.closest?.('input,textarea,select')){
  e.preventDefault();if(!e.repeat)rotate();return;
 }
 if((e.ctrlKey||e.metaKey)&&!e.altKey){
  if(e.code==='KeyS'){
   e.preventDefault();
   if(e.shiftKey) saveAsDocument(); else saveDocument();
   return;
  }
  if(e.code==='KeyO'){
   e.preventDefault();
   $('import').click();
   return;
  }
  if(e.code==='KeyN'){
   e.preventDefault();
   $('new').click();
   return;
  }
  if(e.code==='KeyW'){
   e.preventDefault();
   closeDocumentTab(activeDocumentId);
   return;
  }
  if(e.code==='KeyF'){
   e.preventDefault();
   searchComponent();
   return;
  }
 }
 if(!boardKey(e))return;
 if(!running&&(e.ctrlKey||e.metaKey)&&!e.altKey&&['KeyC','KeyX','KeyV'].includes(e.code)){
  e.preventDefault();if(e.repeat)return;
  if(e.code==='KeyV')pasteSelection();else copySelection(e.code==='KeyX');
  return;
 }
 if(e.code==='Space'&&running&&selected.size){
  e.preventDefault();if(!e.repeat){spaceHeld=true;operate(true);}return;
 }
 if(e.code==='KeyR'&&!e.ctrlKey&&!e.metaKey){e.preventDefault();rotate();}
 if(e.key==='Delete'||e.key==='Backspace'){e.preventDefault();remove();}
 if(e.key==='Escape'){setMode('select');selected.clear();render();properties();}
 if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'){e.preventDefault();if(e.shiftKey)restore(redo,undo);else restore(undo,redo);}
 if((e.ctrlKey||e.metaKey)&&e.code==='KeyY'){e.preventDefault();restore(redo,undo);}
});
function release(){
 if(!spaceHeld)return;
 spaceHeld=false;
 for(const c of doc.parts){
  const rt=runtime.get(c.id);
  if(!momentary.includes(c.type)||!rt?.manual)continue;
  rt.manual=false;
  if(running)addEvent(c.name+' · отпущена',performance.now());
 }
 if(running)compute(performance.now());
}
window.addEventListener('keyup',e=>{if(e.code==='Space')release();});
window.addEventListener('blur',release);
function replace(next){
 stop();checkpoint();doc=next;tabFile=null;selected.clear();zoom=1;autoFit=true;setMode('select');commit();
}
function validate(raw){
 if(!raw||typeof raw!=='object')return null;
 if(!Array.isArray(raw.parts)||!Array.isArray(raw.wires))return null;
 if(raw.parts.length>2000||raw.wires.length>5000)return null;

 importCustomLibrary(raw);

 const validId=id=>typeof id==='string'&&/^[\w-]{1,60}$/.test(id);
 const usable=n=>typeof n==='number'&&Number.isFinite(n)&&Math.abs(n)<=100000;

 raw.title=typeof raw.title==='string'?raw.title:'Без названия';
 if(raw.mains!==undefined)raw.mains=Math.max(0,Math.min(300,Number(raw.mains)||230));
 if(raw.divider!==undefined)raw.divider=Math.max(90,Math.min(100000,Number(raw.divider)||400));

 const ids=new Map();
 for(const c of raw.parts){
  if(!c||typeof c!=='object')return null;
  if(!c.type||!(Object.hasOwn(kinds,c.type)||isCustomType(c.type)))return null;
  if(!c.id||!validId(c.id))c.id=uid();
  c.name=typeof c.name==='string'?c.name.slice(0,40):'';
  c.x=usable(c.x)?Math.round(c.x):100;
  c.y=usable(c.y)?Math.round(c.y):100;
  c.r=[0,90,180,270].includes(c.r)?c.r:0;
  c.poles=[1,2,3,4].includes(c.poles)?c.poles:1;
  c.phase=['L1','L2','L3','N'].includes(c.phase)?c.phase:'L1';
  c.impulse=(typeof c.impulse==='number'&&c.impulse>0)?c.impulse:2;
  c.pause=(typeof c.pause==='number'&&c.pause>0)?c.pause:2;

  if(c.type==='voltage'){
   c.minVoltage=Number.isFinite(c.minVoltage)?c.minVoltage:190;
   c.maxVoltage=Number.isFinite(c.maxVoltage)?c.maxVoltage:250;
  }

  ids.set(c.id,ports(c).length);
 }

 const validEnd=p=>Array.isArray(p)&&p.length===2&&ids.has(p[0])&&Number.isInteger(p[1])&&p[1]>=0&&p[1]<ids.get(p[0]);
 const validWires=[];
 for(const w of raw.wires){
  if(!w||typeof w!=='object')continue;
  if(!w.id||!validId(w.id))w.id=uid();
  if(!validEnd(w.a)||!validEnd(w.b))continue;
  if(!Array.isArray(w.bends))w.bends=[];
  w.bends=w.bends.filter(p=>Array.isArray(p)&&p.length===2&&p.every(usable));
  validWires.push(w);
 }
 raw.wires=validWires;
 const num=(v,d)=>usable(v)?v:d;
 if(raw.images!==undefined)raw.images=(Array.isArray(raw.images)?raw.images:[]).filter(i=>i&&validId(i.id)&&/^data:image\//.test(i.src)).map(i=>({...i,x:num(i.x,220),y:num(i.y,140),width:num(i.width,180),height:num(i.height,120)}));
 if(raw.links!==undefined)raw.links=(Array.isArray(raw.links)?raw.links:[]).filter(l=>l&&validId(l.id)&&/^https?:\/\//i.test(l.url)).map(l=>({...l,label:String(l.label||l.url),x:num(l.x,220),y:num(l.y,290)}));
 return raw;
}
sheet.onpointerleave=()=>{if(adding){cursor=null;renderPlacement();}};
$('mains').addEventListener('input',()=>{
 doc.mains=Number($('mains').value);save();
 if(running){addEvent('Сеть · '+doc.mains+' В',performance.now(),'mains');compute(performance.now());}
 render();
});

$('new').onclick=()=>modal('Новая схема','<p>Создать отдельное окно схемы?</p>','Создать',()=>openDocumentTab({title:'Без названия',parts:[],wires:[]},'Без названия'));
$('example').onclick=()=>modal('Пуск двигателя','<p>Открыть учебную схему с автоматом, контактором, кнопками «Пуск» и «Стоп» и цепью самоподхвата?</p>','Открыть',()=>openDocumentTab(example(),'Пуск двигателя с самоподхватом'));
$('help').onclick=()=>modal('Как работать со схемой','<p>Выберите компонент в библиотеке слева, задайте параметры и щёлкните по листу. Для соединения щёлкайте по выводам. Щелчок по листу задаёт изгиб, щелчок по проводу создаёт узел.</p><p>Выделяйте рамкой или с Shift. R поворачивает аппарат и до установки. Ctrl+C копирует выделение, Ctrl+X вырезает, Ctrl+V вставляет копию со смещением. Delete удаляет, Ctrl+Z отменяет правку. В «Практикуме» доступны задания, прогнозы и упражнения по клеммам. В режиме «Мультиметр» нажмите на два вывода, чтобы измерить напряжение. «Журнал» показывает переключения и состояния нагрузки.</p><p>Для проверки примера запустите симуляцию, выделите SB2 и нажмите Пробел. Выделите SB1 и нажмите Пробел для остановки двигателя.</p><p>Зелёный показывает подключение к потенциалу источника, красный — соединение несовместимых потенциалов. Симулятор использует дискретную модель. Ползунок задаёт общее фазное напряжение AC. Реле напряжения измеряет AC между A1 и A2 и сразу переключает одноимённые контакты по уставкам. Для испытания теплового реле включите одноимённый контакт 95–96 в цепь катушки контактора. Пробел на тепловом реле вызывает срабатывание и сброс. Ток и нагрев не рассчитываются. В режиме запуска по S вход замыкают на потенциал A1, снятие сигнала сбрасывает цикл.</p><p><a target="_blank" rel="noopener" href="https://meganorm.ru/Data2/1/4294849/4294849486.htm">ГОСТ 2.755-87</a> · <a target="_blank" rel="noopener" href="https://www.elec.ru/files/2008/05/12/gost_2_756-76.pdf">ГОСТ 2.756-76</a> · <a target="_blank" rel="noopener" href="https://kgeu.ru/upload/iblock/0f9/23karukb04ytf709vdnbsutzythx3z97/MU-k-kursovoy-rabote_PAS-_Gilfanov.pdf">Таблица УГО КГЭУ</a> · <a target="_blank" rel="noopener" href="https://dn.ru/storage/certificates/ekf/rele/rele-pasport-rt-10.pdf">Паспорт EKF RT-10</a></p>');
 $('run').onclick=()=>{if(running)stop();else run();$('run').blur();properties();};
$('stopSimulation')?.addEventListener('click',()=>{stop();$('stopSimulation').blur();});
$('undo').onclick=()=>restore(undo,redo);
$('redo').onclick=()=>restore(redo,undo);
$('rotate').onclick=rotate;
$('remove').onclick=remove;
for(const id of ['select','wire','node'])$(id).onclick=()=>{if(!running||id==='select')setMode(id);$(id).blur();};
function changeZoom(factor, event){
 const next=Math.min(3,Math.max(.35,zoom*factor));
 if(next===zoom)return;
 const anchor=event?new DOMPoint(...coords(event)):null;
 autoFit=false;zoom=next;render();
 if(anchor){
  const after=anchor.matrixTransform(sheet.getScreenCTM());
  surface.scrollLeft+=after.x-event.clientX;
  surface.scrollTop+=after.y-event.clientY;
 }
}
surface.addEventListener('wheel',event=>{
 if(!event.deltaY)return;
 event.preventDefault();
 const pixels=event.deltaY*(event.deltaMode===1?16:event.deltaMode===2?surface.clientHeight:1);
 changeZoom(Math.pow(1.2,-Math.max(-1,Math.min(1,pixels/100))),event);
},{passive:false});
$('minus').onclick=()=>changeZoom(1/1.2);
$('plus').onclick=()=>changeZoom(1.2);
$('fit').onclick=()=>{zoom=1;autoFit=true;surface.scrollTo(0,0);render();};
if($('saveScheme')) $('saveScheme').onclick = saveDocument;
if($('saveSchemeAs')) $('saveSchemeAs').onclick = saveAsDocument;
$('export').onclick=()=>{
 exportScheme();
};
function downloadData(data,name,type){const url=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=url;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
function exportScheme(){downloadData(JSON.stringify({...doc,customSymbols},null,2),(doc.title||'Схема')+'.suai','application/json');}
function buildSvg(){
 const picked=selected;selected=new Set();render();
 const boxes=[...sheet.querySelectorAll('[data-wire],[data-part],[data-image],[data-link]')].map(el=>el.getBoundingClientRect());
 let x=0,y=0,w=800,h=600;
 if(boxes.length){
  const [x1,y1]=coords({clientX:Math.min(...boxes.map(b=>b.left)),clientY:Math.min(...boxes.map(b=>b.top))});
  const [x2,y2]=coords({clientX:Math.max(...boxes.map(b=>b.right)),clientY:Math.max(...boxes.map(b=>b.bottom))});
  x=Math.floor(x1-30);y=Math.floor(y1-30);w=Math.ceil(x2-x1+60);h=Math.ceil(y2-y1+60);
 }
 const source=sheet.cloneNode(true);
 selected=picked;render();
 source.querySelectorAll('#placement,#pendingWire,.wireHit,defs,rect[fill="url(#grid)"]').forEach(el=>el.remove());
 source.setAttribute('xmlns','http://www.w3.org/2000/svg');
 source.setAttribute('width',w);source.setAttribute('height',h);
 source.setAttribute('viewBox',x+' '+y+' '+w+' '+h);
 const style=document.createElementNS('http://www.w3.org/2000/svg','style');
 style.textContent='.wire,.symbol{fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round}.terminal{fill:#fff;stroke:#667b9e;stroke-width:1.25}.symbolText{stroke:none;fill:currentColor;font-family:sans-serif}';
 source.prepend(style);
 return {xml:new XMLSerializer().serializeToString(source),w,h};
}
function exportPng(){
 const {xml,w,h}=buildSvg();
 const img=new Image();
 img.onload=()=>{
  const scale=Math.min(2,8000/Math.max(w,h));
  const canvas=document.createElement('canvas');
  canvas.width=Math.ceil(w*scale);canvas.height=Math.ceil(h*scale);
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.drawImage(img,0,0,canvas.width,canvas.height);
  canvas.toBlob(png=>{if(png)downloadData(png,(doc.title||'Схема')+'.png','image/png');},'image/png');
 };
 img.onerror=()=>modal('Экспорт не выполнен','<p>Не удалось построить изображение.</p>');
 img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(xml);
}
$('import').onclick=openFile;
$('file').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{if(file.size>20000000)throw Error();const next=validate(JSON.parse(await file.text()));if(!next)throw Error();openDocumentTab(next,file.name.replace(/\.(suai|relelab|json)$/i,'')||next.title);}
 catch{modal('Файл схемы не открыт','<p>Выберите корректный файл схемы РелеЛаб (.json или .relelab).</p>');}
};
function saveDocument(){return writeDocument(false);}
function saveAsDocument(){return writeDocument(true);}
const baseName=name=>String(name).replace(/\.(suai|relelab|json)$/i,'');
async function desktopApi(action,body){
 const response=await fetch('api/'+action,{method:'POST',headers:{'X-ReleLab':'desktop'},body:body?JSON.stringify(body):undefined});
 if(!response.ok)throw new Error('HTTP '+response.status);
 const result=await response.json();
 if(result.error)throw new Error(result.error);
 return result;
}
let writing=false;
async function writeDocument(asNew){
 save();
 if(!isDesktop){
  const finish=name=>{
   doc.title=name;save();
   const item=documents.find(d=>d.id===activeDocumentId);
   item.saved=JSON.stringify(doc);persistSession();
   exportScheme();recordRecent(name);renderDocumentTabs();setAppStatus('Файл скачан: '+name+'.suai');
  };
  if(!asNew){finish(doc.title||'Без названия');return;}
  modal('Сохранить как','<label class="save-name-field">Имя схемы<input id="saveName" value="'+esc(doc.title||'Без названия')+'" maxlength="80" required></label>','Сохранить',()=>{
   const name=baseName($('saveName').value.trim());
   if(!name){$('saveName').reportValidity();return false;}
   finish(name);
  });
  return;
 }
 if(writing)return;
 writing=true;
 const id=activeDocumentId, content=structuredClone(doc);
 try{
  const result=await desktopApi('save',{ID:asNew?'':tabFile?.id||'',Data:{...content,customSymbols}});
  if(result.cancelled)return;
  const item=documents.find(d=>d.id===id);if(!item)return;
  const file={id:result.id,name:result.name}, title=baseName(result.name);
  item.file=file;item.title=title;item.saved=JSON.stringify({...content,title});
  if(id===activeDocumentId){tabFile=file;doc.title=title;}
  else item.doc.title=title;
  save();renderDocumentTabs();recordRecent(title,{...content,title});setAppStatus('Сохранено: '+result.name);
 }catch(error){
  modal('Не удалось сохранить','<p>'+esc(error.message)+'</p>');
 }finally{writing=false;}
}
async function openFile(){
 if(!isDesktop){$('file').click();return;}
 try{
  const result=await desktopApi('open');
  if(result.cancelled)return;
  openLoaded(result);
 }catch(error){modal('Файл схемы не открыт','<p>'+esc(error.message)+'</p>');}
}
function openLoaded(result){
 const next=validate(result.data);
 if(!next)throw new Error('Неверный формат схемы');
 delete next.customSymbols;
 openDocumentTab(next,baseName(result.name),{id:result.id,name:result.name});
 catalog();
}
async function initDesktop(){
 let started;
 try{
  started=await desktopApi('start');
  isDesktop=true;
 }catch(error){
  isDesktop=false;
  bindWindow();
  return;
 }
 bindWindow();
 try{
  if(started.id)openLoaded(started);
  else if(started.data&&!hadSession){const next=validate(started.data);if(next){openDocumentTab(next,next.title);catalog();}}
 }catch(error){modal('Файл не открыт','<p>'+esc(error.message)+'</p>');}
}
function bindWindow(){
 const send=(action,extra)=>desktopApi(action,extra).catch(error=>setAppStatus(error.message));
 [...document.querySelectorAll('.windowButton')].forEach((button,i)=>button.onclick=()=>send('window',{Action:['minimize','toggle-maximize','close'][i]}));
 const bar=document.querySelector('.titlebar');
 bar.addEventListener('mousedown',e=>{if(e.button===0&&e.detail===1&&!e.target.closest('button'))send('window',{Action:'drag'});});
 bar.addEventListener('dblclick',e=>{if(!e.target.closest('button'))send('window',{Action:'toggle-maximize'});});
 document.addEventListener('click',e=>{
  const link=e.target.closest('a[href^="https://"]');
  if(link){e.preventDefault();send('external',{URL:link.getAttribute('href')});}
 });
}
function desktopExit(){desktopApi('window',{Action:'close'});}

function openSettings(section='interface'){
 const dlg=$('settingsDialog');if(!dlg)return;
 applySettings();document.querySelectorAll('.settingsNavItem').forEach(item=>item.classList.toggle('active',item.dataset.settings===section));document.querySelectorAll('.settingsPage').forEach(page=>page.classList.toggle('active',page.dataset.settingsPage===section));
 if(!dlg.open)dlg.showModal();
}
document.querySelectorAll('.settingsNavItem').forEach(item=>item.onclick=()=>openSettings(item.dataset.settings));
$('closeSettings').onclick=()=>$('settingsDialog').close();
$('applySettings').onclick=()=>{
 uiSettings={...uiSettings,theme:$('settingTheme').value,font:$('settingFont').value,weight:$('settingWeight').value,grid:Number($('settingGrid').value),gridVisible:$('settingGridVisible').checked,crosshair:$('settingCrosshair').checked};
 doc.mains=Math.max(0,Math.min(300,Number($('mains').value)||0));
 localStorage.setItem(settingsKey,JSON.stringify(uiSettings));applySettings();save();render();$('settingsDialog').close();
};
$('resetSettings').onclick=()=>{uiSettings={theme:'day',font:'Segoe UI',weight:'500',grid:10,gridVisible:true,crosshair:true};applySettings();};
function insertImage(){$('imageFile').value='';$('imageFile').click();}
$('imageFile').onchange=async event=>{
 const file=event.target.files?.[0];event.target.value='';if(!file)return;
 if(file.size>3000000){modal('Картинка не добавлена','<p>Размер изображения не должен превышать 3 МБ.</p>');return;}
 const reader=new FileReader();reader.onload=()=>{checkpoint();doc.images??=[];doc.images.push({id:uid(),name:file.name,src:String(reader.result),x:220,y:140,width:180,height:120});commit();};reader.readAsDataURL(file);
};
function insertHyperlink(){
 modal('Вставить гиперссылку','<div class="fields"><label>Текст ссылки<input id="linkLabel" value="Ссылка на документ" required></label><label>Адрес<input id="linkUrl" type="url" placeholder="https://..." required></label></div>','Вставить',()=>{
  const label=$('linkLabel').value.trim(),url=$('linkUrl').value.trim();if(!label||!/^https?:\/\//i.test(url)){$('linkUrl').reportValidity();return false;}
  checkpoint();doc.links??=[];doc.links.push({id:uid(),label,url,x:220,y:290});commit();
 });
}
function showUpdates(){modal('Обновление РелеЛаб','<p>Проверьте страницу проекта и установите актуальную версию поверх текущей после сохранения схемы.</p>','Открыть страницу',()=>{window.open('https://rele-lab.hopefulkayak4.chatgpt.site/','_blank','noopener');});}
function showStartGuide(){modal('Как запустить схему','<p><b>1.</b> Добавьте источник питания из раздела «Питание».</p><p><b>2.</b> Добавьте нагрузку, например лампу, звонок или двигатель.</p><p><b>3.</b> Выберите «Инструменты → Провод» и кликните по выводам элементов.</p><p><b>4.</b> Нажмите <b>«Симуляция»</b> в верхнем меню. Активная схема запускается в текущем окне.</p><p class="guide-note">Для проверки кнопок выделите элемент и нажмите пробел.</p>');}
function exportSvg(){
 downloadData(buildSvg().xml,(doc.title||'Схема')+'.svg','image/svg+xml;charset=utf-8');
}
function searchComponent(){
 if(!doc.parts.length){modal('Поиск элементов','<p>На схеме нет элементов.</p>');return;}
 const list=doc.parts.filter(c=>c.type!=='junction').map(c=>
  '<button type="button" class="search-item" data-id="'+c.id+'" style="display:flex;justify-content:space-between;width:100%;margin-bottom:4px;padding:8px 10px;text-align:left;border:1px solid var(--cad-line);border-radius:3px;background:#fff"><span><b>'+esc(c.name||'Без имени')+'</b> — '+kindOf(c.type).label+'</span><small style="color:#64738c">X:'+c.x+' Y:'+c.y+'</small></button>'
 ).join('');
 modal('Поиск элементов на схеме (Ctrl+F)',
  '<input id="compSearchInput" type="search" placeholder="Поиск компонента (например, QF1, KM1)..." style="width:100%;margin-bottom:10px;padding:8px"><div id="compList" style="max-height:260px;overflow:auto">'+(list||'<p>Нет доступных компонентов.</p>')+'</div>',
  null
 );
 const inp=$('compSearchInput');
 if(inp){
  inp.focus();
  inp.oninput=()=>{
   const q=inp.value.toLowerCase().trim();
   $('dialogBody').querySelectorAll('.search-item').forEach(btn=>{
    btn.style.display=btn.textContent.toLowerCase().includes(q)?'flex':'none';
   });
  };
 }
 $('dialogBody').querySelectorAll('.search-item').forEach(btn=>{
  btn.onclick=()=>{
   const c=get(btn.dataset.id);
   if(c){
    selected.clear();selected.add(c.id);
    autoFit=false;zoom=1;
    surface.scrollTo(Math.max(0,c.x-surface.clientWidth/2),Math.max(0,c.y-surface.clientHeight/2));
    render();properties();
    dialog.close();
   }
  };
 });
}
if($('searchComp'))$('searchComp').onclick=searchComponent;
function checkCircuit(){
 const parts=doc.parts.filter(c=>c.type!=='junction');
 const unconnected=parts.filter(c=>{
  const pts=ports(c);
  return !doc.wires.some(w=>(w.a[0]===c.id&&w.a[1]<pts.length)||(w.b[0]===c.id&&w.b[1]<pts.length));
 });
 const hasSource=parts.some(c=>sources.includes(c.type)&&!unconnected.includes(c));
 const hasLoad=parts.some(c=>loads.includes(c.type)&&!unconnected.includes(c));
 let msg='<p><b>Результаты проверки схемы:</b></p><ul style="padding-left:20px;line-height:1.6">';
 msg+=hasSource?'<li style="color:#08794f">Источник питания подключен.</li>':'<li style="color:#b91c32">Источник питания отсутствует.</li>';
 msg+=hasLoad?'<li style="color:#08794f">Нагрузка найдена.</li>':'<li style="color:#b91c32">Нет подключенной нагрузки.</li>';
 if(unconnected.length){
  msg+='<li style="color:#b91c32">Неподключенные элементы ('+unconnected.length+'): '+unconnected.map(c=>esc(c.name||kindOf(c.type).label)).join(', ')+'</li>';
 }else{
  msg+='<li style="color:#08794f">Все элементы подключены.</li>';
 }
 msg+='</ul>';
 modal('Проверка схемы',msg);
}

const fileMenuItems=()=>{
 const recent=readRecent();
 const submenu=recent.length
  ?[...recent.map(entry=>[esc(entry.name),()=>openRecent(entry)]),['Очистить список',()=>localStorage.removeItem('relelab-recent-v2')]]
  :[['Нет недавних схем',null]];
 return [
  ['Создать',()=>$('new').click(),'Ctrl+N'],
  ['Открыть',()=>$('import').click(),'Ctrl+O'],
  ['Сохранить',saveDocument,'Ctrl+S'],
  ['Сохранить как…',saveAsDocument,'Ctrl+Shift+S'],
  ['Недавние файлы',submenu],
  ['Печать',()=>window.print(),'Ctrl+P'],
  ['Экспорт в PNG',exportPng],
  ['Экспорт в SVG',exportSvg],
  ['Экспорт схемы .suai',exportScheme],
  ['Закрыть',()=>closeDocumentTab(activeDocumentId),'Ctrl+W'],
  ['Закрыть всё',()=>closeAllDocuments()],
  ['Выйти',()=>{if(isDesktop)desktopExit();else modal('Выход','Закройте вкладку браузера, чтобы завершить работу.');}]
 ];
};
function toggleJournal(show){
 const panel=$('journalPanel');if(!panel)return;
 const isHidden=show!==undefined?!show:!panel.hidden;
 panel.hidden=isHidden;
 document.body.classList.toggle('journal-open',!isHidden);
 if($('journal'))$('journal').setAttribute('aria-expanded',String(!isHidden));
 if(!isHidden)renderJournal();
 properties();
}

const menuItems={
 file:fileMenuItems,
 insert:[['Узел соединения',()=>$('node').click()],['Картинка',insertImage],['Гиперссылка',insertHyperlink]],
 tools:()=>[
  ['Выбор',()=>setMode('select')],
  ['Провод',()=>setMode('wire')],
  ['Узел',()=>setMode('node')],
  ['Проверить схему',checkCircuit],
  ['Мультиметр',()=>$('meter').click()],
  [(!$('journalPanel')?.hidden?'✓ ':'')+'Журнал событий',()=>toggleJournal()],
  ['Спецификация (BOM)',showBOM]
 ],
 settings:[['Параметры',()=>openSettings('interface')]],
 helpMenu:[['Как запустить',showStartGuide],['Открыть пример схемы',()=>$('example').click()],['Обновления',showUpdates],['Справка по работе',()=>$('help').click()],['Практикум',()=>$('training').click()],['Версия',()=>modal('О РелеЛаб','<p><b>РелеЛаб 1.1.3</b></p><p>Учебный редактор электрических принципиальных схем и симулятор релейной автоматики.</p>')]]
};
function showBOM(){
 const counts={};
 for(const p of doc.parts){
  const k=kindOf(p.type).label||p.type;
  counts[k]=(counts[k]||0)+1;
 }
 const rows=Object.entries(counts).map(([name,cnt])=>'<tr><td style="padding:6px 10px;border-bottom:1px solid var(--cad-line)">'+esc(name)+'</td><td style="padding:6px 10px;border-bottom:1px solid var(--cad-line);text-align:right;font-weight:600">'+cnt+'</td></tr>').join('');
 const total=doc.parts.length;
 const body='<p>Всего элементов на схеме: <b>'+total+'</b></p><table style="width:100%;border-collapse:collapse;margin-top:10px"><thead><tr style="background:#e7ebef;text-align:left"><th style="padding:6px 10px;border-bottom:1px solid var(--cad-line)">Наименование аппарата / УГО</th><th style="padding:6px 10px;border-bottom:1px solid var(--cad-line);text-align:right">Количество</th></tr></thead><tbody>'+(rows||'<tr><td colspan="2" style="padding:10px;text-align:center">Схема пуста</td></tr>')+'</tbody></table>';
 modal('Спецификация элементов (BOM)',body);
}
if($('bom'))$('bom').onclick=showBOM;

let isResizingJournal=false, startJournalY=0, startJournalH=240;
const jResizer=$('journalResizer');
if(jResizer){
 jResizer.onpointerdown=e=>{
  isResizingJournal=true;startJournalY=e.clientY;
  startJournalH=$('journalPanel').offsetHeight;
  jResizer.classList.add('resizing');
  jResizer.setPointerCapture(e.pointerId);
 };
 jResizer.onpointermove=e=>{
  if(!isResizingJournal)return;
  const dy=startJournalY-e.clientY;
  const h=Math.max(90,Math.min(window.innerHeight*0.85,startJournalH+dy));
  document.documentElement.style.setProperty('--journal-height',h+'px');
 };
 const endResize=()=>{isResizingJournal=false;jResizer.classList.remove('resizing');};
 jResizer.onpointerup=jResizer.onpointercancel=endResize;
}

function closeSubmenu(){const sub=$('menuPopover2');if(sub){sub.hidden=true;sub.innerHTML='';}}
function closeMenu(){closeSubmenu();const pop=$('menuPopover');if(pop){pop.hidden=true;pop.innerHTML='';}document.querySelectorAll('.menuItem[aria-expanded=true]').forEach(item=>item.setAttribute('aria-expanded','false'));}
function fillMenu(pop,items){
 pop.innerHTML=items.map((entry,i)=>'<button type="button" data-menu-index="'+i+'"><span>'+entry[0]+'</span>'+(Array.isArray(entry[1])?'<span class="submenu-arrow">▸</span>':entry[2]?'<kbd>'+entry[2]+'</kbd>':'')+'</button>').join('');
 pop.querySelectorAll('button').forEach(button=>{
  const action=items[Number(button.dataset.menuIndex)][1];
  const openSub=()=>{
   const sub=$('menuPopover2');
   fillMenu(sub,action);sub.hidden=false;
   const r=button.getBoundingClientRect();
   sub.style.left=Math.min(r.right+4,innerWidth-sub.offsetWidth-4)+'px';
   sub.style.top=Math.min(r.top-4,innerHeight-sub.offsetHeight-4)+'px';
  };
  if(pop.id==='menuPopover')button.onpointerenter=Array.isArray(action)?openSub:closeSubmenu;
  button.onclick=e=>{
   e.stopPropagation();
   if(Array.isArray(action)){openSub();return;}
   closeMenu();action?.();
  };
 });
}
document.querySelectorAll('.menuItem[data-menu]').forEach(item=>item.addEventListener('click',()=>{
 const pop=$('menuPopover');
 if(!pop)return;
 if(!pop.hidden&&pop.dataset.menu===item.dataset.menu){closeMenu();return;}
 closeMenu();
 const source=menuItems[item.dataset.menu],items=typeof source==='function'?source():source||[];
 fillMenu(pop,items);
 pop.dataset.menu=item.dataset.menu;pop.hidden=false;
 const rect=item.getBoundingClientRect();
 pop.style.left=Math.max(0,rect.left)+'px';
 pop.style.top=rect.bottom+'px';
 item.setAttribute('aria-expanded','true');
}));
document.addEventListener('click',e=>{if(!e.target.closest('.menu-bar,#menuPopover,#menuPopover2'))closeMenu();});
if($('desktopUpdates'))$('desktopUpdates').onclick=showUpdates;
$('documentTabs').addEventListener('click',event=>{
 const close=event.target.closest('[data-close-tab]');if(close){event.stopPropagation();closeDocumentTab(close.dataset.closeTab);return;}
 const tab=event.target.closest('[data-tab]');if(tab)switchDocument(tab.dataset.tab);
});
syncContactorLinks();
applySettings();
new ResizeObserver(render).observe(surface);
initEducation();
catalog();render();initDesktop();
