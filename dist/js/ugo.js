//ugo.js
'use strict';
// Условные Графические Обозначения (УГО) элементов схемы и редактор пользовательских УГО

const customKey = 'relelab-custom-ugo-v1';
let customSymbols = {};
try { customSymbols = JSON.parse(localStorage.getItem(customKey) || '{}') || {}; } catch { customSymbols = {}; }
const customType = id => 'custom:'+id;
const customId = type => String(type).startsWith('custom:') ? String(type).slice(7) : '';
const customDef = type => customSymbols[customId(type)];
const isCustomType = type => !!customDef(type);

function safeSvg(value){
 const allowed=/<(?:path|rect|circle)(?:\s+(?:d|x|y|width|height|cx|cy|r)="[0-9MLAHVQZ .,\-]*")*\s*\/?>(?:<\/(?:path|rect|circle)>)?/g;
 return (String(value||'').match(allowed)||[]).join('');
}

function importCustomLibrary(raw){
 if(!raw||!raw.customSymbols||typeof raw.customSymbols!=='object')return;
 for(const [id,value] of Object.entries(raw.customSymbols)){
  if(!/^[a-z0-9_-]{1,40}$/i.test(id)||!value||typeof value.name!=='string'||typeof value.svg!=='string')continue;
  customSymbols[id]={id,name:value.name.slice(0,32),prefix:String(value.prefix||'UGO').slice(0,6).toUpperCase(),description:String(value.description||'').slice(0,80),svg:safeSvg(value.svg),shapeData:Array.isArray(value.shapeData)?value.shapeData:[],portsTop:Math.max(0,Math.min(8,Number(value.portsTop)||0)),portsBottom:Math.max(0,Math.min(8,Number(value.portsBottom)||0)),portsLeft:Math.max(0,Math.min(8,Number(value.portsLeft)||0)),portsRight:Math.max(0,Math.min(8,Number(value.portsRight)||0)),portLabels:Array.isArray(value.portLabels)?value.portLabels.slice(0,32).map(l=>String(l).slice(0,6)):[]};
 }
 try{localStorage.setItem(customKey,JSON.stringify(customSymbols));}catch{}
}

const groups = [
 ['Питание и ввод', [
  ['ac','Однофазное питание','L'],['three','Трёхфазное питание','X'],
  ['earth','Заземление PE','PE'],['neutral','Нейтраль N','N']
 ]],
 ['Аппараты защиты и отключения', [
  ['breaker','Автоматический выключатель','QF'],['disconnector','Разъединитель / рубильник','QS'],
  ['fuse','Предохранитель','FU'],['motorBreaker','Автомат защиты двигателя','QF'],
  ['rcd','УЗО (условное обозначение)','QF']
 ]],
 ['Коммутация и управление', [
  ['no','Контакт замыкающий (НО)','K'],['nc','Контакт размыкающий (НЗ)','K'],
  ['change','Переключающий контакт','K'],['pass','Переключатель с нейтралью','SA'],
  ['switch','Выключатель / переключатель','SA'],['start','Кнопка «Пуск» (НО)','SB'],
  ['stop','Кнопка «Стоп» (НЗ)','SB'],['emergency','Кнопка аварийного останова','SB'],
  ['lightButton','Кнопка с подсветкой','SB'],['latchNo','Кнопка НО с фиксацией','SB'],
  ['latchNc','Кнопка НЗ с фиксацией','SB'],['limitNo','Концевой выключатель НО','SQ'],
  ['limitNc','Концевой выключатель НЗ','SQ']
 ]],
 ['Реле и магнитная аппаратура', [
  ['power','Контактор (силовые контакты)','KM'],['coil','Катушка реле','KA'],
  ['km','Катушка контактора','KM'],['timer','Реле времени','KT'],
  ['pulse','Импульсное реле','KI'],['thermal','Тепловое реле','KK'],
  ['thermalNc','Контакт НЗ теплового реле 95–96','KK'],
  ['thermalNo','Контакт НО теплового реле 97–98','KK'],
  ['voltage','Реле напряжения','KV'],['phaseRelay','Реле контроля фаз','KV'],
  ['photoRelay','Фотореле','KV']
 ]],
 ['Нагрузка и сигнализация', [
  ['motor','Электродвигатель трёхфазный','M'],['lamp','Сигнальная лампа','HL'],
  ['bell','Звонок','HA'],['siren','Сирена','HA']
 ]],
 ['Соединения', [
  ['terminal','Клемма','XT'],['terminalPe','Клемма PE','XT'],['junction','Узел соединения','']
 ]]
];

