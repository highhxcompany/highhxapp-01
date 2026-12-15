package com.highhx.app;
import android.content.*;
import android.database.sqlite.*;
import android.security.keystore.*;
import android.util.Base64;
import javax.crypto.*;
import javax.crypto.spec.GCMParameterSpec;
import java.security.*;
import static java.nio.charset.StandardCharsets.UTF_8;

final class Vault extends SQLiteOpenHelper {
 final Context context;
 Vault(Context c){super(c,"workspace.db",null,1);context=c.getApplicationContext();}
 public void onCreate(SQLiteDatabase db){
  db.execSQL("CREATE TABLE docs(id INTEGER PRIMARY KEY,kind TEXT,title TEXT,body TEXT,project TEXT,done INTEGER DEFAULT 0,stamp INTEGER,path TEXT UNIQUE,rev TEXT,dirty INTEGER DEFAULT 1,nonce TEXT UNIQUE)");
 }
 public void onUpgrade(SQLiteDatabase db,int from,int to){throw new IllegalStateException("Missing database migration");}
 void save(long id,String kind,String title,String body,String project,boolean done){
  ContentValues v=new ContentValues();
  v.put("title",title);v.put("body",body);v.put("kind",kind);v.put("project",project);
  v.put("done",done);v.put("stamp",System.currentTimeMillis());v.put("dirty",1);
  if(id<0){v.put("nonce",java.util.UUID.randomUUID().toString().replace("-",""));getWritableDatabase().insertOrThrow("docs",null,v);}
  else if(getWritableDatabase().update("docs",v,"id=?",new String[]{""+id})!=1)throw new IllegalStateException("Reload this entry");
 }
 static SecretKey key() throws Exception {
  KeyStore keys=KeyStore.getInstance("AndroidKeyStore");keys.load(null);
  if(keys.containsAlias("vault"))return (SecretKey)keys.getKey("vault",null);
  KeyGenerator gen=KeyGenerator.getInstance("AES","AndroidKeyStore");
  gen.init(new KeyGenParameterSpec.Builder("vault",KeyProperties.PURPOSE_ENCRYPT|KeyProperties.PURPOSE_DECRYPT)
    .setBlockModes("GCM").setEncryptionPaddings("NoPadding").build());
  return gen.generateKey();
 }
 static SharedPreferences prefs(Context c){return c.getSharedPreferences("device",0);}
 static void configure(Context c,String origin,String token)throws Exception{
  java.net.URI u=new java.net.URI(origin);
  if(!"https".equals(u.getScheme())||u.getHost()==null||u.getUserInfo()!=null||!origin.equals("https://"+u.getRawAuthority())||!token.matches("[!-~]{32,500}"))
   throw new IllegalArgumentException("Enter an HTTPS origin without a path and a valid workspace token.");
  String old=prefs(c).getString("bound",origin);
  if(!old.equals(origin))throw new IllegalArgumentException("This workspace belongs to another server.");
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
  cipher.init(Cipher.ENCRYPT_MODE,key());cipher.updateAAD(origin.getBytes(UTF_8));
  String data=Base64.encodeToString(cipher.doFinal(token.getBytes(UTF_8)),2);
  if(!prefs(c).edit().putString("bound",origin).putString("token",data).putString("iv",Base64.encodeToString(cipher.getIV(),2)).commit())
   throw new IllegalStateException("Secret storage failed");
 }
 static String token(Context c,String origin)throws Exception{
  Cipher cipher=Cipher.getInstance("AES/GCM/NoPadding");
  cipher.init(Cipher.DECRYPT_MODE,key(),new GCMParameterSpec(128,Base64.decode(prefs(c).getString("iv",""),2)));
  cipher.updateAAD(origin.getBytes(UTF_8));
  return new String(cipher.doFinal(Base64.decode(prefs(c).getString("token",""),2)),UTF_8);
 }
}
