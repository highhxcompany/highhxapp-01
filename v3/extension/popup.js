const ext=globalThis.browser||chrome,$=id=>document.getElementById(id);
const status=text=>$('status').textContent=text;
const act=fn=>async()=>{try{await fn();}catch(e){status(e.message);}};
const tab=async()=>(await ext.tabs.query({active:true,currentWindow:true}))[0];
async function send(message){
  if(!await ext.permissions.contains({permissions:['nativeMessaging']})&&!await ext.permissions.request({permissions:['nativeMessaging']}))throw Error('Allow the HIGHHXAPP native messaging host for folder access.');
  const result=await ext.runtime.sendNativeMessage('com.highhx.clipper',message);
  if(result.error)throw Error(result.error);
  return result;
}
async function save(title,body){
  if(!body.trim())throw Error('Nothing to save.');
  const result=await send({action:'save',title,body});
  status('Saved '+result.name);
}
for(const id of ['page','selection'])$(id).onclick=act(async()=>{
  const t=await tab();
  if(!/^https?:/.test(t.url))throw Error('Choose an ordinary web page.');
  const [{result}]=await ext.scripting.executeScript({target:{tabId:t.id},func:only=>
    (only?String(getSelection()):document.body.innerText).slice(0,240000),args:[id==='selection']});
  if(!result.trim())throw Error('No text selected.');
  await save(t.title,t.url+'\n\n'+result);
});
for(const id of ['save','task'])$(id).onclick=act(async()=>{
 const value=$('note').value.trim();if(!value)throw Error('Enter some text.');
 await save(id==='task'?'Task':'Note',(id==='task'?'- [ ] ':'')+value);$('note').value='';
});
$('capture').onclick=act(async()=>{
 const image=await ext.tabs.captureVisibleTab(null,{format:'jpeg',quality:80});
 if(image.length>950000)throw Error('Capture exceeds native message size. Reduce the window size.');
 const result=await send({action:'screenshot',image});status('Saved '+result.name);
});
async function links(){
 const {bookmarks=[]}=await ext.storage.local.get('bookmarks');
 $('links').replaceChildren();
 for(const b of bookmarks){
  const li=document.createElement('li'),open=document.createElement('button'),del=document.createElement('button');
  open.textContent=b.title;open.onclick=()=>ext.tabs.create({url:b.url});
  del.textContent='Remove';del.onclick=act(async()=>{await ext.storage.local.set({bookmarks:bookmarks.filter(i=>i.url!==b.url)});await links();});
  li.append(open,del);$('links').append(li);
 }
}
$('bookmark').onclick=act(async()=>{
 const {url,title}=await tab();
 if(!/^https?:/.test(url)||new URL(url).username||new URL(url).password)throw Error('Unsupported bookmark.');
 const {bookmarks=[]}=await ext.storage.local.get('bookmarks');
 await ext.storage.local.set({bookmarks:[{url,title},...bookmarks.filter(b=>b.url!==url)]});
 await links();status('Bookmarked');
});
$('search').onkeydown=async e=>{
 if(e.key!=='Enter')return;
 await act(async()=>{
   const {matches}=await send({action:'search',term:e.target.value});
   $('results').replaceChildren();
   for(const name of matches){const li=document.createElement('li');li.textContent=name;$('results').append(li);}
   status(matches.length+' matching notes');
 })();
};
$('start').onclick=act(async()=>{
 const domains=$('sites').value.split(',').map(s=>s.trim().toLowerCase());
 const minutes=Number($('minutes').value);
 if(!Number.isInteger(minutes)||minutes<1||minutes>720||domains.length>50||domains.some(d=>!/^([a-z0-9-]+\.)+[a-z]{2,}$/.test(d)))throw Error('Enter valid domains and 1–720 minutes.');
 const until=Date.now()+minutes*60000;
 await ext.storage.local.set({until,domains});
 await ext.alarms.create('finish',{when:until});
 await ext.declarativeNetRequest.updateDynamicRules({removeRuleIds:[1],addRules:[{id:1,priority:1,action:{type:'block'},condition:{requestDomains:domains,resourceTypes:['main_frame']}}]});
 status('Focus ends '+new Date(until).toLocaleTimeString());
});
$('stop').onclick=act(async()=>{
 await ext.declarativeNetRequest.updateDynamicRules({removeRuleIds:[1]});
 await ext.storage.local.remove('until');await ext.alarms.clear('finish');status('Focus ended.');
});
act(links)();
act(async()=>{
 const {until,domains,notice}=await ext.storage.local.get(['until','domains','notice']);
 if(domains)$('sites').value=domains.join(', ');
 if(until&&until<=Date.now())$('stop').click();
 else if(until)status('Scheduled until '+new Date(until).toLocaleTimeString());
 else if(notice){status(notice);await ext.storage.local.remove('notice');}
})();