const kinds = Object.fromEntries(groups.flatMap(g=>g[1].map(([key,label,prefix])=>[key,{label,prefix}])));
kinds.junction={label:'Узел',prefix:''};
const kindOf = type => kinds[type] || (customDef(type)?{...customDef(type),label:customDef(type).name||'Пользовательское УГО'}:{label:'Пользовательское УГО',prefix:'UGO'});

const momentary = ['start','stop','lightButton','emergency'];
const manual = [...momentary,'latchNo','latchNc','pass','switch','breaker','disconnector','thermal','limitNo','limitNc'];
const normallyClosed = ['nc','stop','latchNc','thermalNc','limitNc'];
const buttonTypes = [...momentary,'latchNo','latchNc'];
const sources = ['ac','three'];
const coils = ['coil','km','timer','pulse','voltage','phaseRelay'];
const loads = ['motor','lamp','bell','siren',...coils];
const multipole = ['breaker','disconnector','motorBreaker','rcd','power','thermal'];
const colors = {ink:'#25354f',live:'#079458',fault:'#d62c46',blue:'#2457db'};

const path = d => '<path d="'+d+'"/>';
const circle = (x,y,r) => '<circle cx="'+x+'" cy="'+y+'" r="'+r+'"/>';
const txt = (x,y,t,size=12,anchor='middle') => '<text class="symbolText" x="'+x+'" y="'+y+'" font-size="'+size+'" text-anchor="'+anchor+'">'+esc(t)+'</text>';
const esc = value => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const uid = () => Math.random().toString(36).slice(2,11);
const snap = n => Math.round(n/(window.uiSettings?.grid||10))*(window.uiSettings?.grid||10);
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
 if(isCustomType(t)){
  const d=customDef(t), top=Math.max(0,Math.min(8,Number(d.portsTop)||0)), bottom=Math.max(0,Math.min(8,Number(d.portsBottom)||0)),left=Math.max(0,Math.min(8,Number(d.portsLeft)||0)),right=Math.max(0,Math.min(8,Number(d.portsRight)||0));
  const make=(count,pos,offset,vertical=true)=>Array.from({length:count},(_,i)=>[vertical?(i-(count-1)/2)*30:pos,vertical?pos:(i-(count-1)/2)*30,(d.portLabels||[])[offset+i]||('X'+(offset+i+1))]);
  return [...make(top,-30,0),...make(bottom,30,top),...make(left,-45,top+bottom,false),...make(right,45,top+bottom+left,false)];
 }
 if(t==='junction') return [[0,0,'']];
 if(t==='earth') return [[0,-30,'PE']];
 if(t==='neutral') return [[0,-30,'N']];
 if(['lamp','bell','siren','lightButton','photoRelay','phaseRelay','terminal','terminalPe'].includes(t)) return [[0,-30,t==='terminalPe'?'PE':'1'],[0,30,'2']];
 if(t==='ac') return [[0,20,'L'],[20,20,'N']];
 if(t==='three') return span(4).map((x,i)=>[x,20,['L1','L2','L3','N'][i]]);
 if(t==='motor') return span(3).map((x,i)=>[x,-30,['U','V','W'][i]]);
 if(['breaker','disconnector','motorBreaker','rcd','power','thermal'].includes(t))
  return span(c.poles||3).flatMap((x,i)=>[[x,-30,2*i+1],[x,30,2*i+2]]);
 if(['change','pass'].includes(t)) return [[0,-30,'11'],[-20,30,'12'],[20,30,'14']];
 if(['thermalNc','limitNc'].includes(t)) return [[0,-30,'95'],[0,30,'96']];
 if(t==='thermalNo') return [[0,-30,'97'],[0,30,'98']];
 if(t==='timer') return [[0,-30,'A1'],[0,30,'A2'],[-40,0,'S']];
 if(coils.includes(t)) return [[0,-30,'A1'],[0,30,'A2']];
 if(t==='limitNo') return [[0,-30,'13'],[0,30,'14']];
 return [[0,-30,normallyClosed.includes(t)?'11':'13'],[0,30,normallyClosed.includes(t)?'12':'14']];
}

