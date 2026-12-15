const ext=globalThis.browser||chrome;
async function expire(){
 const {until}=await ext.storage.local.get('until');
 if(until>Date.now()){await ext.alarms.create('finish',{when:until});return;}
 await ext.declarativeNetRequest.updateDynamicRules({removeRuleIds:[1]});
 await ext.storage.local.remove('until');
}
ext.runtime.onStartup.addListener(expire);
ext.alarms.onAlarm.addListener(a=>{if(a.name==='finish')expire();});
ext.runtime.onInstalled.addListener(async()=>{
 await expire();
 await ext.contextMenus.removeAll();
 for(const [id,label,context] of [['text','Save selected text','selection'],['image','Save image','image']])
  ext.contextMenus.create({id,title:label+' to HIGHHXAPP',contexts:[context]});
});
ext.contextMenus.onClicked.addListener(async(info,tab)=>{
 try{
  if(!await ext.permissions.contains({permissions:['nativeMessaging']}))throw Error('Save a note in the popup first to connect HIGHHXAPP.');
  let data={action:'save',title:tab.title,body:info.selectionText+'\n\n'+info.pageUrl};
  if(info.menuItemId==='image'){
   const [{result}]=await ext.scripting.executeScript({target:{tabId:tab.id},func:src=>{
    const img=Array.from(document.images).find(i=>i.currentSrc===src);
    if(!img||!img.naturalWidth||img.naturalWidth*img.naturalHeight>16000000)return '';
    const c=document.createElement('canvas');c.width=img.naturalWidth;c.height=img.naturalHeight;
    c.getContext('2d').drawImage(img,0,0);return c.toDataURL('image/jpeg',0.88);
   },args:[info.srcUrl]});
   if(!result||result.length>950000)throw Error('Image unavailable or too large. Try a screenshot.');
   data={action:'screenshot',image:result};
  }
  const result=await ext.runtime.sendNativeMessage('com.highhx.clipper',data);
  await ext.storage.local.set({notice:result.error||'Saved '+result.name});
 }catch(e){await ext.storage.local.set({notice:e.message});}
});
