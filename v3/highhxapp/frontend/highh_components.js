/* Shared controls for the application shell. Icon paths use a 24px outline grid. */
const HIGHH_ICONS = {
  home:'<path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Z"/><path d="M9 21v-7h6v7"/>',
  book:'<path d="M4 5a3 3 0 0 1 3-3h13v19H7a3 3 0 0 1-3-3zm0 12a3 3 0 0 1 3-3h13M8 6h8"/>',
  code:'<path d="m8 6-6 6 6 6m8-12 6 6-6 6m-2-15-4 18"/>',
  database:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v7c0 4 16 4 16 0V5M4 12v7c0 4 16 4 16 0v-7"/>',
  spark:'<path d="M12 3l2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5zM5 3v4M3 5h4m12 12v4m-2-2h4"/>',
  board:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m6-16v16M5 8h2m4 0h2m4 0h2"/>',
  clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 2"/>',
  briefcase:'<rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V4h8v3M3 12a22 22 0 0 0 18 0m-11 2h4"/>',
  compass:'<circle cx="12" cy="12" r="9"/><path d="m16 8-3 5-5 3 3-5z"/>',
  wallet:'<path d="M20 8V5H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h15v-4M3 8h17a1 1 0 0 1 1 1v6h-5a3 3 0 0 1 0-6h5m-4 3h.01"/>',
  shapes:'<rect x="3" y="3" width="8" height="8" rx="1.5"/><circle cx="17" cy="8" r="4"/><path d="m8 14 5 7H3zm7 1h6v6h-6z"/>',
  people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-2a6 6 0 0 1 12 0v2m2-15a3 3 0 0 1 0 6m1 3a4 4 0 0 1 3 4v2"/>',
  package:'<path d="m12 3 9 5v8l-9 5-9-5V8zm-9 5 9 5 9-5m-9 5v8M7 5.8l10 5.5"/>',
  settings:'<circle cx="12" cy="12" r="3"/><path d="m10 3 4 0 .8 2.5 2 .9 2.3-1 2 3.5-1.8 2v2.2l1.8 2-2 3.5-2.3-1-2 .9-.8 2.5h-4l-.8-2.5-2-.9-2.3 1-2-3.5 1.8-2v-2.2l-1.8-2 2-3.5 2.3 1 2-.9z"/>',
  grid:'<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  search:'<circle cx="10.5" cy="10.5" r="6"/><path d="m15 15 5 5"/>',
  left:'<path d="m14 6-6 6 6 6"/>',right:'<path d="m10 6 6 6-6 6"/>',
  arrow:'<path d="M5 12h14m-5-5 5 5-5 5"/>',
  panel:'<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16"/>',
  expand:'<path d="M8 3H3v5m13-5h5v5m-5 13h5v-5m-13 5H3v-5"/>',
  star:'<path d="m12 3 2.7 5.5 6 .9-4.3 4.2 1 6-5.4-2.8-5.4 2.8 1-6-4.3-4.2 6-.9z"/>',
  pin:'<path d="M7 3h10m-8 0v7l-4 5h14l-4-5V3m-3 12v7"/>',
  close:'<path d="m6 6 12 12m0-12L6 18"/>',
  plus:'<path d="M12 5v14M5 12h14"/>',
  info:'<circle cx="12" cy="12" r="9"/><path d="M12 10v6m0-9h.01"/>'
};

function highhIcon(name,size=18){
  const node=document.createElementNS('http://www.w3.org/2000/svg','svg');
  Object.entries({viewBox:'0 0 24 24',width:size,height:size,fill:'none',stroke:'currentColor',
    'stroke-width':1.65,'stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}).forEach(([key,value])=>node.setAttribute(key,value));
  node.innerHTML=HIGHH_ICONS[name]||HIGHH_ICONS.grid;
  return node;
}
function highhElement(tag,options={}){
  const node=document.createElement(tag);
  if(options.className)node.className=options.className;
  if(options.text!==undefined)node.textContent=options.text;
  if(options.children)node.append(...options.children);
  for(const [key,value] of Object.entries(options.attrs||{}))node.setAttribute(key,value);
  return node;
}
function highhButton(label,action,options={}){
  const button=highhElement('button',{className:options.className||'hh-button',attrs:{type:'button'}});
  if(options.icon)button.append(highhIcon(options.icon,options.size));
  if(!options.iconOnly)button.append(highhElement('span',{text:label}));
  else{button.setAttribute('aria-label',label);button.title=label;}
  if(options.pressed!==undefined)button.setAttribute('aria-pressed',options.pressed);
  if(typeof action==='function'){
    let running=0;
    const failed=error=>toast(error?.message||String(error),5000);
    button.onclick=function(event){
      try{
        const result=action.call(this,event);
        if(!result||typeof result.then!=='function')return result;
        running++;
        button.setAttribute('aria-busy','true');
        return Promise.resolve(result).catch(failed).finally(()=>{
          if(!--running)button.removeAttribute('aria-busy');
        });
      }catch(error){failed(error);}
    };
  }
  return button;
}
function highhEmpty(title,description,action){
  return highhElement('div',{className:'hh-empty',children:[
    highhElement('strong',{text:title}),highhElement('p',{text:description}),...(action?[action]:[])
  ]});
}
