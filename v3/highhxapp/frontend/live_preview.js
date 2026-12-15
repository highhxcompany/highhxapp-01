/* Style-only changes update an isolated HTML preview without reconnecting its scripts. */
function updateLiveDocument(frame,text){
  const markup=new DOMParser().parseFromString(text,'text/html');
  const styles=Array.from(markup.querySelectorAll('style'));
  const css=styles.map(style=>style.textContent);
  for(const style of styles)style.textContent='';
  const normalized=markup.documentElement.outerHTML;
  if(frame.highhxLayout===normalized&&frame.highhxToken){
    frame.contentWindow?.postMessage({type:'highhx-style-update',token:frame.highhxToken,css},'*');
    return;
  }
  const token=crypto.randomUUID();
  frame.highhxToken=token;frame.highhxLayout=normalized;
  for(const [index,style] of styles.entries()){style.textContent=css[index];style.dataset.highhxStyle=String(index);}
  const bridge=markup.createElement('script');
  bridge.textContent=`
    window.addEventListener('message', event => {
      const message=event.data;
      if(event.source!==window.parent||message?.type!=='highhx-style-update'||message.token!==${JSON.stringify(token)}||!Array.isArray(message.css))return;
      const styles=document.querySelectorAll('style[data-highhx-style]');
      if(styles.length!==message.css.length)return;
      styles.forEach((style,index)=>{if(typeof message.css[index]==='string')style.textContent=message.css[index];});
    });`;
  markup.head.prepend(bridge);
  frame.srcdoc='<!doctype html>'+markup.documentElement.outerHTML;
}
