'use strict';
let probes=[], journalStart=0;
const events=[];
const diagnostic = {
 hold:{
  title:'Двигатель не держит самоподхват',
  text:'Двигатель останавливается, когда отпускают SB2. Восстановите самоподхват. SB1 должна по-прежнему останавливать двигатель.',
  hints:['Проследите, откуда катушка KM1 получает фазу, пока нажата SB2.','После отпускания SB2 цепь должна замыкаться через вспомогательный контакт KM1.','Соедините нижний вывод НО контакта KM1 с узлом над катушкой KM1.']
 },
 phase:{
  title:'Двигатель не запускается',
  text:'Пускатель и сигнальная лампа работают, но двигатель не вращается. Найдите и устраните обрыв в силовой цепи.',
  hints:['После пуска проверьте потенциал каждого вывода двигателя мультиметром относительно N.','Для вращения на U, V и W нужны три разные фазы.','Проверьте линию от второго силового контакта KM1 до вывода V.']
 },
 thermal:{
  title:'Тепловая защита не останавливает двигатель',
  text:'После пуска выполните «Тест» на FR1. Исправьте цепь так, чтобы тепловое реле останавливало двигатель, а сброс не запускал его самопроизвольно.',
  hints:['Нагреватели FR1 стоят в силовой цепи. Контакт 95–96 должен влиять на ток катушки контактора.','Контакт FR1 должен прерывать обе ветви: пуск и самоподхват.','Уберите прямой провод от SB1 до узла ветвления и включите на его месте последовательный контакт 95–96.']
 },
 terminals:{
  title:'Подключите питание таймера',
  text:'Подайте питание от L1 и N на два вывода питания КТ1. Вход управления оставьте свободным.',
  hints:['Ищите обозначения выводов питания на карточке реле RT‑10.','Вход S — управляющий. В этой схеме цикл запускается по питанию.','Соедините L1 с A1, N с A2.']
 }
};
let lessonId='', hintIndex=0, lessonFeedback='';
function onLesson(){
 return Object.hasOwn(diagnostic,doc.training);
}
function refreshTools(){
 $('meter').setAttribute('aria-pressed',mode==='meter');
 $('measurePanel').hidden=mode!=='meter';
 if(mode==='meter')refreshMeter();
 if((doc.training??'')!==lessonId){lessonId=doc.training??'';hintIndex=0;lessonFeedback='';}
 $('lessonPanel').hidden=!onLesson();
 if(onLesson()){
  $('lessonName').textContent=diagnostic[lessonId].title;
  $('lessonText').textContent=diagnostic[lessonId].text;
  $('lessonFeedback').textContent=lessonFeedback;
 }
}
function dividerLimit(){
 return Math.min(100000,Math.floor((sheet.viewBox.baseVal.width-90)/10)*10);
}
function beginDivider(e,handle){
 if(e.button!==0)return;
 dividerDrag={start:coords(e)[0],value:doc.divider??400,limit:dividerLimit(),moved:false};
 handle.setPointerCapture(e.pointerId);
}
function changeDivider(value,limit){
 const next=Math.max(90,Math.min(limit,snap(value)));
 if(next===(doc.divider??400))return false;
 if(!dividerDrag?.moved)checkpoint();
 if(dividerDrag)dividerDrag.moved=true;
 doc.divider=next;render();
 return true;
}
function dragDivider(e){
 if(dividerDrag)changeDivider(dividerDrag.value+coords(e)[0]-dividerDrag.start,dividerDrag.limit);
}
function finishDivider(){
 if(dividerDrag?.moved)save();
 dividerDrag=null;
}
function probePin(endpoint){
 if(probes.length===2)probes=[];
 probes.push(endpoint);
 render();
}
function measure(state,first,second,scheme){
 const a=state.terminalState(first),b=state.terminalState(second);
 if(!a||!b)return 'Вывод недоступен';
 if(a.potentials.length>1||b.potentials.length>1)return 'КЗ на измеряемой цепи';
 if(a.net===b.net)return '0 В · общий узел';
 if(a.idleAC&&b.idleAC&&!a.potentials.length&&!b.potentials.length)return '0 В AC';
 if(!a.potentials.length||!b.potentials.length)return 'Нет опорного потенциала';
 const [pos]=a.potentials,[neg]=b.potentials;
 if(pos.startsWith('AC ')&&neg.startsWith('AC ')){
  const voltage=pos===neg?0:(pos==='AC N'||neg==='AC N'?1:Math.sqrt(3))*(scheme.mains??230);
  return Math.round(voltage)+' В AC';
 }
 if(pos.startsWith('DC ')&&neg.startsWith('DC ')&&pos.slice(0,-2)===neg.slice(0,-2)){
  const source=scheme.parts.find(c=>c.type==='dc'&&potential(c,0).slice(0,-2)===pos.slice(0,-2));
  const volts=pos===neg?0:(pos.endsWith('+')?1:-1)*(source?.voltage??24);
  return volts+' В DC';
 }
 return 'Нет общего источника в модели';
}
function probeLabel([id,index]){
 const c=get(id);
 return c?(c.name||'Узел')+' · '+(ports(c)[index]?.[2]||'вывод '+(index+1)):'Вывод';
}
function refreshMeter(){
 let text='Щёлкните по двум выводам на листе.';
 if(probes.length===1)text='Красный щуп: '+probeLabel(probes[0])+'. Выберите второй вывод.';
 if(probes.length===2)text=probes.map(probeLabel).join(' ↔ ')+' · '+(running&&model?measure(model,...probes,doc):'Запустите симуляцию для измерения.');
 const output=$('measureText');
 if(output.textContent!==text)output.textContent=text;
}
function addEvent(text,now,group){
 const entry={text,time:Math.max(0,now-journalStart),group};
 if(group&&events.at(-1)?.group===group)events[events.length-1]=entry;
 else events.push(entry);
 if(events.length>120)events.shift();
 if(!$('journalPanel').hidden)renderJournal();
}
function renderJournal(){
 $('journalEntries').innerHTML=events.length?events.slice().reverse().map(({text,time})=>
  '<li><time>'+((time/1000).toFixed(2)).replace('.',',')+' с</time><span>'+esc(text)+'</span></li>').join(''):'<li>Запустите симуляцию.</li>';
}
function logChanges(before,after,now){
 if(before?.fault!==after.fault&&after.fault)addEvent('КЗ · '+after.fault,now);
 if(before?.fault&&!after.fault)addEvent('КЗ устранено',now);
 if(after.unstable&&!before?.unstable)addEvent('Неустойчивое состояние контактов',now);
 const contact=['no','nc','thermalNc','power','change'];
 const order=['thermal','thermalNc','voltage','coil','km','pulse','timer','no','nc','change','power','motor','lamp','bell'];
 for(const type of order){
  for(const c of doc.parts){
   if(c.type!==type)continue;
   const field=contact.includes(type)&&type!=='change'?'closed':'active';
   const on=after[field].has(c.id);
   if(before?before[field].has(c.id)===on:!on||type==='thermalNc'||type==='nc')continue;
   const description=field==='closed'?(on?'замкнут':'разомкнут'):
    type==='thermal'?(on?'сработало':'сброшено'):
    type==='motor'?(on?'вращается':'остановлен'):
    type==='lamp'||type==='bell'?(on?'включён':'выключен'):
    type==='change'?(on?'11–14':'11–12'):(on?'сработало':'отпустило');
   addEvent(c.name+' · '+kinds[type].label+' · '+description,now);
  }
 }
}
const connect=(scheme,a,i,b,j,bends=[])=>scheme.wires.push({id:uid(),a:[a.id,i],b:[b.id,j],bends});
function lessonScheme(which){
 if(which==='terminals'){
  const parts=[defaultPart('ac',{name:'L1',x:490,y:110}),defaultPart('timer',{name:'KT1',x:490,y:245}),defaultPart('ac',{name:'N',phase:'N',r:180,x:490,y:365})];
  return {title:diagnostic[which].title,parts,wires:[]};
 }
 const scheme=example();
 scheme.title=diagnostic[which].title;
 const part=type=>scheme.parts.find(c=>c.type===type);
 if(which==='hold')scheme.wires=scheme.wires.filter(w=>key(w.a)!==key([part('no').id,1]));
 if(which==='phase')scheme.wires=scheme.wires.filter(w=>key(w.b)!==key([part('motor').id,1]));
 if(which==='thermal'){
  const relay=defaultPart('thermal',{name:'FR1',x:160,y:395});
  const nc=defaultPart('thermalNc',{name:'FR1',x:480,y:230});
  const motor=part('motor'),power=part('power'),stopButton=part('stop');
  motor.y=515;
  part('start').y=340;part('no').y=340;
  const upper=scheme.parts.find(c=>c.type==='junction'&&c.y===225);
  upper.y=290;
  const lower=scheme.parts.find(c=>c.type==='junction'&&c.y===335);
  lower.y=390;
  for(const c of scheme.parts.filter(c=>['km','lamp'].includes(c.type)||c.y===453||c.phase==='N'))c.y+=70;
  for(const w of scheme.wires)for(const bend of w.bends){
   if(bend[1]===225)bend[1]=290;
   if(bend[1]===335)bend[1]=390;
   if(bend[1]===453)bend[1]=523;
  }
  stopButton.y=155;
  scheme.wires.find(w=>w.a[0]===stopButton.id&&w.b[0]===upper.id).bends=[[437,185],[437,290]];
  scheme.wires=scheme.wires.filter(w=>w.b[0]!==motor.id);
  scheme.parts.push(relay,nc);
  for(let i=0;i<3;i++){connect(scheme,power,2*i+1,relay,2*i);connect(scheme,relay,2*i+1,motor,i);}
 }
 return scheme;
}
function tryCircuit(scheme,exercise){
 const previous={doc,runtime,relayOutputs};
 try{
  doc=structuredClone(scheme);
  runtime=new Map(doc.parts.map(c=>[c.id,{manual:!!c.initial}]));
  relayOutputs=new Set();
  let now=0;
  const step=()=>compute(now+=40,true);
  return exercise({
   scheme:doc,
   part:(type,name)=>doc.parts.find(c=>c.type===type&&(!name||tag(c)===name)),
   set:(part,value)=>{if(part)runtime.get(part.id).manual=value;},
   step
  });
 }finally{
  ({doc,runtime,relayOutputs}=previous);
 }
}
function gradeLesson(which,scheme){
 return tryCircuit(scheme,({part,set,step})=>{
  const initial=step();
  if(initial.fault||initial.unstable)return 'Сначала устраните КЗ или неустойчивое состояние.';
  if(which==='terminals'){
   const timer=part('timer','KT1');
   const l=timer&&initial.terminalState([timer.id,0]),n=timer&&initial.terminalState([timer.id,1]);
   return l?.potentials[0]==='AC L1'&&n?.potentials[0]==='AC N'&&initial.active.has(timer.id)
    ?'Зачтено. Питание подано на A1 и A2.':'Таймер пока не получает питание на нужных выводах.';
  }
  const motor=part('motor','M1'),start=part('start','SB2'),stop=part('stop','SB1');
  if(!motor||!start||!stop)return 'В схеме должны быть M1, SB2 и SB1.';
  const safe=state=>!state.fault&&!state.unstable;
  const running=state=>safe(state)&&state.active.has(motor.id);
  if(running(initial))return 'Двигатель запускается до нажатия SB2.';
  set(start,true);if(!running(step()))return 'Двигатель не запустился при нажатии SB2.';
  set(start,false);if(!running(step()))return 'Двигатель остановился после отпускания SB2.';
  set(stop,true);const stopped=step();set(stop,false);const released=step();
  if([stopped,released].some(state=>!safe(state)||state.active.has(motor.id)))return 'Проверьте останов по SB1 и состояние после её отпускания.';
  if(which==='thermal'){
   const relay=part('thermal','FR1');
   if(!relay)return 'Добавьте тепловое реле FR1.';
   set(start,true);step();set(start,false);
   if(!running(step()))return 'Перед испытанием FR1 двигатель должен работать.';
   set(relay,true);const tripped=step();
   if(tripped.active.has(motor.id)||tripped.fault||tripped.unstable)return 'Тепловое реле не остановило двигатель без КЗ.';
   set(start,true);const blocked=step();set(start,false);step();
   if(blocked.active.has(motor.id)||blocked.fault||blocked.unstable)return 'При сработавшем FR1 повторный пуск должен быть заблокирован.';
   set(relay,false);const reset=step();
   if(!safe(reset)||reset.active.has(motor.id))return 'Проверьте состояние схемы после сброса FR1.';
   set(start,true);if(!running(step()))return 'После сброса пуск по SB2 должен снова работать.';
  }
  return 'Зачтено. Схема прошла все этапы проверки.';
 });
}
function launchLesson(which){
 lessonId=which;hintIndex=0;lessonFeedback='';
 replace({...lessonScheme(which),training:which});
}
function trainingMenu(){
 const buttons=Object.entries(diagnostic).filter(([id])=>id!=='terminals').map(([id,item])=>
  '<button type="button" data-lesson="'+id+'">'+item.title+'</button>').join('');
 modal('Практикум','<div class="lessonList"><h3>Найди неисправность</h3>'+buttons+
  '<h3>Предскажи, что произойдёт</h3><button type="button" data-predict="hold">Отпускание кнопки «Пуск»</button><button type="button" data-predict="voltage">Снижение напряжения</button>'+
  '<h3>От схемы к аппарату</h3><button type="button" data-terminals="timer">Питание реле времени · A1/A2</button><button type="button" data-terminals="thermal">Тепловое реле · вспомогательный контакт</button></div>');
 const body=$('dialogBody');
 body.querySelectorAll('[data-lesson]').forEach(b=>{b.onclick=()=>{dialog.close();launchLesson(b.dataset.lesson);};});
 body.querySelectorAll('[data-predict]').forEach(b=>{b.onclick=()=>{dialog.close();prediction(b.dataset.predict);};});
 body.querySelectorAll('[data-terminals]').forEach(b=>{b.onclick=()=>{dialog.close();terminalQuiz(b.dataset.terminals);};});
}
function voltagePredictionScheme(){
 const scheme=example(),phase=scheme.parts.find(c=>c.type==='ac'&&c.phase==='L1'),neutral=scheme.parts.find(c=>c.type==='ac'&&c.phase==='N'),stopButton=scheme.parts.find(c=>c.type==='stop');
 const relay=defaultPart('voltage',{name:'KV1'}),contact=defaultPart('no',{name:'KV1'});
 scheme.parts.push(relay,contact);
 scheme.wires=scheme.wires.filter(w=>w.a[0]!==phase.id);
 connect(scheme,phase,0,relay,0);connect(scheme,neutral,0,relay,1);
 connect(scheme,phase,0,contact,0);connect(scheme,contact,1,stopButton,0);
 return scheme;
}
function runPrediction(which){
 const low=which==='voltage';
 return tryCircuit(low?voltagePredictionScheme():example(),({part,scheme,set,step})=>{
  const start=part('start');set(start,true);step();set(start,false);
  if(low)scheme.mains=175;
  const state=step();
  return [state.closed.has(part('no',low?'KV1':'KM1').id),state.active.has(part('motor').id)];
 });
}
function prediction(which){
 const low=which==='voltage';
 const question=low?'Сеть падает с 230 до 175 В при уставках KV1 190–250 В. Двигатель уже запущен, НО контакт KV1 включён последовательно с катушкой KM1.':'Двигатель пущен. Вы отпускаете SB2. Параллельно кнопке включён вспомогательный НО контакт KM1.';
 const contact=low?'KV1':'KM1';
 const body='<p>'+question+'</p><div class="quizFields"><label>НО контакт '+contact+'<select id="guessContact" required><option value="">Выберите состояние</option><option value="closed">Замкнут</option><option value="open">Разомкнут</option></select></label><label>Двигатель M1<select id="guessMotor" required><option value="">Выберите состояние</option><option value="on">Вращается</option><option value="off">Остановлен</option></select></label></div><output id="quizFeedback" aria-live="polite"></output>';
 modal('Прогноз и проверка',body,'Запустить проверку',()=>{
  const result=runPrediction(which);
  const pass=($('guessContact').value==='closed')===result[0]&&($('guessMotor').value==='on')===result[1];
  $('quizFeedback').textContent=(pass?'Прогноз совпал. ':'Проверьте прогноз. ')+contact+(result[0]?' замкнут, ':' разомкнут, ')+'M1 '+(result[1]?'вращается.':'остановлен.');
  return false;
 });
}
function terminalQuiz(type){
 const timer=type==='timer';
 const sample=defaultPart(type);
 const choices=timer?['S','A2','15','A1','16','18']:['97','95','96','98','1','2'];
 const correct=timer?['A1','A2']:['95','96'];
 const ask=timer?'Выберите два вывода питания на карте клемм RT‑10.':'Выберите два вывода нормально замкнутого вспомогательного контакта РТЭ.';
 const body=devicePhoto(sample)+'<p>'+ask+'</p><div class="trainingDiagram" aria-label="Карта клемм">'+choices.map(c=>'<button type="button" aria-pressed="false" data-terminal="'+c+'">'+c+'</button>').join('')+'</div><output id="quizFeedback" aria-live="polite"></output><button id="wireExercise" type="button" hidden>Открыть схему для подключения</button>';
 modal('От схемы к аппарату',body,'Проверить выводы',()=>{
  const selected=[...$('dialogBody').querySelectorAll('[data-terminal][aria-pressed=true]')].map(b=>b.dataset.terminal);
  const pass=selected.length===2&&correct.every(t=>selected.includes(t));
  $('quizFeedback').textContent=pass?'Верно. Теперь подключите эти клеммы на схеме.':selected.length!==2?'Выберите два вывода.':timer?'Проверьте обозначения питания. S — вход управления.':'Ищите НЗ пару; при срабатывании она размыкается.';
  $('wireExercise').hidden=!pass;
  return false;
 });
 $('dialogBody').querySelectorAll('[data-terminal]').forEach(b=>{b.onclick=()=>{
  b.setAttribute('aria-pressed',b.getAttribute('aria-pressed')!=='true');
  $('quizFeedback').textContent='';$('wireExercise').hidden=true;
 };});
 $('wireExercise').onclick=()=>{dialog.close();launchLesson(timer?'terminals':'thermal');};
}
function initEducation(){
 const handle=$('splitHandle');
 handle.addEventListener('pointerdown',e=>beginDivider(e,handle));
 handle.addEventListener('pointermove',dragDivider);
 handle.addEventListener('pointerup',finishDivider);
 handle.addEventListener('pointercancel',finishDivider);
 handle.addEventListener('keydown',e=>{
  const step=({ArrowLeft:-10,ArrowRight:10})[e.key];
  if(!step)return;
  e.preventDefault();
  if(changeDivider((doc.divider??400)+step,dividerLimit()))save();
 });
 $('meter').onclick=()=>{
  if(mode==='meter'){setMode('select');return;}
  if(!running)run();
  selected.clear();properties();setMode('meter');sheet.focus({preventScroll:true});
 };
 $('clearProbes').onclick=()=>{probes=[];render();};
 $('journal').onclick=()=>{
  const panel=$('journalPanel');panel.hidden=!panel.hidden;
  $('journal').setAttribute('aria-expanded',!panel.hidden);
  if(!panel.hidden)renderJournal();
 };
 $('clearJournal').onclick=()=>{events.length=0;renderJournal();};
 $('training').onclick=trainingMenu;
 $('checkLesson').onclick=()=>{if(onLesson()){lessonFeedback=gradeLesson(lessonId,doc);refreshTools();}};
 $('lessonHint').onclick=()=>{
  if(!onLesson())return;
  const hints=diagnostic[lessonId].hints;
  lessonFeedback=hints[Math.min(hintIndex++,hints.length-1)];refreshTools();
 };
}