// Base symbol rendering (with lamp UGO update and no cross in breaker)
function symbol(c, active=false, closed=false) {
 const t=c.type, pins=ports(c);
 if(isCustomType(t)) return safeSvg(customDef(t).svg);
 if(t==='junction') return '<circle r="3.6" fill="currentColor"/>';
 if(t==='earth') return path('M0 -30V-10 M-12 10H12 M-8 15H8 M-4 20H4 M0 20V30');
 if(t==='neutral') return path('M0 -30V30')+txt(12,4,'N',12,'start');
 if(t==='terminal'||t==='terminalPe') return path('M0 -30V-8 M0 8V30')+circle(0,0,8)+(t==='terminalPe'?txt(0,4,'PE',8):'');
 if(t==='ac'||t==='three') return pins.map(([x,y,n])=>'<g transform="translate('+x+' 0)">'+path('M0 20V-7 M-6 0L0 -7L6 0')+'<g transform="translate(0 -18) rotate('+(-c.r)+')">'+txt(0,4,n,12)+'</g></g>').join('');
 if(t==='motor') return pins.map(([x,y],i)=>path('M'+x+' '+y+'V-16H'+(i-1)*12+'V'+(i===1?-19:-14))).join('')+circle(0,2,21)+txt(0,4,'M',16)+txt(0,16,'3~',10);
if(t==='lamp') return path('M0 -30V-15 M0 15V30 M-10 -10L10 10 M-10 10L10 -10')+circle(0,0,15);
 if(t==='bell') return path('M0 -30V-14 M-15 8H15 M-13 8V1A13 13 0 0 1 13 1V8 M0 8V14 M0 14V30')+circle(0,12,2);
 if(t==='siren') return path('M0 -30V-10 L12 10 H-12 Z M0 10V30');
 if(t==='lightButton') return path('M0 -30V-9 M0 9V30 M-10 -5L10 5 M-10 5L10 -5');
 if(t==='photoRelay') return path('M0 -30V-10 L10 0 L-10 0 V10 M-8 -4L-15 -10 M8 -4L-15 -10');
 if(t==='phaseRelay') return path('M0 -30V-10 M0 10V30')+'<rect x="-20" y="-10" width="40" height="20"/>'+txt(0,4,'ФАЗ',9);
 if(t==='emergency') return path('M0 -30V-13 M0 13V30 M-13 -13H13 M-10 -13V-5H10V-13')+path('M-8 -5H8');
 if(t==='limitNo'||t==='limitNc') return path('M0 -30V-10 M0 10V30 M0 -10L-12 8')+circle(-12,8,2)+(t==='limitNc'?path('M-5 3L5 13'):path(''));
 if(t==='disconnector') {
  const xs=span(c.poles||3);
  return xs.map(x=>'<g transform="translate('+x+' 0)">'+path('M0 -30V-9 M0 9V30 M0 -9L-12 8')+circle(-12,8,2)+'</g>').join('')+
   (xs.length>1?'<path d="M'+xs[0]+' 0H'+xs.at(-1)+'" stroke-dasharray="4 4"/>':'');
 }
 if(t==='motorBreaker'||t==='rcd') {
  const xs=span(c.poles||3);
  return xs.map(x=>'<g transform="translate('+x+' 0)">'+path('M0 -30V-9 M0 9V30 M0 -9L-12 8')+circle(-12,8,2)+'</g>').join('')+
   '<rect x="'+(xs[0]-13)+'" y="-18" width="'+(xs.at(-1)-xs[0]+26)+'" height="36" fill="none" stroke="currentColor" stroke-dasharray="3 3"/>'+
   txt(0,4,t==='rcd'?'IΔ':'M',10);
 }
 if(t==='fuse') return path('M0 -30V-10 M0 10V30')+'<rect x="-18" y="-10" width="36" height="20"/>';
 if(coils.includes(t)) return path('M0 -30V-10 M0 10V30')+'<rect x="-20" y="-10" width="40" height="20"/>'+
  (t==='timer'?txt(0,4,'t',14):t==='pulse'?txt(0,4,'↕',14):t==='voltage'?txt(0,4,'U',12):t==='phaseRelay'?txt(0,4,'ФАЗ',9):t==='km'?txt(0,4,'KM',10):t==='coil'?txt(0,4,'KA',10):'');
 if(t==='pass'||t==='change') return path('M0 -30V-11L'+(active?20:-20)+' 11 M-20 30V11 M20 30V11')+circle(-20,11,2)+circle(20,11,2);
 const xs=multipole.includes(t)?span(c.poles||3):[0];
 if(t==='thermal') return xs.map(x=>'<g transform="translate('+x+' 0)">'+path('M0 -30V-12 M0 12V30 M-5 -12H5V12H-5Z')+'</g>').join('')+(xs.length>1?'<path d="M'+xs[0]+' 0H'+xs.at(-1)+'" stroke-dasharray="4 4"/>':'');
 if(t==='thermalNo') return path('M0 -30V-9 M0 9V30 M0 -9L-12 8')+circle(-12,8,2);
 if(t==='thermalNc') return path('M0 -30V-9 M0 9V30 M0 -9L-12 8 M-4 3L4 13')+circle(-12,8,2);
 return xs.map((x)=>'<g transform="translate('+x+' 0)">'+
  path('M0 -30V-9 M0 9V30 M0 -9L'+(closed?'0 9':'-12 8'))+
  (normallyClosed.includes(t)?path('M-4 9H4'):'')+
  // breaker cross removed
  (buttonTypes.includes(t)?path('M-29 -5V5 M-29 0H-13'+(momentary.includes(t)?'':' M-29 5H-23V9')):'')+
  '</g>').join('')+(xs.length>1?'<path d="M'+xs[0]+' 0H'+xs.at(-1)+'" stroke-dasharray="3 4"/>':'');
}

