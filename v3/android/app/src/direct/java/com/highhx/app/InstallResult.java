package com.highhx.app;
import android.content.*;
import android.content.pm.PackageInstaller;
public class InstallResult extends BroadcastReceiver {
 public void onReceive(Context c,Intent i){
  int status=i.getIntExtra(PackageInstaller.EXTRA_STATUS,PackageInstaller.STATUS_FAILURE);
  if(status==PackageInstaller.STATUS_PENDING_USER_ACTION){
   Intent confirm=i.getParcelableExtra(Intent.EXTRA_INTENT);
   if(confirm!=null)c.startActivity(confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
  }else if(status!=PackageInstaller.STATUS_SUCCESS)Focus.notify(c,"Update not installed. Retry in Settings.");
 }
}
