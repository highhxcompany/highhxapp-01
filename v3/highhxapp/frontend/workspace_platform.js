/* Workspace-facing services for the native shell and ordinary browsers. */
const WorkspacePlatform={
  get native(){return Boolean(window.webkit?.messageHandlers?.jot);},
  shortcuts:{
    refresh(){if(WorkspacePlatform.native)post({type:'getHotkey'});},
    set(key,mods){if(WorkspacePlatform.native)post({type:'setHotkey',key,mods});},
    fallback(on){if(WorkspacePlatform.native)post({type:'setFallback',on});}
  },
  window:{
    quick(){if(WorkspacePlatform.native)post({type:'showQuick'});else quickCapture();},
    share(content){
      if(WorkspacePlatform.native)post({type:'shareMarkdown',content});
      else if(navigator.share)return navigator.share({text:content});
      else return WorkspacePlatform.clipboard.write(content);
    }
  },
  clipboard:{
    write(text){
      if(!navigator.clipboard?.writeText)throw new Error('Clipboard access is unavailable.');
      return navigator.clipboard.writeText(text);
    },
    read(){
      if(!navigator.clipboard?.readText)throw new Error('Clipboard access is unavailable.');
      return navigator.clipboard.readText();
    }
  },
  auth:{
    lock(){
      if(WorkspacePlatform.native){post({type:'lockWorkspace'});return Promise.resolve();}
      return api('/api/end_session',{}).then(()=>location.reload());
    }
  },
  update:{
    check(){return api('/api/update_check');},
    install(){return api('/api/update_install',{});},
    rollback(){return api('/api/update_rollback',{confirmed:true});}
  }
};