// User extension patch layer (heater and symbol extensions)
kinds.heater={label:'Нагревательный элемент',prefix:'EK'};
groups.find(g=>g[0].startsWith('Нагрузка'))[1].push(['heater',kinds.heater.label,'EK']);
loads.push('heater');
manual.push('motorBreaker','rcd','fuse','emergency');
momentary.splice(momentary.indexOf('emergency'),1);
normallyClosed.push('emergency');

const basePorts=localPorts;
localPorts=c=>c.type==='heater'?[[0,-30,'1'],[0,30,'2']]:basePorts(c);

const baseSymbol=symbol;
const CONTACTS=['no','nc','start','stop','latchNo','latchNc','switch','breaker','disconnector','motorBreaker','rcd','power','limitNo','limitNc','thermalNo','thermalNc','emergency'];
symbol=(c,active=false,closed=false)=>{
 const t=c.type;
 if(t==='fuse')return path('M0 -30V30')+'<rect x="-7" y="-18" width="14" height="36"/>';
 if(t==='heater')return path('M0 -30V-18 M0 18V30 M-7 -6H7 M-7 6H7')+'<rect x="-7" y="-18" width="14" height="36"/>';
 if(t==='earth')return baseSymbol(c,active,closed)+circle(0,13,17);
 if(t==='timer')return baseSymbol(c,active,closed)+path('M-30 -10H-20 M-30 10H-20 M-30 -10V10 M-30 -10L-20 10 M-20 -10L-30 10');
 if(t==='thermal'){
  const xs=span(c.poles||3);
  return xs.map(x=>'<g transform="translate('+x+' 0)">'+path('M0 -30V-6H-9V6H0V30')+'<rect x="-15" y="-12" width="30" height="24"/></g>').join('');
 }
 if(!CONTACTS.includes(t))return baseSymbol(c,active,closed);
 const nc=normallyClosed.includes(t), auto=['breaker','motorBreaker','rcd'].includes(t);
 if((t==='breaker'||t==='disconnector')&&!running)closed=false;
 const xs=multipole.includes(t)?span(c.poles||3):[0];
 let d='M0 -30V-9 M0 9V30 ';
 d+=nc?'M0 -9H8 '+(closed?'M0 9L8 -11':'M0 9L15 -7'):(closed?'M0 9V-9':'M0 9L-11 -10');
 if(auto)d+=' M-4 -13L4 -5 M4 -13L-4 -5';
 if(t==='disconnector')d+=' M-5 -9H5';
 if(t==='power')d+=' M0 -17A4 4 0 0 0 0 -9';
 let extra='';
 if(auto)extra+=closed?'<rect x="-3" y="-3" width="6" height="6"/>':'<rect x="-8" y="-3" width="6" height="6"/>';
 if(buttonTypes.includes(t)){
  extra+=t==='emergency'?path('M-22 -7A7 7 0 0 0 -22 7Z'):path('M-18 -6H-22V6H-18');
  extra+='<path d="M-22 0H-4" stroke-dasharray="4 2"/>';
  if(!momentary.includes(t))extra+=path('M-15 0L-12 5L-9 0');
 }
 if(t.startsWith('limit'))extra+=path('M-5 -1L-13 1L-7 7');
 if(t.startsWith('thermal'))extra+=path('M-22 -5H-16V5H-10')+'<path d="M-10 0H-3" stroke-dasharray="3 2"/>';
 return xs.map(x=>'<g transform="translate('+x+' 0)">'+path(d)+extra+'</g>').join('')+
  (xs.length>1?'<path d="M'+(xs[0]-5)+' 0H'+(xs.at(-1)-5)+'" stroke-dasharray="5 3"/>':'')+
  (t==='rcd'?txt(xs.at(-1)+16,4,'IΔ',10):'');
};

