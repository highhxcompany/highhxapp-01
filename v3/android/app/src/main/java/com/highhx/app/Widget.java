package com.highhx.app;
import android.app.*;
import android.appwidget.*;
import android.content.*;
import android.widget.RemoteViews;
public class Widget extends AppWidgetProvider {
 public void onUpdate(Context c, AppWidgetManager manager,int[] ids){
  RemoteViews v=new RemoteViews(c.getPackageName(),R.layout.widget);
  v.setOnClickPendingIntent(R.id.capture,PendingIntent.getActivity(c,2,new Intent(c,Main.class).setAction("quick"),PendingIntent.FLAG_IMMUTABLE));
  manager.updateAppWidget(ids,v);
 }
}
