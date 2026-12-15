package com.highhx.app;
import android.app.AlertDialog;
import com.google.android.play.core.appupdate.*;
import com.google.android.play.core.install.*;
import com.google.android.play.core.install.model.*;
final class Updates {
 final Main a;final AppUpdateManager manager;final InstallStateUpdatedListener listener;
 boolean prompting;
 Updates(Main activity){
  a=activity;manager=AppUpdateManagerFactory.create(a);
  listener=s->{if(s.installStatus()==InstallStatus.DOWNLOADED){Focus.notify(a,"Update ready to install");restart();}
   if(s.installStatus()==InstallStatus.FAILED)a.message("Update failed. Retry in Settings.");};
  manager.registerListener(listener);
 }
 void restart(){
  if(prompting||a.isFinishing()||a.isDestroyed())return;prompting=true;
  new AlertDialog.Builder(a).setTitle("Restart to finish updating?").setNegativeButton("Later",null)
   .setPositiveButton("Restart",(d,w)->manager.completeUpdate().addOnFailureListener(a::error)).setOnDismissListener(d->prompting=false).show();
 }
 void controls(){a.action("Check Google Play updates",()->check(true));}
 void resume(){check(false);}
 void close(){manager.unregisterListener(listener);}
 void launch(AppUpdateInfo info,int kind){
  try{if(!manager.startUpdateFlowForResult(info,kind,a,900))a.message("Update unavailable");}catch(Exception e){a.error(e);}
 }
 void check(boolean manual){
  manager.getAppUpdateInfo().addOnSuccessListener(a,info->{
   if(info.installStatus()==InstallStatus.DOWNLOADED){restart();return;}
   if(info.updateAvailability()==UpdateAvailability.DEVELOPER_TRIGGERED_UPDATE_IN_PROGRESS){launch(info,AppUpdateType.IMMEDIATE);return;}
   if(info.updateAvailability()!=UpdateAvailability.UPDATE_AVAILABLE){if(manual)a.message("No available update");return;}
   if(!manual){Focus.notify(a,"Google Play update available in Settings");return;}
   AlertDialog.Builder prompt=new AlertDialog.Builder(a).setTitle("Update to build "+info.availableVersionCode()).setNegativeButton("Later",null);
   if(info.isUpdateTypeAllowed(AppUpdateType.FLEXIBLE))prompt.setPositiveButton("Background",(d,w)->launch(info,AppUpdateType.FLEXIBLE));
   if(info.isUpdateTypeAllowed(AppUpdateType.IMMEDIATE))prompt.setNeutralButton("Update now",(d,w)->launch(info,AppUpdateType.IMMEDIATE));
   prompt.show();
  }).addOnFailureListener(e->{if(manual)a.error(e);});
 }
}