// Редактор пользовательских УГО
let ugoDraw=null;
const ugoSnap=n=>Math.round(n/10)*10;

function ugoPoint(event){
 const canvas=document.getElementById('ugoPreview'),p=new DOMPoint(event.clientX,event.clientY).matrixTransform(canvas.getScreenCTM().inverse());
 return [ugoSnap(Math.max(-150,Math.min(150,p.x))),ugoSnap(Math.max(-100,Math.min(100,p.y)))];
}

function shapeSvg(shape){
 if(shape.kind==='line')return '<path d="M'+shape.x1+' '+shape.y1+'L'+shape.x2+' '+shape.y2+'"/>';
 if(shape.kind==='rect')return '<rect x="'+Math.min(shape.x1,shape.x2)+'" y="'+Math.min(shape.y1,shape.y2)+'" width="'+Math.abs(shape.x2-shape.x1)+'" height="'+Math.abs(shape.y2-shape.y1)+'"/>';
 if(shape.kind==='circle'){const r=Math.round(Math.hypot(shape.x2-shape.x1,shape.y2-shape.y1));return '<circle cx="'+shape.x1+'" cy="'+shape.y1+'" r="'+Math.max(5,r)+'"/>';}
 if(shape.kind==='arc'){const r=Math.max(5,Math.abs(shape.x2-shape.x1));return '<path d="M'+(shape.x1-r)+' '+shape.y1+'A'+r+' '+r+' 0 0 1 '+(shape.x1+r)+' '+shape.y1+'"/>';}
 return '';
}

function shapesSvg(){return (ugoDraw?.shapes||[]).map(shapeSvg).join('\n');}

function renderUgoPreview(){
 const preview=document.getElementById('ugoPreview');if(!preview)return;
 const top=Math.max(0,Number(document.getElementById('ugoTop')?.value)||0),bottom=Math.max(0,Number(document.getElementById('ugoBottom')?.value)||0);
 const grid='<defs><pattern id="ugoGrid" width="10" height="10" patternUnits="userSpaceOnUse"><path d="M10 0H0V10" fill="none" stroke="#d7e0e8" stroke-width=".6"/></pattern></defs><rect x="-160" y="-110" width="320" height="220" fill="url(#ugoGrid)"/><path d="M-150 0H150 M0-100V100" stroke="#9db2c5" stroke-width=".8"/>';
 const shapes=(ugoDraw?.shapes||[]).map((shape,index)=>'<g data-ugo-shape="'+index+'" class="ugo-shape '+(index===ugoDraw.selected?'selected':'')+'">'+shapeSvg(shape)+'</g>').join('');
 const left=Math.max(0,Number(document.getElementById('ugoLeft')?.value)||0),right=Math.max(0,Number(document.getElementById('ugoRight')?.value)||0);
 const ports=[...Array(top)].map((_,i)=>'<line x1="'+((i-(top-1)/2)*30)+'" y1="-50" x2="'+((i-(top-1)/2)*30)+'" y2="-30" class="ugo-port"/>').join('')+[...Array(bottom)].map((_,i)=>'<line x1="'+((i-(bottom-1)/2)*30)+'" y1="30" x2="'+((i-(bottom-1)/2)*30)+'" y2="50" class="ugo-port"/>').join('')+[...Array(left)].map((_,i)=>'<line x1="-65" y1="'+((i-(left-1)/2)*30)+'" x2="-45" y2="'+((i-(left-1)/2)*30)+'" class="ugo-port"/>').join('')+[...Array(right)].map((_,i)=>'<line x1="45" y1="'+((i-(right-1)/2)*30)+'" x2="65" y2="'+((i-(right-1)/2)*30)+'" class="ugo-port"/>').join('');
 preview.innerHTML=grid+shapes+ports+(ugoDraw?.drag?'<g class="ugo-draft">'+shapeSvg(ugoDraw.drag)+'</g>':'');
}

