const join=document.querySelector('#join'),status=document.querySelector('#status'),leave=document.querySelector('#leave'),
  workspace=document.querySelector('#workspace');
const key='highhx-remote-room';
let identity;
try{identity=JSON.parse(sessionStorage.getItem(key)||'null');}catch{identity=null;}
async function collaborate(data){
  const response=await fetch('/room',{method:'POST',headers:{'Content-Type':'application/json','X-HIGHHX-Room':'1',
    ...(identity?.token?{Authorization:'Bearer '+identity.token}:{})},body:JSON.stringify(data),signal:AbortSignal.timeout(5500)});
  const result=await response.json();
  if(!response.ok)throw new Error(result.error||'Could not contact the room.');
  return result;
}
let client;
async function enter(){
  if(!identity)return;
  client?.pause();
  client=new SharedRoomClient(workspace,collaborate,identity.user);
  client.oninvite=code=>{client.element('code').textContent=location.origin+'/#'+code;};
  leave.hidden=false;join.hidden=true;workspace.hidden=false;status.textContent='';
  await client.open(identity.room);
}
join.onsubmit=async event=>{
  event.preventDefault();
  try{
    identity=await collaborate({action:'join',...Object.fromEntries(new FormData(join))});
    sessionStorage.setItem(key,JSON.stringify(identity));history.replaceState(null,'',location.pathname);
    join.reset();await enter();
  }catch(error){status.textContent=error.message;}
};
leave.onclick=()=>{
  if(client?.pending&&!confirm('Leave this browser session? Export the unsent draft first if you need to keep it.'))return;
  client?.pause();sessionStorage.removeItem(key);
  if(client?.pending)RoomUI.storage(client.key(),null);
  identity=null;workspace.replaceChildren();join.hidden=false;workspace.hidden=true;leave.hidden=true;
};
if(/^#[A-Za-z0-9_-]{40,60}$/.test(location.hash))join.elements.invitation.value=location.hash.slice(1);
if(identity)enter().catch(error=>{status.textContent=error.message;});
