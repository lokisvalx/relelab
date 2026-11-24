'use strict';
(() => {
const dialog=$('photoDialog'), canvas=$('photoCanvas'), context=canvas.getContext('2d');
const form=$('photoSettings');
const photo={
 image:null, threshold:150, regions:[], selected:null, words:[], result:null, drag:null, generation:0, busy:false, title:'Схема по фотографии'
};
const status=message=>{$('photoStatus').textContent=message;};
const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
const quarter=[0,90,180,270];
const types=Object.keys(kinds).filter(t=>t!=='junction');
const orientation=(x,y,r)=>r===90?[-y,x]:r===180?[-x,-y]:r===270?[y,-x]:[x,y];
const pretty=region=>region.part?.name||region.suggest?.name||'Область '+(photo.regions.indexOf(region)+1);
const labelGroups={
 QF:['breaker'],KM:['km','power','no','nc','change'],KT:['timer','no','nc','change'],
 KV:['voltage','no','nc'],KI:['pulse','no','nc'],K:['coil','no','nc','change'],
 SB:['start','stop','latchNo','latchNc'],SA:['switch','pass'],FR:['thermal','thermalNc'],
 HL:['lamp'],EL:['lamp'],HA:['bell'],M:['motor'],G:['dc'],GB:['dc'],X:['three'],FU:[]
};
const translit={'К':'K','М':'M','Т':'T','В':'B','Н':'H','С':'C','А':'A','Р':'P','Ф':'F','Х':'X','Э':'E','У':'Y','Л':'L','П':'P','О':'O','І':'I'};
function designation(text){
 const name=[...text.toUpperCase().normalize('NFKC').replace(/[\s.,:;()\[\]_-]/g,'')].map(c=>translit[c]??c).join('');
 if(/^(?:L[123]|N)$/.test(name))return {name,types:['ac']};
 const result=name.match(/^([A-Z]{1,3})(\d{1,3})$/);
 if(!result||!Object.hasOwn(labelGroups,result[1]))return null;
 return {name,types:labelGroups[result[1]]};
}
const bounds=(type,poles,r)=>{
 let x=22,y=34;
 if(multipole.includes(type))x=(poles-1)*20+13;
 if(type==='timer')x=43;
 if(buttonTypes.includes(type))x=33;
 if(type==='motor'||type==='three')x=type==='motor'?44:68;
 if(type==='ac')x=12;
 if(type==='dc'||type==='change'||type==='pass')x=27;
 return r%180?[y,x]:[x,y];
};
function svgImage(body,width,height){
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+width+'" height="'+height+'" viewBox="0 0 '+width+' '+height+'"><style>.symbolText{fill:#111;stroke:none;font:12px sans-serif}</style>'+body+'</svg>';
 return new Promise((resolve,reject)=>{
  const img=new Image();img.onload=()=>resolve(img);img.onerror=reject;
  img.src='data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg);
 });
}
let templates;
async function prepareTemplates(){
 if(!templates)templates=(async()=>{
  const scratch=document.createElement('canvas');
  const ctx=scratch.getContext('2d',{willReadFrequently:true});
  const shapes=[];
  for(const type of types){
   for(const poles of (multipole.includes(type)?[1,2,3,4]:[1])){
    // Draw only the first two orientations. Reverse terminals can be corrected in the form.
    for(const r of [0,90]){
     const part=defaultPart(type,{poles,r});
     const [x,y]=bounds(type,poles,r);
     const raw=symbol(part,false,normallyClosed.includes(type)).replace(/<text\b[^>]*>.*?<\/text>/g,'');
     const body='<g transform="translate('+x+' '+y+') rotate('+r+')" fill="none" stroke="#111" stroke-width="2.8" stroke-linecap="round">'+raw+'</g>';
     const img=await svgImage(body,x*2,y*2);
     scratch.width=img.width;scratch.height=img.height;
     ctx.drawImage(img,0,0);
     const data=ctx.getImageData(0,0,img.width,img.height);
     const ink=PhotoTrace.inkFromRGBA(data.data,175);
     shapes.push({type,poles,r,w:img.width,h:img.height,pattern:PhotoTrace.signature(ink,img.width,img.height,{x:0,y:0,w:img.width,h:img.height})});
    }
   }
  }
  return shapes;
 })().catch(error=>{templates=null;throw error;});
 return templates;
}
function bestShapes(box,templateList,ink,allowed=[]){
 const pattern=PhotoTrace.signature(ink,canvas.width,canvas.height,box);
 const scores=[];
 for(const shape of templateList){
  if(allowed.length&&!allowed.includes(shape.type))continue;
  const proportions=Math.min((box.w/box.h)/(shape.w/shape.h),(shape.w/shape.h)/(box.w/box.h));
  const score=PhotoTrace.similarity(pattern,shape.pattern)*(.68+.32*proportions);
  scores.push({...shape,score});
 }
 return scores.sort((a,b)=>b.score-a.score);
}
const getInk=()=>PhotoTrace.inkFromRGBA(photo.image.data,photo.threshold);
function draw(){
 context.clearRect(0,0,canvas.width,canvas.height);
 if(!photo.image)return;
 context.putImageData(photo.image,0,0);
 const scale=Math.max(1,canvas.width/700);
 context.lineWidth=2*scale;
 const label=(text,x,y,color)=>{
  context.font='bold '+(12*scale)+'px system-ui';
  const w=context.measureText(text).width+8;
  context.fillStyle='#fff';context.fillRect(x,y-13*scale,w,17*scale);
  context.fillStyle=color;context.fillText(text,x+4,y);
 };
 if(photo.result){
  for(const net of photo.result.nets.filter(n=>n.enabled)){
   context.strokeStyle='#0a8470';
   for(const route of net.paths){
    context.beginPath();route.forEach((point,i)=>i?context.lineTo(point.x,point.y):context.moveTo(point.x,point.y));context.stroke();
   }
  }
 }
 if(photo.pendingWord){
  const w=photo.pendingWord;context.strokeStyle='#c26508';context.strokeRect(w.x,w.y,w.w,w.h);
 }
 const regions=photo.drag?.box?[...photo.regions,{box:photo.drag.box}]:photo.regions;
 for(const region of regions){
  const box=region.box;
  const color=region===photo.selected?'#2457db':region.part?'#078363':'#c26508';
  context.strokeStyle=color;context.strokeRect(box.x,box.y,box.w,box.h);
  if(region.id)label(pretty(region),box.x,Math.max(14*scale,box.y-3),color);
  if(region.part)for(const tip of pins(region)){
   context.fillStyle=color;context.beginPath();context.arc(tip.x,tip.y,3*scale,0,Math.PI*2);context.fill();
  }
 }
}
function refresh(){
 $('photoScan').disabled=!photo.image||photo.busy;
 $('photoTrace').disabled=photo.busy||!photo.regions.some(r=>r.part);
 $('photoWireSettings').hidden=!photo.image;
 $('photoOpen').disabled=photo.busy||!photo.result||!photo.regions.some(r=>r.part)||photo.regions.some(r=>!r.part);
 $('photoRegions').replaceChildren();
 for(const region of photo.regions){
  const button=document.createElement('button');button.type='button';
  button.textContent=pretty(region)+' · '+(region.part?kinds[region.part.type].label:region.suggest?.type?'проверить '+kinds[region.suggest.type].label:'указать вручную');
  button.setAttribute('aria-pressed',String(region===photo.selected));
  button.onclick=()=>select(region);
  $('photoRegions').append(button);
 }
 for(const word of photo.words.filter(w=>!w.used)){
  const button=document.createElement('button');button.type='button';
  button.textContent=word.designation.name+' · обвести вручную';
  button.onclick=()=>{photo.pendingWord=word;status('Обведите аппарат с обозначением '+word.designation.name+'.');draw();};
  $('photoRegions').append(button);
 }
 $('photoNets').replaceChildren();
 if(photo.result)for(const net of photo.result.nets){
  const label=document.createElement('label'),checkbox=document.createElement('input');
  checkbox.type='checkbox';checkbox.checked=net.enabled;
  checkbox.onchange=()=>{net.enabled=checkbox.checked;draw();};
  label.append(checkbox,net.terminals.map(t=>t.name+' / '+t.pin).join(' · '));
  $('photoNets').append(label);
 }
 draw();
}
function invalidate(){photo.result=null;}
function titleFrom(name){return name?.replace(/\.[^.]+$/,'').slice(0,100)||'Схема по фотографии';}
function setPhoto(img,name){
 const scale=Math.min(1,1400/Math.max(img.width,img.height));
 canvas.width=Math.max(1,Math.round(img.width*scale));canvas.height=Math.max(1,Math.round(img.height*scale));
 context.fillStyle='white';context.fillRect(0,0,canvas.width,canvas.height);
 context.drawImage(img,0,0,canvas.width,canvas.height);
 photo.image=context.getImageData(0,0,canvas.width,canvas.height);
 photo.title=titleFrom(name);
 photo.regions=[];photo.selected=null;photo.words=[];photo.pendingWord=null;photo.drag=null;photo.busy=false;
 photo.generation++;invalidate();editRegion();
 status('Распознайте обозначения или обведите аппараты на фото.');
 refresh();
}
async function loadImage(file){
 if(!file)return;
 if(!file.type?.startsWith('image/')||file.size>35_000_000){status('Выберите изображение размером до 35 МБ.');return;}
 try{
  const bmp=await createImageBitmap(file);
  try{setPhoto(bmp,file.name);}finally{bmp.close();}
 }catch{status('Не удалось открыть изображение. Попробуйте PNG, JPG или WebP.');}
}
function editRegion(){
 const region=photo.selected;
 form.hidden=!region;
 if(!region){form.replaceChildren();return;}
 const c=region.part||region.suggest||{};
 const first='<option value="">Выберите аппарат</option>';
 const typesList=groups.map(([label,list])=>'<optgroup label="'+esc(label)+'">'+list.map(([type,name])=>'<option value="'+type+'"'+(type===c.type?' selected':'')+'>'+esc(name)+'</option>').join('')+'</optgroup>').join('');
 form.innerHTML='<div class="fields"><label>Аппарат<select id="photoType" required>'+first+typesList+'</select></label><label>Обозначение<input id="photoName" maxlength="24" value="'+esc(c.name??'')+'" placeholder="Например KM1"></label><label>Поворот<select id="photoRotation">'+quarter.map(r=>'<option value="'+r+'"'+(r===(c.r??0)?' selected':'')+'>'+r+'°</option>').join('')+'</select></label><label id="photoPolesLabel">Полюса<select id="photoPoles">'+[1,2,3,4].map(n=>'<option value="'+n+'"'+(n===(c.poles??1)?' selected':'')+'>'+n+'</option>').join('')+'</select></label><label id="photoPhaseLabel">Проводник<select id="photoPhase">'+['L1','L2','L3','N'].map(phase=>'<option'+(phase===(c.phase??c.name)?' selected':'')+'>'+phase+'</option>').join('')+'</select></label></div><div class="photoActions"><button class="primary" type="submit">Подтвердить</button><button id="photoRemoveRegion" type="button">Удалить рамку</button></div>';
 const update=()=>{
  $('photoPolesLabel').hidden=!multipole.includes($('photoType').value);
  $('photoPhaseLabel').hidden=$('photoType').value!=='ac';
 };
 $('photoType').onchange=update;update();
 $('photoRemoveRegion').onclick=()=>{
  if(region.word)region.word.used=false;
  photo.regions=photo.regions.filter(r=>r!==region);photo.selected=null;invalidate();editRegion();refresh();
 };
}
function select(region){
 photo.selected=region;editRegion();refresh();
}
function uniqueName(type){
 const prefix=kinds[type].prefix||'X';
 let i=1;
 while(photo.regions.some(r=>r.part?.name===prefix+i))i++;
 return prefix+i;
}
form.onsubmit=e=>{
 e.preventDefault();
 const type=$('photoType').value;
 if(!types.includes(type)||!photo.selected)return;
 const phase=$('photoPhase').value;
 const name=$('photoName').value.trim()||(type==='ac'?phase:uniqueName(type));
 const region=photo.selected;
 region.part=defaultPart(type,{name,r:Number($('photoRotation').value),poles:Number($('photoPoles').value),phase});
 invalidate();status('Аппарат подтверждён. Отметьте остальные или найдите соединения.');
 refresh();
};
function center(box){return {x:box.x+box.w/2,y:box.y+box.h/2};}
function overlap(a,b){
 return Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x)>Math.min(a.w,b.w)*.45&&Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y)>Math.min(a.h,b.h)*.45;
}
function nearDesignation(box){
 const pos=center(box);
 return photo.words.map(w=>({word:w,dist:Math.hypot(center(w).x-pos.x,center(w).y-pos.y)}))
 .filter(w=>w.dist<Math.max(50,box.w*1.6,box.h*1.4)).sort((a,b)=>a.dist-b.dist)[0]?.word;
}
async function suggestRegion(region){
 const generation=photo.generation;
 try{
  const templateList=await prepareTemplates();
  if(generation!==photo.generation||!photo.regions.includes(region)||region.part)return;
  const word=region.word??nearDesignation(region.box), ink=getInk();
  const ranked=bestShapes(region.box,templateList,ink,word?.designation.types??[]);
  const best=ranked[0];
  const type=best?.score>.34?best.type:word?.designation.types.length===1?word.designation.types[0]:'';
  region.suggest={type,name:word?.designation.name??'',r:best?.r,poles:best?.poles};
  if(word){word.used=true;region.word=word;}
  if(photo.selected===region)editRegion();
  refresh();
  if(!type)status('Обозначение не распознано уверенно. Выберите аппарат вручную.');
 }catch{status('Сопоставление УГО недоступно. Выберите аппарат вручную.');}
}
function position(e){
 const rect=canvas.getBoundingClientRect();
 return {x:clamp((e.clientX-rect.left)*canvas.width/rect.width,0,canvas.width-1),y:clamp((e.clientY-rect.top)*canvas.height/rect.height,0,canvas.height-1)};
}
canvas.onpointerdown=e=>{
 if(!photo.image||e.button!==0)return;
 const point=position(e);
 photo.drag={start:point,box:null};
 canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
 if(!photo.drag)return;
 const a=photo.drag.start,b=position(e);
 photo.drag.box={x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x),h:Math.abs(a.y-b.y)};
 draw();
};
canvas.onpointerup=e=>{
 if(!photo.drag)return;
 const {box,start}=photo.drag;photo.drag=null;
 if(!box||box.w<7||box.h<7){
  const hit=photo.regions.slice().reverse().find(r=>start.x>=r.box.x&&start.x<=r.box.x+r.box.w&&start.y>=r.box.y&&start.y<=r.box.y+r.box.h);
  if(hit){select(hit);return;}
  const r=Math.min(22,canvas.width/12,canvas.height/12);
  const newBox={x:clamp(start.x-r,0,canvas.width-2*r),y:clamp(start.y-r,0,canvas.height-2*r),w:r*2,h:r*2};
  addRegion(newBox);
 }else addRegion(box);
};
canvas.onpointercancel=()=>{photo.drag=null;draw();};
function addRegion(box){
 if(photo.regions.length>=150){status('Ограничение: 150 аппаратов на одно фото.');return;}
 const word=photo.pendingWord;photo.pendingWord=null;
 const region={id:uid(),box,suggest:word?{name:word.designation.name}:null,part:null,word};
 photo.regions.push(region);invalidate();select(region);suggestRegion(region);
}
function pins(region){
 const c=region.part,[w,h]=bounds(c.type,c.poles,c.r);
 const {x,y}=center(region.box), sx=region.box.w/(w*2),sy=region.box.h/(h*2);
 return ports(c).map(([px,py,pin],i)=>{
  const [rx,ry]=orientation(px,py,c.r);
  const side=Math.abs(rx)/w>Math.abs(ry)/h;
  const dx=side?Math.sign(rx):0,dy=side?0:Math.sign(ry);
  return {id:c.id,i,name:c.name,pin:pin||String(i+1),
   x:x+(dx?w*dx:rx)*sx,y:y+(dy?h*dy:ry)*sy,dx,dy,radius:clamp(Math.max(sx,sy)*12,7,24)};
 });
}
function fitConnectorLayout(region,verticalScale,horizontalScale,names){
 const c={...region.part};
 const {x,y}=center(region.box);
 c.x=Math.max(90,snap(75+x*horizontalScale));
 c.y=Math.max(80,snap(55+y*verticalScale));
 while(names.has(c.x+':'+c.y))c.x+=30;
 names.add(c.x+':'+c.y);
 return c;
}
function toDocument(){
 const scale=clamp(970/canvas.width,.83,1.6);
 const names=new Set();
 const parts=photo.regions.filter(r=>r.part).map(r=>fitConnectorLayout(r,scale,scale,names));
 const wires=[],junctions=new Map(),endpointPairs=new Set();
 function endpoint(point){
  if(point.terminal)return [point.terminal.id,point.terminal.i];
  if(!junctions.has(point)){
   const c=defaultPart('junction',{x:snap(75+point.x*scale),y:snap(55+point.y*scale)});
   junctions.set(point,c.id);parts.push(c);
  }
  return [junctions.get(point),0];
 }
 for(const net of photo.result.nets.filter(n=>n.enabled))for(const path of net.paths){
  const a=endpoint(path[0]),b=endpoint(path.at(-1));
  const pair=[key(a),key(b)].sort().join('|');
  if(key(a)===key(b)||endpointPairs.has(pair))continue;
  endpointPairs.add(pair);
  const bends=path.slice(1,-1).map(point=>[snap(75+point.x*scale),snap(55+point.y*scale)]);
  wires.push({id:uid(),a,b,bends:bends.slice(0,490)});
 }
 return {title:photo.title,parts,wires,divider:Math.max(90,snap(75+canvas.width*scale/2))};
}
function findConnections(){
 const confirmed=photo.regions.filter(r=>r.part);
 if(!confirmed.length)return;
 const masks=[...photo.regions.map(r=>r.box),...photo.words];
 const result=PhotoTrace.trace(getInk(),canvas.width,canvas.height,confirmed.flatMap(pins),masks);
 result.nets.forEach(net=>{net.enabled=true;});
 photo.result=result;
 status(result.tooMany?'Слишком много линий. Уменьшите порог или загрузите более чистое фото.':
  'Групп соединений: '+result.nets.length+'. Выводов без найденной связи: '+result.unconnected+'. Проверьте зелёные линии и отключите неверные группы.');
 refresh();
}
function guessUnlabeled(ink,shapes){
 const candidates=shapes.filter(t=>['lamp','motor','bell','coil'].includes(t.type));
 let count=0;
 for(const body of PhotoTrace.components(ink,canvas.width,canvas.height)){
  if(photo.regions.length>=150)break;
  const mid=center(body);
  let best=null;
  for(const [sx,sy] of [[1.15,1.6],[1.45,2.15],[2.1,3.15],[1.7,1.22],[3,2]]){
   const w=body.w*sx,h=body.h*sy;
   const box={x:mid.x-w/2,y:mid.y-h/2,w,h};
   if(box.x<0||box.y<0||box.x+w>canvas.width||box.y+h>canvas.height||photo.regions.some(r=>overlap(r.box,box)))continue;
   const guess=bestShapes(box,candidates,ink)[0];
   if(!best||guess.score>best.score)best={...guess,box};
  }
  if(best?.score>=.53){
   photo.regions.push({id:uid(),box:best.box,part:null,suggest:{type:best.type,name:'',r:best.r}});
   count++;
  }
 }
 return count;
}
let loadingOCR;
function loadOCR(){
 if(globalThis.Tesseract)return Promise.resolve(globalThis.Tesseract);
 if(!loadingOCR)loadingOCR=new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.src='ocr/tesseract.min.js';script.onload=()=>resolve(globalThis.Tesseract);
  script.onerror=()=>{script.remove();reject(Error('Не удалось загрузить распознавание текста'));};
  document.head.append(script);
 }).catch(error=>{loadingOCR=null;throw error;});
 return loadingOCR;
}
function readWords(blocks,factor){
 const words=[];
 for(const block of blocks??[])for(const paragraph of block.paragraphs??[])for(const line of paragraph.lines??[]){
  for(const word of line.words??[]){
   const a=word.bbox, code=designation(word.text??'');
   if(!a||!code||word.confidence<25||a.x1<=a.x0||a.y1<=a.y0)continue;
   words.push({designation:code,x:a.x0/factor,y:a.y0/factor,w:(a.x1-a.x0)/factor,h:(a.y1-a.y0)/factor});
  }
 }
 return words.slice(0,150);
}
function guessRegion(word,templateList,ink){
 const code=word.designation, mid=center(word), size=clamp(word.h,7,44);
 const usable=templateList.filter(t=>code.types.includes(t.type));
 let best;
 const makeBox=(x,y,w,h)=>({x:Math.round(x-w/2),y:Math.round(y-h/2),w:Math.round(w),h:Math.round(h)});
 for(const template of usable){
  for(const scale of [size*.68,size,1.4*size]){
   const w=clamp(scale*template.w/14,13,canvas.width/3),h=clamp(scale*template.h/14,14,canvas.height/3);
   const positions=[
    [word.x-w/2-size*.65,mid.y],[word.x-w/2-size,mid.y-size],
    [word.x+word.w+w/2+size*.65,mid.y],[mid.x,word.y+word.h+h/2+size*.2],
    [mid.x,word.y-h/2-size*.2]
   ];
   for(const [x,y] of positions){
    const box=makeBox(x,y,w,h);
    if(box.x<0||box.y<0||box.x+box.w>canvas.width||box.y+box.h>canvas.height)continue;
    const pattern=PhotoTrace.signature(ink,canvas.width,canvas.height,box);
    const score=PhotoTrace.similarity(pattern,template.pattern);
    if(!best||score>best.score)best={box,score,template};
   }
  }
 }
 if(best?.score>=.31){
  const {type,poles,r}=best.template;
  const facing=type==='ac'&&center(best.box).y<mid.y?180:r;
  return {id:uid(),box:best.box,part:null,word,suggest:{name:code.name,type:best.score>=.40||code.types.length===1?type:'',poles,r:facing}};
 }
 return null;
}
async function scan(){
 if(!photo.image||photo.busy)return;
 const generation=photo.generation;
 let worker;
 photo.busy=true;refresh();
 status('Загружаю распознавание надписей…');
 try{
  const ocr=await loadOCR();
  const assets=new URL('ocr/',document.baseURI);
  worker=await ocr.createWorker('eng+rus',1,{
   corePath:new URL('tesseract-core-lstm.wasm.js',assets).href,
   workerPath:new URL('worker.min.js',assets).href,
   langPath:assets.href,workerBlobURL:false,cacheMethod:'none'
  });
  if(generation!==photo.generation)return;
  await worker.setParameters({tessedit_pageseg_mode:'11'});
  status('Ищу надписи и аппараты рядом с ними…');
  const scratch=document.createElement('canvas');
  const factor=Math.min(2,2000/Math.max(canvas.width,canvas.height));
  scratch.width=canvas.width;scratch.height=canvas.height;
  scratch.getContext('2d').putImageData(photo.image,0,0);
  const large=document.createElement('canvas');
  large.width=Math.round(scratch.width*factor);large.height=Math.round(scratch.height*factor);
  large.getContext('2d').drawImage(scratch,0,0,large.width,large.height);
  const {data}=await worker.recognize(large,{}, {text:false,blocks:true});
  if(generation!==photo.generation)return;
  photo.words=readWords(data.blocks,factor);
  const shapes=await prepareTemplates();
  if(generation!==photo.generation)return;
  const ink=PhotoTrace.omit(getInk(),canvas.width,canvas.height,photo.words);
  let found=0;
  for(const word of photo.words){
   if(photo.regions.length>=150)break;
   const estimate=guessRegion(word,shapes,ink);
   if(!estimate||photo.regions.some(r=>overlap(r.box,estimate.box)))continue;
   word.used=true;photo.regions.push(estimate);found++;
  }
  found+=guessUnlabeled(ink,shapes);
  if(photo.regions.length&&!photo.selected){photo.selected=photo.regions[0];editRegion();}
  invalidate();
  status('Прочитано обозначений: '+photo.words.length+'. Найдено аппаратов: '+found+'. Проверьте рамки. Остальные аппараты обведите вручную.');
 }catch{
  if(generation===photo.generation)status('Распознавание текста не запустилось. Можно отметить аппараты вручную и найти провода.');
 }finally{
  try{await worker?.terminate();}catch{}
  if(generation===photo.generation){photo.busy=false;refresh();}
 }
}
$('photoImport').onclick=()=>dialog.showModal();
$('photoClose').onclick=()=>dialog.close();
$('photoFile').onchange=e=>{const f=e.target.files[0];e.target.value='';loadImage(f);};
$('photoChoose').onclick=()=>$('photoFile').click();
$('photoPaste').onclick=async()=>{
 try{
  const entries=await navigator.clipboard.read();
  for(const item of entries){
   const type=item.types.find(t=>t.startsWith('image/'));
   if(type){await loadImage(await item.getType(type));return;}
  }
  status('В буфере обмена нет изображения. Скопируйте фото и нажмите Ctrl+V.');
 }catch{status('Нажмите Ctrl+V в этом окне или выберите файл.');}
};
dialog.addEventListener('paste',e=>{
 const file=[...e.clipboardData.items].find(item=>item.type.startsWith('image/'))?.getAsFile();
 if(file){e.preventDefault();loadImage(file);}
});
dialog.ondragover=e=>{if(Array.from(e.dataTransfer.types).includes('Files'))e.preventDefault();};
dialog.ondrop=e=>{e.preventDefault();loadImage(e.dataTransfer.files[0]);};
$('photoScan').onclick=scan;
$('photoTrace').onclick=findConnections;
$('photoThreshold').oninput=e=>{photo.threshold=Number(e.target.value);invalidate();refresh();status('Порог изменён. Запустите поиск соединений снова.');};
$('photoOpen').onclick=()=>{
 if(!photo.result||photo.regions.some(r=>!r.part))return;
 const scheme=toDocument();
 if(!validate(scheme)){status('Не удалось создать схему. Сократите число элементов.');return;}
 dialog.close();replace(scheme);
};
$('photoDemo').onclick=async()=>{
 try{
  const sample=[
   defaultPart('ac',{name:'L1',phase:'L1',x:200,y:70}),
   defaultPart('lamp',{name:'HL1',x:200,y:220}),
   defaultPart('ac',{name:'N',phase:'N',x:200,y:365,r:180})
  ];
  const shapes=sample.map(c=>'<g transform="translate('+c.x+' '+c.y+')"><g transform="rotate('+c.r+')">'+symbol(c)+'</g>'+(c.type==='lamp'?txt(40,3,'HL1',12):'')+'</g>').join('');
  const img=await svgImage('<g fill="none" stroke="#111" stroke-width="2.2">'+path('M200 90V190 M200 250V345')+shapes+'</g>',420,430);
  setPhoto(img,'Демо — лампа');
  status('Отметьте два ввода и лампу. Нижний ввод N поверните на 180°. Затем найдите соединения.');
 }catch{status('Не удалось загрузить демонстрационный рисунок.');}
};
})();