function bindUgoCanvas(){
 const canvas=document.getElementById('ugoPreview');if(!canvas||canvas.dataset.bound)return;
 canvas.dataset.bound='1';
 canvas.addEventListener('pointerdown',event=>{
  const tool=ugoDraw.tool;
  if(tool==='select'){
   const hit=event.target.closest?.('[data-ugo-shape]');ugoDraw.selected=hit?Number(hit.dataset.ugoShape):-1;renderUgoPreview();return;
  }
  const p=ugoPoint(event);ugoDraw.drag={kind:tool,x1:p[0],y1:p[1],x2:p[0],y2:p[1]};canvas.setPointerCapture(event.pointerId);renderUgoPreview();
 });
 canvas.addEventListener('pointermove',event=>{if(!ugoDraw.drag)return;const p=ugoPoint(event);ugoDraw.drag.x2=p[0];ugoDraw.drag.y2=p[1];renderUgoPreview();});
 const finish=event=>{if(!ugoDraw.drag)return;const shape=ugoDraw.drag;if(Math.abs(shape.x2-shape.x1)+Math.abs(shape.y2-shape.y1)>=10){ugoDraw.shapes.push(shape);ugoDraw.selected=ugoDraw.shapes.length-1;}ugoDraw.drag=null;renderUgoPreview();};
 canvas.addEventListener('pointerup',finish);canvas.addEventListener('pointercancel',finish);
}

function shapesFromLegacy(svg){
 const shapes=[];let match;
 const rect=/<rect[^>]*x="?(-?\d+)"?[^>]*y="?(-?\d+)"?[^>]*width="?(\d+)"?[^>]*height="?(\d+)"?/g;
 while((match=rect.exec(svg||'')))shapes.push({kind:'rect',x1:+match[1],y1:+match[2],x2:+match[1]+ +match[3],y2:+match[2]+ +match[4]});
 const circle=/<circle[^>]*cx="?(-?\d+)"?[^>]*cy="?(-?\d+)"?[^>]*r="?(\d+)"?/g;
 while((match=circle.exec(svg||'')))shapes.push({kind:'circle',x1:+match[1],y1:+match[2],x2:+match[1]+ +match[3],y2:+match[2]});
 const lines=/<path[^>]*d="M(-?\d+) (-?\d+)L(-?\d+) (-?\d+)"/g;
 while((match=lines.exec(svg||'')))shapes.push({kind:'line',x1:+match[1],y1:+match[2],x2:+match[3],y2:+match[4]});
 return shapes.length?shapes:[{kind:'rect',x1:-30,y1:-20,x2:30,y2:20}];
}

function openCustomEditor(existingId=''){
 const existing=existingId?customSymbols[existingId]:null;
 ugoDraw={tool:'select',selected:-1,drag:null,shapes:structuredClone(existing?.shapeData?.length?existing.shapeData:shapesFromLegacy(existing?.svg||''))};
 const body='<p class="form-note">Рисуйте УГО по сетке. Выберите инструмент и протяните мышью по рабочему полю. Клеммы задаются отдельно сверху и снизу.</p><div class="ugo-meta"><label>Название УГО<input id="ugoName" value="'+esc(existing?.name||'Пользовательский элемент')+'" maxlength="32" required></label><label>Префикс обозначения<input id="ugoPrefix" value="'+esc(existing?.prefix||'UGO')+'" maxlength="6" required></label><label>Описание<input id="ugoDescription" value="'+esc(existing?.description||'Собственный макроэлемент')+'" maxlength="80"></label></div><div class="ugo-editor"><div class="ugo-drawing"><div class="ugo-toolbar"><button type="button" data-ugo-tool="select">Выбор</button><button type="button" data-ugo-tool="line">Линия</button><button type="button" data-ugo-tool="rect">Прямоугольник</button><button type="button" data-ugo-tool="circle">Окружность</button><button type="button" data-ugo-tool="arc">Дуга</button><button type="button" id="ugoDelete">Удалить</button><button type="button" id="ugoClear">Очистить</button></div><svg id="ugoPreview" viewBox="-160 -110 320 220" aria-label="Сетка редактора УГО"></svg></div></div><div class="ugo-meta"><label>Верхних выводов<input id="ugoTop" type="number" min="0" max="8" value="'+(existing?.portsTop??1)+'"></label><label>Нижних выводов<input id="ugoBottom" type="number" min="0" max="8" value="'+(existing?.portsBottom??1)+'"></label><label>Выводы по левому краю<input id="ugoLeft" type="number" min="0" max="8" value="'+(existing?.portsLeft??0)+'"></label><label>Выводы по правому краю<input id="ugoRight" type="number" min="0" max="8" value="'+(existing?.portsRight??0)+'"></label></div>';
 modal(existing?'Редактор пользовательского УГО':'Новое пользовательское УГО',body,'Сохранить',()=>{
  const name=document.getElementById('ugoName').value.trim(),prefix=document.getElementById('ugoPrefix').value.trim().toUpperCase(),svg=shapesSvg();
  if(!name||!prefix||!ugoDraw.shapes.length){document.getElementById('ugoName').reportValidity();return false;}
  const id=existingId||uid();
  customSymbols[id]={id,name,prefix,description:document.getElementById('ugoDescription').value.trim(),svg,shapeData:structuredClone(ugoDraw.shapes),portsTop:Math.max(0,Math.min(8,Number(document.getElementById('ugoTop').value)||0)),portsBottom:Math.max(0,Math.min(8,Number(document.getElementById('ugoBottom').value)||0)),portsLeft:Math.max(0,Math.min(8,Number(document.getElementById('ugoLeft').value)||0)),portsRight:Math.max(0,Math.min(8,Number(document.getElementById('ugoRight').value)||0))};
  localStorage.setItem(customKey,JSON.stringify(customSymbols));catalog();setAppStatus(name+' · УГО сохранено');
 });
 document.getElementById('dialogBody').querySelectorAll('[data-ugo-tool]').forEach(button=>button.onclick=()=>{ugoDraw.tool=button.dataset.ugoTool;renderUgoPreview();});
 const updateTools=()=>{
  document.getElementById('dialogBody').querySelectorAll('[data-ugo-tool]').forEach(btn=>{
   if(btn.dataset.ugoTool===ugoDraw.tool) btn.setAttribute('data-active','true');
   else btn.removeAttribute('data-active');
  });
 };
 document.getElementById('dialogBody').querySelectorAll('[data-ugo-tool]').forEach(button=>button.onclick=()=>{ugoDraw.tool=button.dataset.ugoTool;updateTools();renderUgoPreview();});
 updateTools();
 document.getElementById('ugoDelete').onclick=()=>{if(ugoDraw.selected>=0){ugoDraw.shapes.splice(ugoDraw.selected,1);ugoDraw.selected=-1;renderUgoPreview();}};
 document.getElementById('ugoClear').onclick=()=>{ugoDraw.shapes=[];ugoDraw.selected=-1;renderUgoPreview();};
 ['ugoTop','ugoBottom','ugoLeft','ugoRight'].forEach(id=>document.getElementById(id)?.addEventListener('input',renderUgoPreview));
 bindUgoCanvas();
 renderUgoPreview();
}

