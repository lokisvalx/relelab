'use strict';
let nativeFile=null, draftTimer=0, fileBusy=false, fileReady=false, savedSnapshot='';
const nativeStatus=$('saved');
const nativeButtons=[$('import'),$('saveScheme'),$('saveSchemeAs')];
function showFileStatus(message){
 nativeStatus.textContent=message;
 nativeStatus.title=message;
}
async function nativeRequest(action, body={}){
 const response=await fetch('api/'+action,{
  method:'POST',headers:{'Content-Type':'application/json','X-ReleLab':'desktop'},body:JSON.stringify(body)
 });
 if(!response.ok)throw Error('Не удалось связаться с приложением.');
 const result=await response.json();
 if(result.error)throw Error(result.error);
 return result;
}
function desktopDraft(data){
 if(!fileReady)return;
 clearTimeout(draftTimer);
 draftTimer=setTimeout(()=>{
  nativeRequest('draft',{data}).catch(()=>showFileStatus('Автосохранение недоступно'));
 },120);
 if(nativeFile)showFileStatus(nativeFile.name+(JSON.stringify(data)!==savedSnapshot?' · есть изменения':' · сохранено'));
 else showFileStatus('Черновик · без файла');
}
function desktopNewFile(){
 nativeFile=null;
 savedSnapshot='';
}
function nativeFileOperation(action){
 return async ()=>{
  if(fileBusy||!fileReady)return;
  fileBusy=true;
  nativeButtons.forEach(button=>{button.disabled=true;});
  try{await action();}
  catch(error){window.alert(error.message);}
  finally{
   fileBusy=false;
   nativeButtons.forEach(button=>{button.disabled=false;});
  }
 };
}
function loadNative(result){
 const loaded=validate(result.data);
 if(!loaded)throw Error('Формат файла не распознан. Выберите схему РелеЛаб.');
 replace(loaded);undo=[];redo=[];render();
 nativeFile=result.id?{id:result.id,name:result.name}:null;
 savedSnapshot=nativeFile?JSON.stringify(doc):'';
 if(nativeFile)showFileStatus(nativeFile.name+' · открыт');
 else showFileStatus('Черновик восстановлен');
}
const openNative=nativeFileOperation(async()=>{
 if(nativeFile&&JSON.stringify(doc)!==savedSnapshot&&!window.confirm('В открытом файле есть несохранённые изменения. Открыть другую схему?'))return;
 if(!nativeFile&&JSON.stringify(doc)!==savedSnapshot&&undo.length&&!window.confirm('Текущая схема ещё не сохранена в файл. Открыть другую схему?'))return;
 const result=await nativeRequest('open');
 if(!result.cancelled)loadNative(result);
});
function saveNative(saveAs){
 return nativeFileOperation(async()=>{
  const snapshot=JSON.stringify(doc);
  const result=await nativeRequest('save',{id:saveAs?'':nativeFile?.id??'',data:JSON.parse(snapshot)});
  if(result.cancelled)return;
  nativeFile={id:result.id,name:result.name};
  savedSnapshot=snapshot;
  showFileStatus(result.name+(snapshot===JSON.stringify(doc)?' · сохранено':' · есть изменения'));
 });
}
$('import').onclick=openNative;
$('saveScheme').onclick=saveNative(false);
$('saveSchemeAs').onclick=saveNative(true);
window.addEventListener('keydown',e=>{
 if(!e.ctrlKey||e.altKey||e.repeat||dialog.open||photoViewer.open||$('photoDialog').open)return;
 if(e.code==='KeyO'){e.preventDefault();openNative();}
 if(e.code==='KeyS'){e.preventDefault();saveNative(e.shiftKey)();}
});
document.addEventListener('click',e=>{
 const link=e.target.closest('a[href^="https://"]');
 if(!link)return;
 e.preventDefault();
 nativeRequest('external',{url:link.href}).catch(error=>window.alert(error.message));
});
$('desktopUpdates').onclick=()=>{
 modal('Обновление РелеЛаб','<p>На странице РелеЛаб скачайте актуальный установщик Windows. Сохраните схему, закройте приложение и запустите новый установщик поверх текущей версии.</p>','Открыть страницу',()=>{
  nativeRequest('external',{url:'https://rele-lab.hopefulkayak4.chatgpt.site/'}).catch(error=>window.alert(error.message));
 });
};
nativeButtons.forEach(button=>{button.disabled=true;});
nativeRequest('start').then(result=>{
 if(result.data)loadNative(result);
}).catch(error=>window.alert(error.message)).finally(()=>{
 fileReady=true;
 nativeButtons.forEach(button=>{button.disabled=false;});
 if(!nativeFile)showFileStatus('Черновик · без файла');
});
