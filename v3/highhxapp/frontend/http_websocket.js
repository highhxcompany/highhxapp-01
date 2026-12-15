class HttpWebSocket {
  constructor(work){
    this.work=work;
    this.socket=null;
    this.messages=[];
    this.sequence=0;
    this.operations=new Set();
  }

  open(){
    const dialog=overlay('http-websocket',`
      <header class="knowledge-head"><h2>WebSocket</h2><button class="btn sm" data-close>Close</button></header>
      <div class="http-form">
        <label>WebSocket URL <input type="url" data-url autocomplete="off"></label>
        <label>Protocol <select data-protocol><option value="">Raw WebSocket</option><option value="graphql-transport-ws">GraphQL subscriptions</option></select></label>
        <label data-init hidden>GraphQL connection parameters (JSON) <input data-params autocomplete="off" placeholder="{}"></label>
        <div class="project-toolbar"><button class="btn sm" data-connect>Connect</button><button class="btn sm" data-disconnect disabled>Disconnect</button></div>
        <label>Message or GraphQL subscription <textarea data-message rows="4"></textarea></label>
        <label data-vars hidden>Subscription variables (JSON) <textarea data-variables rows="2">{}</textarea></label>
        <div class="project-toolbar"><button class="btn sm" data-send disabled>Send</button><button class="btn sm" data-stop disabled>Stop subscriptions</button>
          <button class="btn sm" data-clear>Clear history</button><button class="btn sm" data-export>Export history</button></div>
        <p data-status aria-live="polite"></p><ol data-log aria-label="WebSocket message history"></ol>
      </div>`,'http-dialog');
    this.dialog=dialog;
    const frame=dialog.querySelector('.dlg');
    frame.setAttribute('role','dialog');frame.setAttribute('aria-label','WebSocket');frame.setAttribute('aria-modal','true');
    const w=this.work.fields;
    if(/^https?:\/\//.test(w.url.value))this.element('url').value=w.url.value.replace(/^http/,'ws');
    if(w.mode.value==='graphql'){
      this.element('protocol').value='graphql-transport-ws';
      this.element('message').value=w.body.value;
      this.element('variables').value=w.variables.value;
    }
    this.element('protocol').onchange=()=>this.controls();
    const close=dialog.close;
    dialog.close=()=>{this.socket?.close(1000);this.socket=null;close();};
    const actions={close:dialog.close,connect:()=>this.connect(),disconnect:()=>this.socket?.close(1000),
      send:()=>this.sendMessage(),stop:()=>this.stop(),clear:()=>{this.messages=[];this.render();},export:()=>this.export()};
    for(const [name,action] of Object.entries(actions))this.element(name).onclick=()=>{
      try{action();}
      catch(error){this.status(error.message);}
    };
    this.controls();this.render();
  }

  element(name){return this.dialog.querySelector('[data-'+name+']');}
  status(value){this.element('status').textContent=value;}
  controls(){
    const connected=this.socket?.readyState===WebSocket.OPEN||false;
    const busy=this.socket&&this.socket.readyState!==WebSocket.CLOSED;
    const graphql=busy?this.graphql:!!this.element('protocol').value;
    this.element('init').hidden=!graphql;this.element('vars').hidden=!graphql;
    this.element('connect').disabled=!!busy;this.element('disconnect').disabled=!busy;
    this.element('protocol').disabled=!!busy;this.element('url').disabled=!!busy;
    this.element('send').disabled=!connected||(graphql&&!this.ready);
    this.element('stop').disabled=!connected||!this.operations.size;
  }

  connect(){
    const url=new URL(this.element('url').value.trim());
    if(!['ws:','wss:'].includes(url.protocol)||url.username||url.password||url.hash)throw new Error('Use a ws: or wss: URL without credentials or a fragment.');
    const protocol=this.element('protocol').value;
    const parameters=protocol?JSON.parse(this.element('params').value||'{}'):null;
    this.ready=false;this.operations.clear();this.graphql=!!protocol;
    const socket=protocol?new WebSocket(url,protocol):new WebSocket(url);
    socket.binaryType='arraybuffer';
    this.socket=socket;this.status('Connecting…');this.controls();
    socket.onopen=()=>{
      if(socket!==this.socket)return;
      this.status(this.graphql?'Waiting for GraphQL acknowledgment…':'Connected.');
      if(this.graphql)socket.send(JSON.stringify({type:'connection_init',payload:parameters}));
      this.controls();
    };
    socket.onmessage=event=>{
      if(socket!==this.socket)return;
      if(typeof event.data!=='string'){
        const bytes=new Uint8Array(event.data);
        this.log('Received binary',Array.from(bytes.subarray(0,2048),byte=>byte.toString(16).padStart(2,'0')).join(' ')+(bytes.length>2048?' …':''));
        return;
      }
      this.log('Received',event.data);
      if(!this.graphql)return;
      let packet;
      try{packet=JSON.parse(event.data);}catch{this.status('The server sent a message outside the GraphQL protocol.');return;}
      if(packet.type==='connection_ack'){this.ready=true;this.status('GraphQL connection acknowledged.');}
      if(packet.type==='ping')socket.send(JSON.stringify({type:'pong',payload:packet.payload}));
      if(['complete','error'].includes(packet.type))this.operations.delete(packet.id);
      this.controls();
    };
    socket.onerror=()=>{if(socket===this.socket)this.status('The WebSocket connection failed.');};
    socket.onclose=event=>{
      if(socket!==this.socket)return;
      this.operations.clear();this.status('Closed ('+event.code+')'+(event.reason?': '+event.reason:''));this.controls();
    };
  }

  sendMessage(){
    const message=this.element('message').value;
    if(!message||message.length>1024*1024)throw new Error('Enter a message up to 1 MiB.');
    if(this.graphql){
      const id=String(++this.sequence);
      const payload={query:message,variables:JSON.parse(this.element('variables').value||'{}')};
      this.socket.send(JSON.stringify({id,type:'subscribe',payload}));
      this.operations.add(id);this.log('Subscribed',id);
    }else{this.socket.send(message);this.log('Sent',message);}
    this.controls();
  }

  stop(){
    for(const id of this.operations){this.socket.send(JSON.stringify({id,type:'complete'}));this.log('Completed',id);}
    this.operations.clear();this.controls();
  }

  log(direction,message){
    this.messages.push({time:new Date().toISOString(),direction,message:message.slice(0,16000)});
    if(this.messages.length>100)this.messages.shift();
    this.render();
  }

  render(){
    const list=this.element('log');
    list.replaceChildren(...this.messages.map(({time,direction,message})=>{
      const item=projectNode('li');
      item.append(projectNode('small',new Date(time).toLocaleTimeString()+' · '+direction),projectNode('pre',message));
      return item;
    }));
  }

  export(){
    if(!confirm('WebSocket messages can contain credentials or private data. Export this history?'))return;
    downloadCanvasFile(new Blob([JSON.stringify(this.messages,null,2)],{type:'application/json'}),'websocket-history.json');
  }
}
