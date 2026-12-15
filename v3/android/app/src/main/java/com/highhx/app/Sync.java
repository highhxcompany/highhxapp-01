package com.highhx.app;
import android.app.job.*;
import android.content.*;
import android.database.Cursor;
import android.database.sqlite.SQLiteDatabase;
import org.json.*;
import java.io.*;
import javax.net.ssl.HttpsURLConnection;
import java.net.URL;
import static java.nio.charset.StandardCharsets.UTF_8;

public class Sync extends JobService {
 volatile Thread thread;
 public boolean onStartJob(JobParameters job){
  thread=new Thread(()->{
   try{exchange(this);if(!Thread.currentThread().isInterrupted())jobFinished(job,false);}
   catch(Exception e){if(!Thread.currentThread().isInterrupted())jobFinished(job,true);}
  });thread.start();return true;
 }
 public boolean onStopJob(JobParameters job){if(thread!=null)thread.interrupt();return true;}
 static void schedule(Context c,boolean enabled){
  JobScheduler scheduler=c.getSystemService(JobScheduler.class);
  if(!enabled){scheduler.cancel(501);return;}
  if(scheduler.schedule(new JobInfo.Builder(501,new ComponentName(c,Sync.class)).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
     .setPersisted(true).setPeriodic(3600000).build())!=JobScheduler.RESULT_SUCCESS)throw new IllegalStateException("Background sync unavailable");
 }
 static JSONObject request(Context c,JSONObject data)throws Exception{
  if(Thread.interrupted()){Thread.currentThread().interrupt();throw new InterruptedException();}
  String origin=Vault.prefs(c).getString("bound","");
  HttpsURLConnection conn=(HttpsURLConnection)new URL(origin+"/mobile-api").openConnection();
  try{
   conn.setInstanceFollowRedirects(false);conn.setConnectTimeout(8000);conn.setReadTimeout(12000);
   conn.setRequestMethod("POST");conn.setDoOutput(true);
   conn.setRequestProperty("Origin",origin);conn.setRequestProperty("Authorization","Bearer "+Vault.token(c,origin));
   conn.setRequestProperty("X-HIGHHX-Mobile","1");conn.setRequestProperty("Content-Type","application/json");
   try(OutputStream out=conn.getOutputStream()){out.write(data.toString().getBytes(UTF_8));}
   if(conn.getResponseCode()!=200)throw new IOException("Workspace returned HTTP "+conn.getResponseCode());
   try(InputStream stream=conn.getInputStream();ByteArrayOutputStream buf=new ByteArrayOutputStream()){
    byte[] chunk=new byte[8192];int n;
    while((n=stream.read(chunk))!=-1){if(buf.size()+n>6000000)throw new IOException("Response too large");buf.write(chunk,0,n);}
    return new JSONObject(buf.toString("UTF-8"));
   }
  }finally{conn.disconnect();}
 }
 static synchronized int exchange(Context c)throws Exception{
  int count=0;
  try(Vault vault=new Vault(c)){
   SQLiteDatabase db=vault.getWritableDatabase();
   JSONArray notes=request(c,new JSONObject().put("action","list")).getJSONArray("notes");
   try(Cursor row=db.rawQuery("SELECT id,title,body,path,rev,nonce FROM docs WHERE dirty=1 AND kind='Notes' ORDER BY id LIMIT 20",null)){
    while(row.moveToNext()){
     String path=row.getString(3),rev=row.getString(4),body=row.getString(2),title=row.getString(1);
     if(path==null){
      JSONObject created=request(c,new JSONObject().put("action","new").put("key",row.getString(5)).put("title",title));
      path=created.getString("path");rev=created.getString("revision");
      if(!created.getString("content").trim().equals(title.trim()))rev="";
      db.execSQL("UPDATE docs SET path=?,rev=? WHERE id=?",new Object[]{path,rev,row.getLong(0)});
     }
     JSONObject reply=request(c,new JSONObject().put("action","save").put("path",path).put("revision",rev).put("content",body));
     if(reply.optBoolean("conflict")){
      db.beginTransaction();
      try{
       vault.save(-1,"Documents","Conflict copy · "+title,reply.getString("content"),path,false);
       db.execSQL("UPDATE docs SET kind='Documents',path=NULL,rev=NULL WHERE id=?",new Object[]{row.getLong(0)});
       db.setTransactionSuccessful();
      }finally{db.endTransaction();}
      Focus.notify(c,"Sync conflict. Both versions are in Documents.");
     }else db.execSQL("UPDATE docs SET rev=?,dirty=CASE WHEN body=? THEN 0 ELSE 1 END WHERE id=?",new Object[]{reply.getString("revision"),body,row.getLong(0)});
     count++;
    }
   }
   int offset=Vault.prefs(c).getInt("offset",0);
   for(int i=0;i<Math.min(20,notes.length());i++){
    JSONObject note=notes.getJSONObject((offset+i)%notes.length());
    String path=note.getString("path");
    JSONObject item=request(c,new JSONObject().put("action","read").put("path",path));
    db.execSQL("INSERT INTO docs(kind,title,body,project,stamp,path,rev,dirty,nonce) VALUES('Notes',?,?,'',?,?,?,0,?) "+
      "ON CONFLICT(path) DO UPDATE SET body=excluded.body,rev=excluded.rev,stamp=excluded.stamp WHERE docs.dirty=0 AND docs.rev<>excluded.rev",
      new Object[]{note.getString("title"),item.getString("content"),note.getLong("updated")*1000,path,item.getString("revision"),java.util.UUID.randomUUID().toString().replace("-","")});
    count++;
   }
   Vault.prefs(c).edit().putInt("offset",(offset+20)%Math.max(notes.length(),1)).putLong("lastSync",System.currentTimeMillis()).apply();
  }
  return count;
 }
}