document.addEventListener('DOMContentLoaded',()=>{
 // Аппараты, которые раньше не проводили ток
 const proxy={disconnector:'breaker',motorBreaker:'breaker',rcd:'breaker',fuse:'switch',terminal:'switch',limitNo:'switch',limitNc:'latchNc',emergency:'latchNc',lightButton:'start'};
 const baseElectrical=electrical;
 electrical=outputs=>{
  const saved=[];
  for(const c of doc.parts){
   if(!proxy[c.type])continue;
   const rt=runtime.get(c.id);
   saved.push([c,c.type,rt,rt?.manual]);
   if(rt&&c.type==='fuse')rt.manual=!rt.manual; // manual = перегорел
   if(rt&&c.type==='terminal')rt.manual=true;
   c.type=proxy[c.type];
  }
  try{return baseElectrical(outputs);}
  finally{for(const [c,type,rt,m] of saved){c.type=type;if(rt)rt.manual=m;}}
 };

 // КЗ: отключаем защиту, которая устраняет замыкание
 const guard=['fuse','breaker','motorBreaker','rcd'];
 const baseCompute=compute;
 let warned=false;
 compute=(now,quiet)=>{
  const result=baseCompute(now,quiet);
  if(quiet||!running)return result;
  if(!model.fault){warned=false;return result;}
  const closed=doc.parts.filter(c=>guard.includes(c.type)&&(c.type==='fuse')!==!!runtime.get(c.id)?.manual);
  const flip=c=>{const rt=runtime.get(c.id);rt.manual=!rt.manual;};
  let tripped=closed.find(c=>{flip(c);const ok=!electrical(relayOutputs).fault;if(!ok)flip(c);return ok;});
  tripped=tripped?[tripped]:closed;
  if(tripped===closed){closed.forEach(flip);if(electrical(relayOutputs).fault){closed.forEach(flip);tripped=[];}}
  if(tripped.length){
   const names=tripped.map(c=>c.name).join(', ');
   addEvent('КЗ '+model.fault+': сработала защита '+names,now);
   setAppStatus('КЗ: отключено '+names);
   baseCompute(now);
  }else if(!warned){
   warned=true;
   modal('Короткое замыкание','<p>'+esc(model.fault)+'. Защита не отключает это замыкание. Добавьте автомат или предохранитель после источника.</p>');
  }
  return result;
 };

 const baseRun=run;
 run=()=>{
  baseRun();
  if(!running)return;
  for(const c of doc.parts)if(['disconnector','motorBreaker','rcd'].includes(c.type))runtime.get(c.id).manual=true;
  compute(performance.now());
 };

 // Проверка КЗ без запуска: исходное положение и переключение каждого аппарата по очереди
 function checkShort(){
  if(running)stop();
  const controls=doc.parts.filter(c=>manual.includes(c.type)&&!['fuse','thermal'].includes(c.type));
  const all=new Set(doc.parts.filter(c=>coils.includes(c.type)).map(tag));
  const found=[];
  for(const flipped of [null,...controls]){
   runtime=new Map(doc.parts.map(c=>[c.id,{manual:c===flipped?!c.initial:!!c.initial||['disconnector','motorBreaker','rcd'].includes(c.type)}]));
   for(const [on,label] of [[new Set(),'катушки без питания'],[all,'катушки включены']]){
    const f=electrical(on).fault;
    if(f){found.push((flipped?'Переключён '+flipped.name:'Исходное положение')+', '+label+': '+f);break;}
   }
  }
  runtime=new Map();
  modal('Проверка короткого замыкания',found.length?'<ul>'+found.map(s=>'<li>'+esc(s)+'</li>').join('')+'</ul>':'<p>Замыканий не найдено. Проверены одиночные переключения, их сочетания не проверяются.</p>');
 }

 // Звук
 const baseBell=bell;
 bell=on=>baseBell(uiSettings.sound!==false&&(on||!!(running&&!model?.fault&&doc.parts.some(c=>c.type==='siren'&&model?.active.has(c.id)))));
 function setSound(v){
  uiSettings.sound=v;localStorage.setItem(settingsKey,JSON.stringify(uiSettings));
  if(!v)bell(false);
  soundBox.checked=v;soundBtn.textContent=v?'Звук: вкл':'Звук: выкл';
 }

 // Монитор сигналов
 const panel=document.createElement('section');
 panel.id='monitor';panel.hidden=true;
 document.querySelector('.editor').append(panel);
 let shown='';
 function update(){
  if(panel.hidden)return;
  const rows=doc.parts.filter(c=>['motor','lamp','bell','siren','heater','km','fuse'].includes(c.type)).map(c=>{
   const on=running&&model?.active.has(c.id), blown=c.type==='fuse'&&running&&runtime.get(c.id)?.manual;
   const text=c.type==='fuse'?(blown?'Перегорел':'Исправен'):c.type==='motor'?(on?(model.reversed.has(c.id)?'Вращается назад':'Вращается вперёд'):'Стоит'):(on?'Включено':'Отключено');
   return '<button data-id="'+c.id+'" class="'+(on?'on ':'')+(blown?'bad ':'')+c.type+(model?.reversed.has(c.id)?' back':'')+'"><i></i><b>'+esc(c.name)+'</b><small>'+kindOf(c.type).label+'</small><span>'+text+'</span></button>';
  }).join('');
  const html='<header>Монитор сигналов</header>'+(rows||'<p>Добавьте на схему двигатель, лампу или звонок.</p>');
  if(html!==shown)panel.innerHTML=shown=html;
 }
 setInterval(update,200);
 const toggle=()=>{panel.hidden=!panel.hidden;update();};
 panel.onclick=e=>{const id=e.target.closest('[data-id]')?.dataset.id;if(id){selected=new Set([id]);render();properties();}};

 const bar=document.querySelector('.toolbar');
 const button=(label,fn)=>{const b=document.createElement('button');b.textContent=label;b.onclick=()=>{fn();b.blur();};bar.append(b);return b;};
 button('Монитор (M)',toggle);
 button('Проверить КЗ',checkShort);
 const soundBtn=button('',()=>setSound(uiSettings.sound===false));
 const label=document.createElement('label');
 label.innerHTML='<input type="checkbox"> Звук звонка и сирены';
 document.querySelector('[data-settings-page="workspace"]').append(label);
 const soundBox=label.firstChild;
 soundBox.onchange=()=>setSound(soundBox.checked);
 setSound(uiSettings.sound!==false);

 const tools=menuItems.tools;
 menuItems.tools=()=>[...tools(),['Монитор сигналов',toggle,'M'],['Проверить КЗ',checkShort]];
 addEventListener('keydown',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||!boardKey(e))return;
  if(e.code==='KeyM')toggle();
  if(e.code==='KeyV')setMode('select');
  if(e.code==='KeyW'&&!running)setMode('wire');
 });
 render();
});
