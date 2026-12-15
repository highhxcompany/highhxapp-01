package com.highhx.app;
import android.app.*;
import android.content.*;
import android.content.pm.*;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import org.json.JSONObject;
import javax.net.ssl.HttpsURLConnection;
import java.io.*;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Arrays;

final class Updates {
 final Main a;String feed;boolean busy;
 Updates(Main activity){
  a=activity;
  try(InputStream in=a.getAssets().open("updates.txt")){
   String url=new String(Main.read(in,2048),"UTF-8").trim();
   if(url.startsWith("https://"))feed=url;
  }catch(IOException ignored){}
 }
 void controls(){
  if(feed==null){a.label("Direct updates need a configured HTTPS release feed.");return;}
  a.action("Check for updates",()->check(true));
 }
 void resume(){
  if(feed!=null&&System.currentTimeMillis()-Vault.prefs(a).getLong("checked",0)>86400000)check(false);
 }
 void close(){}
 HttpsURLConnection open(String url)throws Exception{
  URL dest=new URL(url),trusted=new URL(feed);
  if(!dest.getProtocol().equals("https")||!dest.getHost().equals(trusted.getHost())||dest.getPort()!=trusted.getPort()||dest.getUserInfo()!=null)throw new IOException("Untrusted update origin");
  HttpsURLConnection c=(HttpsURLConnection)dest.openConnection();c.setInstanceFollowRedirects(false);c.setConnectTimeout(10000);c.setReadTimeout(30000);
  if(c.getResponseCode()!=200){c.disconnect();throw new IOException("Update server unavailable");}
  return c;
 }
 void check(boolean manual){
  if(busy)return;busy=true;
  new Thread(()->{
   try{
    HttpsURLConnection c=open(feed);JSONObject update;
    try(InputStream in=c.getInputStream()){update=new JSONObject(new String(Main.read(in,65536),"UTF-8"));}finally{c.disconnect();}
    long code=update.getLong("versionCode");String url=update.getString("apk"),sha=update.getString("sha256");
    if(!sha.matches("[0-9a-f]{64}"))throw new IOException("Invalid digest");
    long installed=a.getPackageManager().getPackageInfo(a.getPackageName(),0).getLongVersionCode();
    Vault.prefs(a).edit().putLong("checked",System.currentTimeMillis()).apply();
    if(code<=installed){if(manual)a.runOnUiThread(()->a.message("Up to date"));return;}
    if(!manual){Focus.notify(a,"An update is available in Settings");return;}
    a.runOnUiThread(()->{if(!a.isDestroyed()&&!a.isFinishing())new AlertDialog.Builder(a).setTitle("Install build "+code+"?")
     .setMessage(update.optString("notes")).setNegativeButton("Later",null).setPositiveButton("Download",(d,w)->download(url,code,sha)).show();});
   }catch(Exception e){if(manual)a.runOnUiThread(()->a.error(e));}
   finally{a.runOnUiThread(()->busy=false);}
  }).start();
 }
 void download(String url,long version,String sha){
  if(!a.getPackageManager().canRequestPackageInstalls()){
   a.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,Uri.parse("package:"+a.getPackageName())));return;
  }
  if(busy)return;busy=true;a.message("Downloading update…");
  new Thread(()->{
   File apk=null;
   try{
    apk=File.createTempFile("release",".apk",a.getCacheDir());
    MessageDigest md=MessageDigest.getInstance("SHA-256");HttpsURLConnection c=open(url);
    try(InputStream in=c.getInputStream();OutputStream out=new FileOutputStream(apk)){
     int n,total=0;byte[] chunk=new byte[65536];
     while((n=in.read(chunk))!=-1){total+=n;if(total>250000000)throw new IOException("Update exceeds size limit");md.update(chunk,0,n);out.write(chunk,0,n);}
    }finally{c.disconnect();}
    if(!String.format("%064x",new java.math.BigInteger(1,md.digest())).equals(sha))throw new IOException("Update checksum mismatch");
    PackageManager pm=a.getPackageManager();
    PackageInfo next=pm.getPackageArchiveInfo(apk.getPath(),PackageManager.GET_SIGNING_CERTIFICATES);
    PackageInfo installed=pm.getPackageInfo(a.getPackageName(),PackageManager.GET_SIGNING_CERTIFICATES);
    if(next==null||!installed.packageName.equals(next.packageName)||next.getLongVersionCode()!=version||version<=installed.getLongVersionCode()||
       next.signingInfo==null||!Arrays.equals(next.signingInfo.getApkContentsSigners(),installed.signingInfo.getApkContentsSigners()))throw new IOException("Package, signer or version mismatch");
    PackageInstaller installer=pm.getPackageInstaller();
    int id=installer.createSession(new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL));
    try(PackageInstaller.Session session=installer.openSession(id)){
     try(InputStream in=new FileInputStream(apk);OutputStream out=session.openWrite("base.apk",0,apk.length())){
      byte[] b=new byte[65536];int n;while((n=in.read(b))!=-1)out.write(b,0,n);session.fsync(out);
     }
     Intent status=new Intent(a,InstallResult.class);
     session.commit(PendingIntent.getBroadcast(a,id,status,PendingIntent.FLAG_UPDATE_CURRENT|(Build.VERSION.SDK_INT>=31?PendingIntent.FLAG_MUTABLE:0)).getIntentSender());
    }catch(Exception e){installer.abandonSession(id);throw e;}
   }catch(Exception e){a.runOnUiThread(()->a.error(e));}
   finally{if(apk!=null)apk.delete();a.runOnUiThread(()->busy=false);}
  }).start();
 }
}
