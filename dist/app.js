'use strict';
const $ = id => document.getElementById(id);
const sheet = $('sheet'), surface = $('surface');
const groups = [
 ['Питание', [['ac','Фаза / нейтраль','L'],['three','Трёхфазный ввод','X'],['dc','Источник DC','G']]],
 ['Коммутация', [['breaker','Автомат','QF'],['power','Контактор','KM'],['no','Контакт НО','K'],['nc','Контакт НЗ','K'],['change','Переключающий контакт','K'],['pass','Проходной выключатель','SA'],['start','Кнопка НО','SB'],['stop','Кнопка НЗ','SB'],['latchNo','Кнопка НО с фиксацией','SB'],['latchNc','Кнопка НЗ с фиксацией','SB'],['switch','Выключатель','SA']]],
 ['Реле и катушки', [['coil','Катушка реле','K'],['km','Катушка контактора','KM'],['timer','Реле времени','KT'],['pulse','Импульсное реле','KI'],['thermal','Тепловое реле','FR'],['thermalNc','Контакт теплового реле 95–96','FR'],['voltage','Реле напряжения','KV']]],
 ['Нагрузки', [['motor','Двигатель 3~','M'],['lamp','Лампа','HL'],['bell','Звонок','HA']]]
];
const kinds = Object.fromEntries(groups.flatMap(g=>g[1].map(([key,label,prefix])=>[key,{label,prefix}])));
kinds.junction={label:'Узел',prefix:''};
const momentary = ['start','stop'];
const manual = [...momentary,'latchNo','latchNc','pass','switch','breaker','thermal'];
const normallyClosed = ['nc','stop','latchNc','thermalNc'];
const buttonTypes = [...momentary,'latchNo','latchNc'];
const sources = ['ac','dc','three'];
const coils = ['coil','km','timer','pulse','voltage'];
const loads = ['motor','lamp','bell',...coils];
const multipole = ['breaker','power','thermal'];
const colors = {ink:'#25354f',live:'#079458',fault:'#d62c46',blue:'#2457db'};
const path = d => '<path d="'+d+'"/>';
const circle = (x,y,r) => '<circle cx="'+x+'" cy="'+y+'" r="'+r+'"/>';
const txt = (x,y,t,size=12,anchor='middle') => '<text class="symbolText" x="'+x+'" y="'+y+'" font-size="'+size+'" text-anchor="'+anchor+'">'+esc(t)+'</text>';
const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Math.random().toString(36).slice(2,11);
const snap = n => Math.round(n/10)*10;
const span = n => Array.from({length:n},(_,i)=>(i-(n-1)/2)*40);
const lookalikes = {А:'A',В:'B',Е:'E',К:'K',М:'M',Н:'H',О:'O',Р:'P',С:'C',Т:'T',У:'Y',Х:'X',І:'I'};
const tag = c => c.name.trim().toUpperCase().replace(/[АВЕКМНОРСТУХІ]/g, letter=>lookalikes[letter]);
function ports(c){
 const pins=localPorts(c);
 if(c.r===90&&pins.length%2===0&&pins.every(p=>/^\d+$/.test(String(p[2]))))
  return pins.map(([x,y,label])=>[x,-y,label]);
 return pins;
}
function terminalLabel(c,x,y,label,i){
 if(label===''||sources.includes(c.type))return '';
 const left=i%2===0;
 return '<g pointer-events="none" transform="translate('+x+' '+y+') rotate('+(-c.r)+')">'+txt(left?-5:5,-5,label,10,left?'end':'start')+'</g>';
}
function localPorts(c) {
 const t=c.type;
 if(t==='junction') return [[0,0,'']];
 if(t==='ac') return [[0,20,c.phase]];
 if(t==='three') return span(4).map((x,i)=>[x,20,['L1','L2','L3','N'][i]]);
 if(t==='dc') return [[-20,20,'+'],[20,20,'−']];
 if(t==='motor') return span(3).map((x,i)=>[x,-30,['U','V','W'][i]]);
 if(multipole.includes(t)) return span(c.poles).flatMap((x,i)=>[[x,-30,2*i+1],[x,30,2*i+2]]);
 if(t==='change'||t==='pass') return [[0,-30,'11'],[-20,30,'12'],[20,30,'14']];
 if(t==='thermalNc') return [[0,-30,'95'],[0,30,'96']];
 if(t==='timer') return [[0,-30,'A1'],[0,30,'A2'],[-40,0,'S']];
 if(coils.includes(t)) return [[0,-30,'A1'],[0,30,'A2']];
 return [[0,-30,normallyClosed.includes(t)?'11':'13'],[0,30,normallyClosed.includes(t)?'12':'14']].map(p=>loads.includes(t)?[p[0],p[1],'']:p);
}
function symbol(c, active=false, closed=false) {
 const t=c.type, pins=ports(c);
 if(t==='junction') return '<circle r="3.6" fill="currentColor"/>';
 if(sources.includes(t)) return pins.map(([x,y,n])=>'<g transform="translate('+x+' 0)">'+path('M0 20V-7 M-6 0L0 -7L6 0')+'<g transform="translate(0 -18) rotate('+(-c.r)+')">'+txt(0,4,n,12)+'</g>'+'</g>').join('');
 if(t==='motor') return pins.map(([x,y],i)=>path('M'+x+' '+y+'V-16H'+(i-1)*12+'V'+(i===1?-19:-14))).join('')+circle(0,2,21)+(active?'<g transform="translate(0 2)"><g class="motorRotor">'+path('M0 -13A13 13 0 0 1 13 0L10 -3 M0 13A13 13 0 0 1 -13 0L-10 3')+'</g></g>'+txt(0,6,'M',11):txt(0,4,'M',16)+txt(0,16,'3~',10));
 if(t==='lamp') return path('M0 -30V-15 M0 15V30 M-10 -10L10 10 M-10 10L10 -10')+circle(0,0,15);
 if(t==='bell') return path('M0 -30V-14 M-15 8H15 M-13 8V1A13 13 0 0 1 13 1V8 M0 8V14 M0 14V30')+circle(0,12,2);
 if(coils.includes(t)) return path('M0 -30V-10 M0 10V30')+'<rect x="-17" y="-10" width="34" height="20"/>'+ (t==='timer'?path('M-40 0H-17')+txt(0,5,'t',14):t==='pulse'?txt(0,5,'↕',14):t==='voltage'?txt(0,5,'U< >',12):'');
 if(t==='pass'||t==='change') return path('M0 -30V-11L'+(active?20:-20)+' 11 M-20 30V11 M20 30V11')+circle(-20,11,2)+circle(20,11,2);
 const xs=multipole.includes(t)?span(c.poles):[0];
 if(t==='thermal')return xs.map(x=>'<g transform="translate('+x+' 0)">'+path('M0 -30V-12 M0 12V30 M-5 -12H5V12H-5Z')+'</g>').join('');
 return xs.map((x,i)=>'<g transform="translate('+x+' 0)">'+path('M0 -30V-9 M0 9V30 M0 -9L'+(closed?'0 9':'-12 8'))+(normallyClosed.includes(t)?path('M-4 9H4'):'')+(t==='breaker'?path('M-4 5L4 13 M4 5L-4 13'):'')+(buttonTypes.includes(t)?path('M-29 -5V5 M-29 0H-13'+(momentary.includes(t)?'':' M-29 5H-23V9')):'')+'</g>').join('')+(xs.length>1?'<path d="M'+xs[0]+' 0H'+xs.at(-1)+'" stroke-dasharray="3 4"/>':'');
}
function defaultPart(type,extra={}){
 const base=kinds[type].prefix;
 let i=1;
 while(doc.parts.some(c=>c.name===base+i)) i++;
 return {id:uid(),type,name:base?base+i:'',x:0,y:0,r:0,poles:['power','thermal'].includes(type)?3:1,phase:'L1',voltage:type==='dc'?24:230,minVoltage:190,maxVoltage:250,impulse:2,pause:2,trigger:'power',order:'pulse',initial:type==='breaker',...extra};
}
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
try{doc=validate(JSON.parse(localStorage.getItem('relelab-v1')))||example();}catch{doc=example();}
let mode='select', selected=new Set(), pending=null, bends=[], adding=null, move=null, cursor=null, zoom=1, autoFit=true, running=false;
let dividerDrag=null;
let undo=[],redo=[], model=null, runtime=new Map(), audio=null,sound=null;
function save(){try{localStorage.setItem('relelab-v1',JSON.stringify(doc));$('saved').textContent='Сохранено локально';}catch{$('saved').textContent='Хранилище недоступно';}}
function checkpoint(){undo.push(JSON.stringify(doc));if(undo.length>80)undo.shift();redo=[];}
function commit(){save();render();properties();}
function restore(from,to){if(!from.length)return;stop();to.push(JSON.stringify(doc));doc=JSON.parse(from.pop());selected.clear();setMode('select');commit();}
function get(id){return doc.parts.find(c=>c.id===id);}
const key = endpoint => endpoint.join(':');
function point(endpoint){
 const c=get(endpoint[0]), [x,y]=ports(c)[endpoint[1]], angle=c.r*Math.PI/180;
 return [c.x+Math.round(x*Math.cos(angle)-y*Math.sin(angle)),c.y+Math.round(x*Math.sin(angle)+y*Math.cos(angle))];
}
function route(a,b,via=[]){
 const result=[a];
 for(const p of [...via,b]){
  const last=result.at(-1);
  if(last[0]!==p[0]&&last[1]!==p[1]){
   const y=snap((last[1]+p[1])/2);
   result.push([last[0],y],[p[0],y]);
  }
  if(last[0]!==p[0]||last[1]!==p[1])result.push(p);
 }
 return result.filter((p,i)=>!i||p[0]!==result[i-1][0]||p[1]!==result[i-1][1]);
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
 const baseW=Math.max(800,(doc.divider??400)+90,...doc.parts.map(c=>c.x+100),...doc.wires.flatMap(w=>w.bends.map(b=>b[0]+40)));
 const baseH=Math.max(550,...doc.parts.map(c=>c.y+100),...doc.wires.flatMap(w=>w.bends.map(b=>b[1]+40)));
 const base=autoFit?Math.min(1,surface.clientWidth/baseW):1;
 const scale=Math.max(.1,base*zoom);
 const w=Math.max(baseW,surface.clientWidth/scale),h=Math.max(baseH,surface.clientHeight/scale);
 sheet.setAttribute('width',Math.ceil(w*scale));sheet.setAttribute('height',Math.ceil(h*scale));
 sheet.setAttribute('viewBox','0 0 '+w+' '+h);
 $('fit').textContent=Math.round(scale*100)+'%';
 return [w,h];
}
function render(){
 const [width,height]=size();
 const boundary=doc.divider??400;
 const scale=Number(sheet.getAttribute('width'))/width;
 $('sheetLabels').style.width=sheet.getAttribute('width')+'px';
 $('sheetLabels').style.setProperty('--split',boundary*scale+'px');
 $('splitHandle').setAttribute('aria-valuenow',boundary);
 $('splitHandle').setAttribute('aria-valuemax',Math.min(100000,Math.floor((width-90)/10)*10));
 const voltage=doc.mains??230;
 $('mains').value=voltage;
 $('mainsReadout').textContent=voltage+' В';
 $('mainsLine').textContent=Math.round(voltage*Math.sqrt(3))+' В между фазами';
 const wires=doc.wires.map(w=>({w,points:route(point(w.a),point(w.b),w.bends)}));
 const vertical=wires.flatMap(({points})=>segments(points).filter(([a,b])=>a[0]===b[0]).map(([a,b])=>[a[0],Math.min(a[1],b[1]),Math.max(a[1],b[1])]));
 let grid='<defs><pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="0" cy="0" r="1" fill="#dae2ef"/></pattern></defs><rect width="100%" height="100%" fill="url(#grid)"/><path d="M'+boundary+' 32V'+height+'" stroke="#9baac1" stroke-dasharray="5 6"/><path class="splitHit" data-divider="1" d="M'+boundary+' 32V'+height+'"><title>Перетащите границу силовой части и управления</title></path>';
 sheet.innerHTML=grid+wires.map(({w,points})=>{
  const state=model?.wire.get(w.id);
  const color=state==='fault'?colors.fault:state==='live'?colors.live:selected.has(w.id)?colors.blue:colors.ink;
  const d=wirePath(points,vertical);
  return '<g data-wire="'+w.id+'" style="color:'+color+'"><path class="wire" d="'+d+'"/><path class="wireHit" d="'+d+'"/></g>';
 }).join('')+doc.parts.map(c=>{
  const pts=ports(c), wide=Math.max(24,...pts.map(p=>Math.abs(p[0])+9)), picked=selected.has(c.id), active=model?.active.has(c.id);
  const closed=model?.closed.has(c.id)??restClosed(c);
  const color=active?colors.live:picked?colors.blue:colors.ink;
  const box=c.type==='junction'?'<rect x="-8" y="-8" width="16" height="16"':'<rect x="'+(-wide-6)+'" y="-35" width="'+(wide*2+12)+'" height="70"';
  const fill=c.type==='lamp'&&active?'<circle r="15" fill="#ffdf6d"/>':'';
  const terminal=c.type==='junction'&&!pending&&mode==='select'?'':pts.map(([x,y,label],i)=>{
   const pin=key([c.id,i]);const selectedPin=pending&&key(pending)===pin;
   const probe=probes.findIndex(ep=>key(ep)===pin);
   const pinName=terminalLabel(c,x,y,label,i);
   return '<circle class="terminal'+(selectedPin?' pending':'')+(probe>=0?' probe'+probe:'')+'" data-pin="'+i+'" cx="'+x+'" cy="'+y+'" r="'+(c.type==='junction'?5:3)+'"/>'+pinName;
  }).join('');
  return '<g class="component'+(model?.reversed.has(c.id)?' reversed':'')+'" data-part="'+c.id+'" transform="translate('+c.x+' '+c.y+')" style="color:'+color+'"><g transform="rotate('+c.r+')">'+box+' rx="5" fill="'+(picked?'#e9f0ff':'transparent')+'" stroke="'+(picked?'#8cadff':'none')+'" opacity=".86"/>'+fill+'<g class="symbol">'+symbol(c,active,closed)+'</g>'+terminal+'</g>'+(!sources.includes(c.type)&&c.type!=='junction'?txt(c.r%180===0?wide+4:35,4,c.name,13,'start'):'')+'</g>';
 }).join('')+'<g id="placement" pointer-events="none"></g>'+(pending&&cursor?'<path d="'+plain(route(point(pending),cursor,bends))+'" fill="none" stroke="#2457db" stroke-width="1.4" stroke-dasharray="5 4" pointer-events="none"/>':'')+(move?.box?'<rect x="'+move.box.x+'" y="'+move.box.y+'" width="'+move.box.w+'" height="'+move.box.h+'" fill="#2457db22" stroke="#2457db" pointer-events="none"/>':'');
 renderPlacement();
 refreshTools();
 if(document.activeElement!==$('title'))$('title').value=doc.title;
 $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;
 $('run').classList.toggle('running',running);
 $('run').innerHTML=running?'■ &nbsp; Стоп':'▷ &nbsp; Симуляция';
 const status=$('status');status.className=model?.fault?'fault':running?'live':'';
 status.innerHTML='<i></i> '+(model?.fault?'КЗ · '+esc(model.fault):model?.unstable?'Неустойчивое состояние':running?'Симуляция активна':'Редактирование');
 $('hint').textContent=adding?'Щёлкните для размещения · R — повернуть · Esc — отмена':pending?'Выберите вывод или провод · клик по полю — изгиб':mode==='node'?'Щёлкните по проводу, чтобы добавить узел':mode==='wire'?'Выберите начальный вывод или провод':'Пробел — нажать · R — повернуть';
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
  const on=t==='breaker'?rt?.manual:['switch','start','latchNo'].includes(t)?rt?.manual:['stop','latchNc'].includes(t)?!rt?.manual:t==='power'||t==='no'?enabled:t==='nc'||t==='thermalNc'?!enabled:false;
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
 if(!running)return;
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
 let fields='';
 function input(name,label,value,type='text',extra=''){
  fields+='<label>'+label+'<input id="'+prefix+name+'" name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>';
 }
 function options(name,label,value,opts){
  fields+='<label>'+label+'<select id="'+prefix+name+'" name="'+name+'">'+opts.map(([v,t])=>'<option value="'+v+'" '+(String(value)===String(v)?'selected':'')+'>'+t+'</option>').join('')+'</select></label>';
 }
 if(c.type!=='junction')input('name','Обозначение',c.name,'text','maxlength="24" required');
 if(multipole.includes(c.type))options('poles','Полюса',c.poles,[1,2,3,4].map(n=>[n,n]));
 if(c.type==='ac')options('phase','Проводник',c.phase,['L1','L2','L3','N'].map(v=>[v,v]));
 if(c.type==='dc')input('voltage','Напряжение DC, В',c.voltage,'number','required min="1" max="1000"');
 if(['breaker','switch','pass','latchNo','latchNc'].includes(c.type))options('initial','Начальное положение',c.initial?1:0,[[1,c.type==='pass'?'11–14':buttonTypes.includes(c.type)?'Нажата':'Включён'],[0,c.type==='pass'?'11–12':buttonTypes.includes(c.type)?'Отпущена':'Выключен']]);
 if(c.type==='voltage'){
  input('minVoltage','Минимум, В',c.minVoltage,'number','required min="1" max="600"');
  input('maxVoltage','Максимум, В',c.maxVoltage,'number','required min="1" max="600"');
 }
 if(c.type==='timer'){
  input('impulse','Импульс, с',c.impulse,'number','required min="0.1" max="86400" step="0.1"');
  input('pause','Пауза, с',c.pause,'number','required min="0.1" max="86400" step="0.1"');
  options('trigger','Запуск цикла',c.trigger,[['power','По питанию A1/A2'],['signal','По входу S']]);
  options('order','Начать с',c.order,[['pulse','Импульса'],['pause','Паузы']]);
 }
 return '<div class="fields">'+fields+'</div>';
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
  c[field.name]=field.name==='initial'?field.value==='1':field.type==='number'||field.name==='poles'?Number(field.value):field.value.trim();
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
 modal(kinds[type].label,settings(c,'config-')+devicePhoto(c),'Добавить',()=>{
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
 panel.innerHTML='<strong>'+kinds[c.type].label+' · '+esc(c.name)+'</strong> <button id="hideProps" title="Скрыть свойства">×</button>'+(running?(manual.includes(c.type)?' <button id="operate">'+(c.type==='thermal'?'Тест / отключить':'Нажать')+'</button>':''):settings(c,'prop-'))+(running&&['voltage','thermal'].includes(c.type)?'<div id="deviceStatus"></div>':'')+devicePhoto(c);
 refreshDeviceStatus();
 $('hideProps').onclick=()=>{hidePhotoPreview(panel.querySelector('.photoThumb'));panel.hidden=true;};
 if(running&&$('operate')){
  const b=$('operate');b.onpointerdown=e=>{b.setPointerCapture(e.pointerId);operate(true);};
  b.onpointerup=b.onpointercancel=()=>operate(false);
  b.onclick=e=>{if(!e.detail){operate(true);setTimeout(()=>operate(false),150);}};
 }
 panel.onchange=()=>{
  const next={...c};
  if(!readSettings(panel,next))return;
  checkpoint();Object.assign(c,next);
  doc.wires=doc.wires.filter(w=>[w.a,w.b].every(([id,i])=>id!==c.id||i<ports(c).length));
  commit();
 };
}
function catalog(){
 const query=$('search').value.toLowerCase().trim();
 $('catalog').innerHTML=groups.map(([name,list])=>{
  const filtered=list.filter(([type,label])=>label.toLowerCase().includes(query)||(!query)||type.includes(query));
  return filtered.length?'<details open><summary>'+name+' <small>'+filtered.length+'</small></summary><div class="cards">'+filtered.map(([t,label])=>'<button draggable="true" class="card" data-type="'+t+'"><svg viewBox="-65 -36 130 72" aria-hidden="true"><g class="symbol" style="stroke-width:3">'+symbol(defaultPart(t,{poles:t==='power'?2:1}),false,normallyClosed.includes(t))+'</g></svg><span>'+label+'</span></button>').join('')+'</div></details>':'';
 }).join('')||'<p>Компоненты не найдены</p>';
 $('catalog').querySelectorAll('.card').forEach(b=>{
  b.onclick=()=>configure(b.dataset.type);
  b.ondragstart=e=>e.dataTransfer.setData('text/plain',b.dataset.type);
 });
}
$('search').oninput=catalog;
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
 if(e.button!==0)return;
 sheet.focus({preventScroll:true});
 const at=coords(e);
 if(e.target.dataset.divider&&!adding&&!pending&&mode==='select'){
  beginDivider(e,sheet);
  return;
 }
 const part=e.target.closest('[data-part]')?.dataset.part,w=e.target.closest('[data-wire]')?.dataset.wire;
 const pin=e.target.dataset.pin;
 if(mode==='meter'){if(part&&pin!==undefined)probePin([part,+pin]);return;}
 if(adding){place(adding,at);return;}
 if(!running&&pin!==undefined){tap([part,+pin]);return;}
 if(!running&&(mode==='wire'||mode==='node'||pending)){
  if(w){const ep=split(w,at);if(ep&&mode!=='node')tap(ep);else render();}
  else if(mode==='node'){place(defaultPart('junction'),at);selected.clear();render();properties();}
  else if(pending){bends.push(gridPoint(at));render();}
  return;
 }
 if(part||w){
  const id=part||w;
  if(e.shiftKey&&selected.has(id))selected.delete(id);
  else if(e.shiftKey||!selected.has(id)){
   if(!e.shiftKey)selected.clear();selected.add(id);
  }
  if(part&&!running&&selected.has(id))move={start:at,initial:doc.parts.filter(c=>selected.has(c.id)).map(c=>[c,c.x,c.y]),wireInitial:doc.wires.filter(w=>selected.has(w.id)||(selected.has(w.a[0])&&selected.has(w.b[0]))).map(w=>[w,w.bends]),dragged:false};
  render();properties();
 }else{
  if(!e.shiftKey)selected.clear();
  if(!running)move={start:at,box:{x:at[0],y:at[1],w:0,h:0},prior:new Set(selected)};
  render();properties();
 }
 if(move)sheet.setPointerCapture(e.pointerId);
});
sheet.addEventListener('pointermove',e=>{
 if(!move&&!pending&&!adding&&!dividerDrag)return;
 const at=coords(e);cursor=gridPoint(at);
 if(dividerDrag){dragDivider(e);return;}
 if(adding){renderPlacement();return;}
 if(move){
  const [x,y]=move.start,dx=at[0]-x,dy=at[1]-y;
  if(move.box){
   const box=move.box={x:Math.min(x,at[0]),y:Math.min(y,at[1]),w:Math.abs(dx),h:Math.abs(dy)};
   const inside=p=>p[0]>=box.x&&p[0]<=box.x+box.w&&p[1]>=box.y&&p[1]<=box.y+box.h;
   selected=new Set([...move.prior,...doc.parts.filter(c=>inside([c.x,c.y])).map(c=>c.id),...doc.wires.filter(w=>route(point(w.a),point(w.b),w.bends).every(inside)).map(w=>w.id)]);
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
function finishMove(){
 finishDivider();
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
 checkpoint();doc.parts=doc.parts.filter(c=>!selected.has(c.id));doc.wires=doc.wires.filter(w=>!selected.has(w.id)&&!selected.has(w.a[0])&&!selected.has(w.b[0]));
 selected.clear();setMode('select');commit();
}
let clipboard=null;
function copySelection(cut){
 const parts=doc.parts.filter(c=>selected.has(c.id));
 if(!parts.length)return;
 const ids=new Set(parts.map(c=>c.id));
 clipboard=structuredClone({parts,wires:doc.wires.filter(w=>ids.has(w.a[0])&&ids.has(w.b[0])),count:0});
 if(cut)remove();
}
function pasteSelection(){
 if(!clipboard)return;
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
const boardKey=e=>!dialog.open&&!photoViewer.open&&!e.target.closest?.('input, select, textarea, button, summary');
let spaceHeld=false;
window.addEventListener('keydown',e=>{
 if(adding&&!dialog.open&&!photoViewer.open&&e.code==='KeyR'&&!e.ctrlKey&&!e.metaKey&&!e.target.closest?.('input,textarea,select')){
  e.preventDefault();if(!e.repeat)rotate();return;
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
 stop();checkpoint();doc=next;selected.clear();zoom=1;autoFit=true;setMode('select');commit();
}
function validate(raw){
 if(!raw||typeof raw.title!=='string'||!Array.isArray(raw.parts)||!Array.isArray(raw.wires)||raw.parts.length>1500||raw.wires.length>4000)return null;
 if(raw.training!==undefined&&!Object.hasOwn(diagnostic,raw.training))return null;
 if(raw.mains!==undefined&&(!Number.isInteger(raw.mains)||raw.mains<0||raw.mains>300))return null;
 if(raw.divider!==undefined&&(!Number.isFinite(raw.divider)||raw.divider<90||raw.divider>100000))return null;
 const usable=n=>Number.isFinite(n)&&Math.abs(n)<=100000;
 const validId=id=>typeof id==='string'&&/^[a-z0-9_-]{1,40}$/i.test(id);
 const ids=new Map();
 for(const c of raw.parts){
  if(!c||!Object.hasOwn(kinds,c.type)||!validId(c.id)||ids.has(c.id)||typeof c.name!=='string'||c.name.length>40||![c.x,c.y].every(usable)||![0,90,180,270].includes(c.r)||![1,2,3,4].includes(c.poles)||!['L1','L2','L3','N'].includes(c.phase)||!(c.impulse>0&&c.impulse<=86400&&c.pause>0&&c.pause<=86400))return null;
  if(c.type==='voltage'&&(!Number.isInteger(c.minVoltage)||!Number.isInteger(c.maxVoltage)||c.minVoltage<1||c.maxVoltage>600||c.minVoltage>c.maxVoltage))return null;
  ids.set(c.id,ports(c).length);
 }
 const validEnd=p=>Array.isArray(p)&&p.length===2&&ids.has(p[0])&&Number.isInteger(p[1])&&p[1]>=0&&p[1]<ids.get(p[0]);
 const wireIds=new Set(ids.keys());
 for(const w of raw.wires){
  if(!w||!validId(w.id)||wireIds.has(w.id)||!validEnd(w.a)||!validEnd(w.b)||!Array.isArray(w.bends)||w.bends.length>500||!w.bends.every(p=>Array.isArray(p)&&p.length===2&&p.every(usable)))return null;
  wireIds.add(w.id);
 }
 return raw;
}
sheet.onpointerleave=()=>{if(adding){cursor=null;renderPlacement();}};
$('mains').addEventListener('input',()=>{
 doc.mains=Number($('mains').value);save();
 if(running){addEvent('Сеть · '+doc.mains+' В',performance.now(),'mains');compute(performance.now());}
 render();
});
$('title').onchange=()=>{checkpoint();doc.title=$('title').value.trim()||'Без названия';commit();};
$('new').onclick=()=>modal('Новая схема','<p>Начать с пустого листа?</p>','Создать',()=>replace({title:'Без названия',parts:[],wires:[]}));
$('example').onclick=()=>modal('Пуск двигателя','<p>Открыть учебную схему с автоматом, контактором, кнопками «Пуск» и «Стоп» и цепью самоподхвата?</p>','Открыть',()=>replace(example()));
$('help').onclick=()=>modal('Как работать со схемой','<p>Выберите компонент справа, задайте параметры и щёлкните по листу. Перетащите пунктир на листе или ручку между заголовками, чтобы изменить ширину частей листа. Для соединения щёлкайте по выводам. Щелчок по листу задаёт изгиб, щелчок по проводу создаёт узел.</p><p>Выделяйте рамкой или с Shift. R поворачивает аппарат и до установки. Ctrl+C копирует выделение, Ctrl+X вырезает, Ctrl+V вставляет копию со смещением. Delete удаляет, Ctrl+Z отменяет правку. В «Практикуме» доступны задания, прогнозы и упражнения по клеммам. В режиме «Мультиметр» нажмите на два вывода, чтобы измерить напряжение. «Журнал» показывает переключения и состояния нагрузки.</p><p>Для проверки примера запустите симуляцию, выделите SB2 и нажмите Пробел. Выделите SB1 и нажмите Пробел для остановки двигателя.</p><p>Зелёный показывает подключение к потенциалу источника, красный — соединение несовместимых потенциалов. Симулятор использует дискретную модель. Ползунок задаёт общее фазное напряжение AC. Реле напряжения измеряет AC между A1 и A2 и сразу переключает одноимённые контакты по уставкам. Для испытания теплового реле включите одноимённый контакт 95–96 в цепь катушки контактора. Пробел на тепловом реле вызывает срабатывание и сброс. Ток и нагрев не рассчитываются. В режиме запуска по S вход замыкают на потенциал A1, снятие сигнала сбрасывает цикл.</p><p><a target="_blank" rel="noopener" href="https://meganorm.ru/Data2/1/4294849/4294849486.htm">ГОСТ 2.755-87</a> · <a target="_blank" rel="noopener" href="https://www.elec.ru/files/2008/05/12/gost_2_756-76.pdf">ГОСТ 2.756-76</a> · <a target="_blank" rel="noopener" href="https://kgeu.ru/upload/iblock/0f9/23karukb04ytf709vdnbsutzythx3z97/MU-k-kursovoy-rabote_PAS-_Gilfanov.pdf">Таблица УГО КГЭУ</a> · <a target="_blank" rel="noopener" href="https://dn.ru/storage/certificates/ekf/rele/rele-pasport-rt-10.pdf">Паспорт EKF RT-10</a></p>');
$('run').onclick=()=>{run();$('run').blur();properties();};
$('undo').onclick=()=>restore(undo,redo);
$('redo').onclick=()=>restore(redo,undo);
$('rotate').onclick=rotate;
$('remove').onclick=remove;
for(const id of ['select','wire','node'])$(id).onclick=()=>{if(!running||id==='select')setMode(id);$(id).blur();};
function changeZoom(factor, event){
 const next=Math.min(3,Math.max(.35,zoom*factor));
 if(next===zoom)return;
 const anchor=event?new DOMPoint(...coords(event)):null;
 zoom=next;render();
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
$('export').onclick=()=>{
 const url=URL.createObjectURL(new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}));
 const a=document.createElement('a');a.href=url;a.download=(doc.title||'Схема')+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
};
$('import').onclick=()=>$('file').click();
$('file').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 try{if(file.size>3000000)throw Error();const next=validate(JSON.parse(await file.text()));if(!next)throw Error();replace(next);}
 catch{modal('Файл схемы не открыт','<p>Выберите корректный файл схемы РелеЛаб (.json или .relelab).</p>');}
};
new ResizeObserver(render).observe(surface);
initEducation();
catalog();render();
