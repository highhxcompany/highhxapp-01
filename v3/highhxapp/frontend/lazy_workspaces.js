const WORKSPACE_MODULES={
  api:{files:['http_workspace.js','http_websocket.js'],entry:'openHttpWorkbench',button:'#fHTTP'},
  notebooks:{files:['notebook_workspace.js'],entry:'openNotebookWorkbench',button:'#fNotebooks'},
  capture:{files:['capture_editor.js','capture_recording.js','capture_studio.js','capture_export.js','capture_workspace.js'],entry:'openCaptureWorkspace',button:'#fCapture'},
  docker:{files:['docker_workspace.js'],entry:'openDockerWorkspace'},
  ssh:{files:['docker_workspace.js','ssh_workspace.js'],entry:'openSSHWorkspace'},
  databases:{files:['network_databases.js'],entry:'openNetworkDatabases'},
  debugger:{files:['debug_workspace.js'],entry:'openDebugWorkspace'},
  development:{files:['development_workspace.js'],entry:'openDevelopmentWorkspace'}
};
const loadedWorkspaceModules=new Map();
function loadWorkspaceScript(file){
  if(!loadedWorkspaceModules.has(file)){
    const loading=new Promise((resolve,reject)=>{
      const script=document.createElement('script');
      script.src='/api/workspace_module?name='+encodeURIComponent(file);
      script.onload=resolve;
      script.onerror=()=>{script.remove();loadedWorkspaceModules.delete(file);reject(new Error('Unable to load workspace assets. Retry to reopen.'));};
      document.head.append(script);
    });
    loadedWorkspaceModules.set(file,loading);
  }
  return loadedWorkspaceModules.get(file);
}
async function openWorkspace(key,...args){
  const definition=WORKSPACE_MODULES[key];
  if(!definition)throw new Error('Unknown workspace.');
  if(D.role&&D.role!=='owner')throw new Error('This workspace requires owner access.');
  for(const file of definition.files)await loadWorkspaceScript(file);
  const entry=window[definition.entry];
  if(typeof entry!=='function')throw new Error('The workspace could not initialize.');
  return entry(...args);
}
async function launchWorkspace(key,...args){
  try{return await openWorkspace(key,...args);}
  catch(error){toast(error.message,5000);}
}
for(const [key,definition] of Object.entries(WORKSPACE_MODULES)){
  if(definition.button)$(definition.button).onclick=()=>launchWorkspace(key);
}
