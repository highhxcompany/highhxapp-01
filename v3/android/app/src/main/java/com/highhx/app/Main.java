package com.highhx.app;
import android.app.*;
import android.content.*;
import android.database.Cursor;
import android.graphics.*;
import android.hardware.biometrics.*;
import android.media.*;
import android.net.Uri;
import android.os.*;
import android.view.*;
import android.widget.*;
import android.webkit.WebView;
import java.io.*;
import java.util.*;
import static java.nio.charset.StandardCharsets.UTF_8;

public class Main extends Activity {
 static final String[] sections={"Notes","Documents","Tasks","Projects","Knowledge","Clients","Focus","Calculator","Media","Settings"};
 Vault vault;LinearLayout content,nav;String route;boolean unlocked,checking;
 Handler ui=new Handler(Looper.getMainLooper());
 MediaRecorder recorder;File recording,exportTake;Bitmap picture;String exporting;Updates updates;
 final ArrayDeque<String> history=new ArrayDeque<>();
 int dp(int v){return Math.round(v*getResources().getDisplayMetrics().density);}
 void message(String s){Toast.makeText(this,s,Toast.LENGTH_LONG).show();}
 void error(Exception e){message(e.getMessage()==null?"Operation unavailable":e.getMessage());}
 LinearLayout stack(boolean horizontal){
  LinearLayout v=new LinearLayout(this);v.setOrientation(horizontal?0:1);return v;
 }
 TextView label(String text){
  TextView v=new TextView(this);v.setText(text);v.setTextSize(16);v.setPadding(0,dp(8),0,dp(8));content.addView(v);return v;
 }
 EditText field(String hint,String value){
  EditText e=new EditText(this);e.setHint(hint);e.setText(value);e.setTextSize(17);content.addView(e);return e;
 }
 Button button(LinearLayout host,String title,Runnable action){
  Button b=new Button(this);b.setText(title);b.setAllCaps(false);b.setOnClickListener(v->{try{action.run();}catch(Exception e){error(e);}});host.addView(b);return b;
 }
 void action(String title,Runnable r){button(content,title,r);}
 public void onCreate(Bundle saved){
  super.onCreate(saved);restored=saved;
  getWindow().addFlags(WindowManager.LayoutParams.FLAG_SECURE);
  vault=new Vault(this);updates=new Updates(this);
  if(Vault.prefs(this).getBoolean("lock",false))authenticate(this::start);else start();
 }
 void authenticate(Runnable next){
  if(getSystemService(BiometricManager.class).canAuthenticate()!=0){message("Biometric enrollment is required");return;}
  new BiometricPrompt.Builder(this).setTitle("Unlock HIGHHXAPP").setNegativeButton("Cancel",getMainExecutor(),(d,w)->finish()).build()
    .authenticate(new CancellationSignal(),getMainExecutor(),new BiometricPrompt.AuthenticationCallback(){
     public void onAuthenticationSucceeded(BiometricPrompt.AuthenticationResult result){next.run();}
     public void onAuthenticationError(int code,CharSequence reason){message(reason.toString());if(!unlocked)finish();}
    });
 }
 void start(){
  unlocked=true;
  boolean tablet=getResources().getConfiguration().screenWidthDp>=680;
  LinearLayout root=stack(tablet);root.setFitsSystemWindows(true);
  nav=stack(!tablet);nav.setBackgroundColor(0xffe6eee8);
  FrameLayout rail=tablet?new ScrollView(this):new HorizontalScrollView(this);
  rail.addView(nav);root.addView(rail,new LinearLayout.LayoutParams(tablet?dp(185):-1,tablet?-1:-2));
  ScrollView scroll=new ScrollView(this);content=stack(false);content.setPadding(dp(18),dp(12),dp(18),dp(32));scroll.addView(content);
  root.addView(scroll,new LinearLayout.LayoutParams(tablet?0:-1,tablet?-1:0,1));
  setContentView(root);
  for(String name:sections)button(nav,name,()->go(name));
  Intent intent=getIntent();String target=Vault.prefs(this).getString("route","Notes");
  if(Intent.ACTION_VIEW.equals(intent.getAction())&&intent.getData()!=null&&"highhxapp".equals(intent.getScheme()))target=intent.getData().getLastPathSegment();
  go(Arrays.asList(sections).contains(target)?target:"Notes");
  if(restored!=null&&restored.containsKey("take"))exportTake=new File(getFilesDir(),restored.getString("take"));
  if(restored!=null&&restored.containsKey("draft")){
   File cache=new File(getCacheDir(),restored.getString("draft"));
   try(FileInputStream in=new FileInputStream(cache)){
    org.json.JSONObject draft=new org.json.JSONObject(new String(read(in,6000000),UTF_8));
    go(draft.getString("route"));editor(draft.getLong("id"),draft.getString("title"),draft.getString("body"),draft.getString("group"),draft.getBoolean("done"));cache.delete();
   }catch(Exception e){error(e);}
  }else if(restored==null&&(Intent.ACTION_SEND.equals(intent.getAction())||"quick".equals(intent.getAction()))){
   go("Notes");editor(-1,"",Objects.toString(intent.getCharSequenceExtra(Intent.EXTRA_TEXT),""),"",false);
  }

 }
 void go(String name){
  if(!unlocked)return; if(editing){discard();return;}
  if(route!=null&&!name.equals(route))history.push(route);
  route=name;Vault.prefs(this).edit().putString("route",route).apply();render();
 }
 void render(){
  ui.removeCallbacksAndMessages(null);
  if(recorder!=null)stopRecording();
  content.removeAllViews();
  for(int i=0;i<nav.getChildCount();i++)nav.getChildAt(i).setActivated(route.equals(sections[i]));
  label("HIGHHXAPP  /  "+route).setTextSize(24);
  switch(route){
   case "Focus":focus();return;
   case "Calculator":calculator();return;
   case "Settings":settings();return;
   case "Media":media();return;
  }
  action("＋ New entry",()->editor(-1,"","","",false));
  action("Import text",()->startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("text/*").addCategory(Intent.CATEGORY_OPENABLE),10));
  EditText query=field("Search titles, projects and content","");
  LinearLayout list=stack(false);content.addView(list);
  Runnable load=()->{
   list.removeAllViews();String term="%"+query.getText()+"%";
   try(Cursor rows=vault.getReadableDatabase().rawQuery("SELECT id,title,body,project,done FROM docs WHERE kind=? AND (title LIKE ? OR body LIKE ? OR project LIKE ?) ORDER BY done,stamp DESC",new String[]{route,term,term,term})){
    while(rows.moveToNext()){
     long id=rows.getLong(0);String title=rows.getString(1),body=rows.getString(2),project=rows.getString(3);boolean done=rows.getInt(4)!=0;
     button(list,(done?"✓ ":"")+title+(project.isEmpty()?"":" · "+project),()->editor(id,title,body,project,done));
    }
   }
   if(list.getChildCount()==0){TextView blank=new TextView(this);blank.setText("No matching entries");list.addView(blank);}
  };
  query.addTextChangedListener(new android.text.TextWatcher(){
   public void beforeTextChanged(CharSequence s,int a,int b,int c){}
   public void onTextChanged(CharSequence s,int a,int b,int c){}
   public void afterTextChanged(android.text.Editable s){load.run();}
  });load.run();
 }
 boolean editing;
 EditText editTitle,editText,editGroup; CheckBox editDone; long editId;
 Bundle restored;
 public void onSaveInstanceState(Bundle state){
  if(unlocked&&editing){
   // Large edits exceed the Binder transaction limit. Keep a private recovery file.
   try{
    org.json.JSONObject draft=new org.json.JSONObject().put("route",route).put("title",editTitle.getText().toString())
      .put("body",editText.getText().toString()).put("group",editGroup.getText().toString())
      .put("done",editDone.isChecked()).put("id",editId);
    File cache=File.createTempFile("draft-",".json",getCacheDir());
    try(FileOutputStream out=new FileOutputStream(cache)){out.write(draft.toString().getBytes(UTF_8));}
    state.putString("draft",cache.getName());
   }catch(Exception e){error(e);}
  }
  if(exportTake!=null)state.putString("take",exportTake.getName());
  super.onSaveInstanceState(state);
 }
 void editor(long id,String title,String body,String group,boolean done){
  editing=true;content.removeAllViews();EditText name=field("Title",title),project=field("Project or collection",group),text=field("Details",body);
  text.setGravity(Gravity.TOP);text.setMinLines(7);
  CheckBox completed=new CheckBox(this);completed.setText("Completed");completed.setChecked(done);
  editTitle=name;editText=text;editGroup=project;editDone=completed;editId=id;
  if(route.equals("Tasks"))content.addView(completed);
  action("Save",()->{
   String t=name.getText().toString().trim(),b=text.getText().toString();
   if(t.isEmpty()||t.length()>160||t.contains("\n")||b.getBytes(UTF_8).length>750000){message("Enter a single-line title up to 160 characters and at most 750 KB of text.");return;}
   vault.save(id,route,t,b,project.getText().toString(),completed.isChecked());editing=false;render();
  });
  action("Export Markdown",()->{exporting=text.getText().toString();startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType("text/markdown").putExtra(Intent.EXTRA_TITLE,"Document.md"),11);});
  action("Share text",()->startActivity(Intent.createChooser(new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT,text.getText().toString()),"Send text")));
  action("Discard edits",this::discard);
 }
 void discard(){new AlertDialog.Builder(this).setMessage("Discard unsaved changes?").setNegativeButton("Keep editing",null).setPositiveButton("Discard",(d,w)->{editing=false;render();}).show();}
 public void onBackPressed(){if(editing){discard();return;}if(history.isEmpty())super.onBackPressed();else{route=history.pop();render();}}
 void focus(){
  EditText mins=field("Minutes","25");mins.setInputType(2);
  TextView timer=label("");
  Runnable tick=new Runnable(){public void run(){
   long left=Math.max(0,(Vault.prefs(Main.this).getLong("end",0)-System.currentTimeMillis()+999)/1000);
   timer.setText(String.format(Locale.ROOT,"%02d:%02d",left/60,left%60));ui.postDelayed(this,1000);
  }};tick.run();
  action("Start session",()->{
   int n=Integer.parseInt(mins.getText().toString());if(n<1||n>720){message("Choose 1 to 720 minutes");return;}
   long end=System.currentTimeMillis()+60000L*n;Vault.prefs(this).edit().putLong("end",end).apply();
   getSystemService(AlarmManager.class).setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,end,Focus.pending(this));
  });
  action("End session",()->{getSystemService(AlarmManager.class).cancel(Focus.pending(this));Vault.prefs(this).edit().remove("end").apply();});
 }
 void calculator(){
  WebView web=new WebView(this);web.getSettings().setJavaScriptEnabled(true);web.getSettings().setAllowFileAccess(false);web.getSettings().setAllowContentAccess(false);web.getSettings().setBlockNetworkLoads(true);
  try(InputStream in=getAssets().open("calculator.html")){
   web.loadDataWithBaseURL(null,new String(read(in,300000),UTF_8),"text/html","UTF-8",null);
   content.addView(web,new LinearLayout.LayoutParams(-1,dp(500)));
  }catch(IOException e){error(e);}
 }
 static byte[] read(InputStream in,int max)throws IOException{
  ByteArrayOutputStream bytes=new ByteArrayOutputStream();byte[] block=new byte[8192];int n;
  while((n=in.read(block))!=-1){if(bytes.size()+n>max)throw new IOException("File too large");bytes.write(block,0,n);}return bytes.toByteArray();
 }
 void settings(){
  if(Build.VERSION.SDK_INT>=33)action("Allow notifications",()->requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"},2));
  SharedPreferences prefs=Vault.prefs(this);
  boolean lock=prefs.getBoolean("lock",false);
  action(lock?"Turn off biometric launch lock":"Require biometrics on launch",()->authenticate(()->{prefs.edit().putBoolean("lock",!lock).apply();render();}));
  label("Sync Notes only. A shared HTTPS mobile workspace receives all local Notes. Local project labels and titles stay on this device. Conflicts are preserved in Documents.");
  EditText origin=field("HTTPS server",prefs.getString("bound","")),token=field("Mobile workspace token","");
  token.setInputType(129);token.setImportantForAutofill(View.IMPORTANT_FOR_AUTOFILL_NO);
  action("Connect or rotate token",()->{
   try{Vault.configure(this,origin.getText().toString().trim(),token.getText().toString().trim());render();}
   catch(Exception e){error(e);}finally{token.setText("");}
  });
  if(prefs.contains("token")){
   if(prefs.contains("lastSync"))label("Last sync · "+new Date(prefs.getLong("lastSync",0)));
   action("Sync notes now",()->{
    if(checking)return;checking=true;message("Syncing…");
    new Thread(()->{
     try{int n=Sync.exchange(this);runOnUiThread(()->message("Processed "+n+" changes and remote notes"));}
     catch(Exception e){runOnUiThread(()->error(e));}
     finally{runOnUiThread(()->checking=false);}
    }).start();
   });
   boolean auto=prefs.getBoolean("auto",false);
   action(auto?"Disable background sync":"Enable hourly background sync",()->{Sync.schedule(this,!auto);prefs.edit().putBoolean("auto",!auto).apply();render();});
   action("Forget token",()->{
    Sync.schedule(this,false);prefs.edit().remove("token").remove("iv").remove("auto").apply();
    try{java.security.KeyStore ks=java.security.KeyStore.getInstance("AndroidKeyStore");ks.load(null);ks.deleteEntry("vault");}catch(Exception e){error(e);}
    render();
   });
  }
  updates.controls();
 }
 void media(){
  action("Scan document with camera",()->{
   Uri uri=ScanProvider.address(this);
   ScanProvider.file(this).delete();
   Intent scan=new Intent(android.provider.MediaStore.ACTION_IMAGE_CAPTURE)
      .putExtra(android.provider.MediaStore.EXTRA_OUTPUT,uri)
      
      .addFlags(Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
   scan.setClipData(ClipData.newRawUri("Document scan",uri));
   startActivityForResult(scan,15);
  });
  action("Open image or scanned page",()->startActivityForResult(new Intent(Intent.ACTION_OPEN_DOCUMENT).setType("image/*"),12));
  if(picture!=null){
   ImageView v=new ImageView(this);v.setImageBitmap(picture);content.addView(v,new LinearLayout.LayoutParams(-1,dp(300)));
   action("Rotate 90°",()->{Matrix m=new Matrix();m.postRotate(90);picture=Bitmap.createBitmap(picture,0,0,picture.getWidth(),picture.getHeight(),m,true);render();});
   action("Grayscale",()->{
    Bitmap result=Bitmap.createBitmap(picture.getWidth(),picture.getHeight(),Bitmap.Config.ARGB_8888);
    ColorMatrix cm=new ColorMatrix();cm.setSaturation(0);Paint p=new Paint();p.setColorFilter(new ColorMatrixColorFilter(cm));
    new Canvas(result).drawBitmap(picture,0,0,p);picture=result;render();
   });
   action("Save page as PDF",()->export("application/pdf","Page.pdf",16));
   action("Save PNG",()->export("image/png","Edited.png",13));
  }
  Button record=new Button(this);record.setText("Record microphone");content.addView(record);
  record.setOnClickListener(v->{
   if(recorder!=null){stopRecording();render();return;}
   if(checkSelfPermission("android.permission.RECORD_AUDIO")!=0){requestPermissions(new String[]{"android.permission.RECORD_AUDIO"},1);return;}
   try{
    recording=new File(getFilesDir(),System.currentTimeMillis()+".m4a");
    recorder=new MediaRecorder();recorder.setAudioSource(MediaRecorder.AudioSource.MIC);recorder.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4);
    recorder.setAudioEncoder(MediaRecorder.AudioEncoder.AAC);recorder.setOutputFile(recording);recorder.prepare();recorder.start();record.setText("● Recording · Stop");
   }catch(Exception e){stopRecording();error(e);}
  });
  File[] takes=getFilesDir().listFiles((dir,name)->name.endsWith(".m4a"));
  if(takes!=null)for(File f:takes)action("Export "+f.getName(),()->{if(recorder!=null){message("Stop recording first");return;}exportTake=f;export("audio/mp4",f.getName(),14);});
 }
 void stopRecording(){
  if(recorder==null)return;
  try{recorder.stop();}catch(RuntimeException e){if(recording!=null)recording.delete();message("Recording could not be saved");}
  finally{recorder.release();recorder=null;}
 }
 void export(String mime,String name,int code){startActivityForResult(new Intent(Intent.ACTION_CREATE_DOCUMENT).setType(mime).putExtra(Intent.EXTRA_TITLE,name),code);}
 public void onActivityResult(int request,int result,Intent data){
  super.onActivityResult(request,result,data);
  if(request==15){
   revokeUriPermission(ScanProvider.address(this),Intent.FLAG_GRANT_WRITE_URI_PERMISSION|Intent.FLAG_GRANT_READ_URI_PERMISSION);
   if(result!=RESULT_OK){ScanProvider.file(this).delete();return;}
   data=new Intent().setData(ScanProvider.address(this));
  }
  if(result!=RESULT_OK||data==null||data.getData()==null)return;
  Uri uri=data.getData();
  try{
   if(request==10){try(InputStream in=getContentResolver().openInputStream(uri)){editor(-1,"",new String(read(in,750000),UTF_8),"",false);}}
   if(request==12||request==15){
    android.graphics.ImageDecoder.Source src=ImageDecoder.createSource(getContentResolver(),uri);
    picture=ImageDecoder.decodeBitmap(src,(decoder,info,s)->{
     decoder.setAllocator(ImageDecoder.ALLOCATOR_SOFTWARE);
     decoder.setTargetSampleSize(Math.max(1,(Math.max(info.getSize().getWidth(),info.getSize().getHeight())+3071)/3072));
    });
    if(request==15){
     Bitmap scan=Bitmap.createBitmap(picture.getWidth(),picture.getHeight(),Bitmap.Config.ARGB_8888);
     ColorMatrix gray=new ColorMatrix();gray.setSaturation(0);
     gray.postConcat(new ColorMatrix(new float[]{1.45f,0,0,0,-42,0,1.45f,0,0,-42,0,0,1.45f,0,-42,0,0,0,1,0}));
     Paint paint=new Paint();paint.setColorFilter(new ColorMatrixColorFilter(gray));new Canvas(scan).drawBitmap(picture,0,0,paint);
     picture=scan;ScanProvider.file(this).delete();
    }
    render();
   }
   if(request==11||request==13||request==14||request==16){
    if((request==13||request==16)&&picture==null)throw new IOException("Reopen the image before exporting");
    if(request==11&&exporting==null&&editing)exporting=editText.getText().toString();
    if(request==14&&exportTake==null)throw new IOException("Select the recording again");
    if(request==11&&exporting==null)throw new IOException("Reopen the document before exporting");
    try(OutputStream out=getContentResolver().openOutputStream(uri,"wt")){
     if(request==16){
      android.graphics.pdf.PdfDocument pdf=new android.graphics.pdf.PdfDocument();
      try{
       android.graphics.pdf.PdfDocument.Page page=pdf.startPage(new android.graphics.pdf.PdfDocument.PageInfo.Builder(595,842,1).create());
       float scale=Math.min(555f/picture.getWidth(),802f/picture.getHeight());
       Canvas canvas=page.getCanvas();canvas.translate(20,20);canvas.scale(scale,scale);canvas.drawBitmap(picture,0,0,null);
       pdf.finishPage(page);pdf.writeTo(out);
      }finally{pdf.close();}
     }
     if(request==11)out.write(Objects.requireNonNull(exporting).getBytes(UTF_8));
     if(request==13&&!picture.compress(Bitmap.CompressFormat.PNG,100,out))throw new IOException("PNG export failed");
     if(request==14)try(InputStream in=new FileInputStream(exportTake)){byte[] block=new byte[65536];int n;while((n=in.read(block))!=-1)out.write(block,0,n);}
    }
    message("Exported");
   }
  }catch(Exception e){error(e);}
 }
 public void onStop(){if(recorder!=null){stopRecording();render();}super.onStop();}
 public void onResume(){super.onResume();if(unlocked)updates.resume();}
 public void onDestroy(){ui.removeCallbacksAndMessages(null);stopRecording();vault.close();updates.close();super.onDestroy();}
}
