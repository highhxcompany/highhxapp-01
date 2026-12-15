package com.highhx.app;
import android.app.*;
import android.content.*;
public class Focus extends BroadcastReceiver {
 static PendingIntent pending(Context c){return PendingIntent.getBroadcast(c,1,new Intent(c,Focus.class),PendingIntent.FLAG_IMMUTABLE);}
 static void notify(Context c,String body){
  NotificationManager n=c.getSystemService(NotificationManager.class);
  n.createNotificationChannel(new NotificationChannel("workspace","Workspace",NotificationManager.IMPORTANCE_DEFAULT));
  if(n.areNotificationsEnabled())n.notify(body.hashCode(),new Notification.Builder(c,"workspace").setSmallIcon(R.drawable.icon)
    .setContentTitle("HIGHHXAPP").setContentText(body).setAutoCancel(true)
    .setContentIntent(PendingIntent.getActivity(c,1,new Intent(c,Main.class),PendingIntent.FLAG_IMMUTABLE)).build());
 }
 public void onReceive(Context c,Intent i){notify(c,"Focus session finished");}
}
