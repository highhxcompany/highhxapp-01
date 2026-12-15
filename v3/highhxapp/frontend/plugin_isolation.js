/* The opaque frame owns a disposable worker. Only this host translates messages to app commands. */
const PluginIsolation=(()=>{
  const contexts=new Map();
  function bootstrap(){
    const defs=[],pending=new Map(),listeners={};
    let serial=0,context={},choices=[];
    function ask(kind,args){
      return new Promise((resolve,reject)=>{
        pending.set(++serial,{resolve,reject});
        postMessage({kind,args,id:serial});
      });
    }
    const Jot={
      version:1,plugin:d=>defs.push(d),toast:text=>postMessage({kind:'toast',text:String(text)}),
      text:()=>context.text||'',current:()=>context.note||null,
      on:(event,fn)=>(listeners[event]??=[]).push(fn),
      store:{get:(key,fallback)=>ask('get',[key,fallback]),set:(key,value)=>ask('set',[key,value])},
      insert:text=>ask('insert',[text]),openNote:path=>ask('open',[path]),
      run:(language,code,input='')=>ask('run',[language,code,input]),
      menu:(x,y,items)=>{choices=items;postMessage({kind:'menu',labels:items.map(i=>i.label)});},
      esc:s=>String(s).replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';')
    };
    self.Jot=self.highhxapp=Jot;
    self.onmessage=async({data:m})=>{
      try{
        if(m.reply){
          const pair=pending.get(m.reply);pending.delete(m.reply);
          if(pair)m.error?pair.reject(Error(m.error)):pair.resolve(m.value);
          return;
        }
        context=m.context||{};
        const d=defs[m.index],item=d[m.type];
        if(m.type==='buttons')await item[m.pos].onClick(Jot);
        else if(m.type==='slash')await item[m.pos].act();
        else if(m.type==='menu')await choices[m.pos].run();
        else if(m.type==='code'){
          const action=item[m.pos];
          if(!action.when||action.when(m.lang))await action.run({lang:m.lang,code:m.code,Jot});
        }else if(m.type==='home'||m.type==='settings'){
          const card={innerHTML:'',textContent:''};
          await item(card,Jot);
          postMessage({kind:'card',slot:m.slot,text:card.textContent,html:card.innerHTML});
        }else if(m.type==='onLoad'||m.type==='onUnload')await item?.(Jot);
        else{
          await item?.(m.note,Jot);
          for(const fn of listeners[m.type.slice(2).toLowerCase()]||[])await fn(m.note);
        }
      }catch(e){Jot.toast(e.message);}
      finally{postMessage({kind:'done',seq:m.seq});}
    };
    self.describe=()=>postMessage({kind:'ready',definitions:defs.map(d=>({
      id:d.id,name:d.name,desc:d.desc,home:!!d.home,settings:!!d.settings,
      buttons:(d.buttons||[]).map(b=>({title:b.title,icon:b.icon})),
      slash:(d.slash||[]).map(a=>({l:a.l,s:a.s,ins:a.ins})),
      code:(d.code||[]).map(a=>({id:a.id,label:a.label}))
    }))});
  }
  function relay(){
    addEventListener('message',e=>{
      if(e.source!==parent||!e.ports.length)return;
      const port=e.ports[0],url=URL.createObjectURL(new Blob([e.data],{type:'text/javascript'}));
      const worker=new Worker(url);
      URL.revokeObjectURL(url);
      port.onmessage=msg=>worker.postMessage(msg.data);
      worker.onmessage=msg=>port.postMessage(msg.data);
      worker.onerror=err=>port.postMessage({kind:'error',text:err.message});
    },{once:true});
  }
  function stop(file){contexts.get(file)?.dispose();}
  function load(file,source,api){
    stop(file);
    return new Promise((resolve,reject)=>{
      const frame=document.createElement('iframe'),{port1:port,port2}=new MessageChannel();
      const timers=new Map(),slots=new Map();
      let active=false,seq=0,slot=0,closed=false,asking=false,last=0;
      frame.hidden=true;frame.setAttribute('sandbox','allow-scripts');
      frame.srcdoc='<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\' blob:; worker-src blob:; connect-src \'none\'"><script>('+relay.toString()+')()<\x2fscript>';
      const dispose=()=>{
        closed=true;port.close();frame.remove();contexts.delete(file);
        for(const timer of timers.values())clearTimeout(timer);
        slots.clear();
      };
      contexts.set(file,{dispose});
      const fail=message=>{
        if(closed)return;
        dispose();reject(Error(message));
        if(active){api.removeFile(file);toast(file+' stopped · '+message);}
      };
      const watch=id=>timers.set(id,setTimeout(()=>fail('Plugin timed out'),10000));
      watch(0);
      frame.onload=()=>frame.contentWindow.postMessage('('+bootstrap.toString()+')();\n(()=>{\n'+source+'\n})();\nself.describe();','*',[port2]);
      document.body.append(frame);
      const call=(index,type,extra={},read=false)=>{
        if(closed)return;
        watch(++seq);
        const context=read?{text:api.text(),note:cur?{path:cur.path,title:cur.title}:null}:{};
        port.postMessage({index,type,seq,context,...extra});
      };
      const text=(value,max=160)=>typeof value==='string'?value.slice(0,max):'';
      const card=(index,type)=>node=>{
        if(slots.size>=30)slots.delete(slots.keys().next().value);
        slots.set(++slot,node);call(index,type,{slot});
      };
      const spec=(d,index)=>({
        id:text(d.id,40),name:text(d.name),desc:text(d.desc,500),
        buttons:d.buttons.slice(0,16).map((b,pos)=>({title:text(b.title),icon:text(b.icon,6).replace(/[<>]/g,''),onClick:()=>call(index,'buttons',{pos},true)})),
        slash:d.slash.slice(0,32).map((a,pos)=>({l:text(a.l),s:text(a.s,10),...(typeof a.ins==='string'?{ins:text(a.ins,20000)}:{act:()=>call(index,'slash',{pos},true)})})),
        code:d.code.slice(0,16).map((a,pos)=>({id:text(a.id,32),label:text(a.label),run:({lang,code})=>call(index,'code',{pos,lang,code})})),
        home:d.home?card(index,'home'):null,settings:d.settings?card(index,'settings'):null,
        onLoad:()=>call(index,'onLoad'),onUnload:()=>call(index,'onUnload'),
        onSave:note=>call(index,'onSave',{note:{title:note?.title,path:note?.path}}),
        onOpen:note=>call(index,'onOpen',{note:{title:note?.title,path:note?.path}})
      });
      port.onmessage=async({data:m})=>{
        if(closed||!m||typeof m.kind!=='string')return;
        try{
          if(m.kind==='error')return fail(text(m.text)||'Plugin failed');
          if(m.kind==='done'){if(m.seq>0){clearTimeout(timers.get(m.seq));timers.delete(m.seq);}return;}
          if(m.kind==='ready'&&!active){
            if(!Array.isArray(m.definitions)||!m.definitions.length||m.definitions.length>16)return fail('Invalid plugin registration');
            const defs=m.definitions.map(spec);
            clearTimeout(timers.get(0));active=true;resolve(defs);return;
          }
          if(!active||!api.plugins().some(p=>p.file===file&&p.active))return;
          if(m.kind==='toast'){if(Date.now()-last>250)toast(file+' · '+text(m.text,500));last=Date.now();return;}
          if(m.kind==='card'){
            const node=slots.get(m.slot);slots.delete(m.slot);
            if(node)node.textContent=text(m.text,8000)||text(m.html,8000).replace(/<[^>]*>/g,' ');
            return;
          }
          if(m.kind==='menu'){
            menu(innerWidth/2,innerHeight/3,m.labels.slice(0,20).map((label,pos)=>({label:text(label),run:()=>call(0,'menu',{pos},true)})));return;
          }
          if(!Number.isSafeInteger(m.id)||!Array.isArray(m.args))return;
          const [a,b,c]=m.args;
          let value;
          if(m.kind==='get'||m.kind==='set'){
            const key='plugin.v2.'+JSON.stringify([file,text(a,64)]);
            if(m.kind==='set'){
              if(JSON.stringify(b).length>64000)throw Error('Plugin value too large');
              store.setRequired(key,b);
            }else value=store.get(key,b);
          }else{
            if(asking||!['insert','open','run'].includes(m.kind))throw Error('Unsupported or pending request');
            asking=true;
            try{
              const detail=m.kind==='run'?text(a)+'\n'+text(b,4000)+'\n'+text(c,1000):text(a,2000);
              if(detail.length>4500||!await confirmBox(file+' requests '+m.kind+'\n'+detail,'Allow once')||closed)throw Error('Denied');
              if(m.kind==='insert')api.insert(text(a,2000));
              if(m.kind==='open')await api.openNote(text(a,1000));
              if(m.kind==='run')value=await api.run(text(a),text(b,4000),text(c,1000));
            }finally{asking=false;}
          }
          port.postMessage({reply:m.id,value});
        }catch(error){if(!active)fail(error.message);else port.postMessage({reply:m.id,error:error.message});}
      };
    });
  }
  return {load,stop};
})();
