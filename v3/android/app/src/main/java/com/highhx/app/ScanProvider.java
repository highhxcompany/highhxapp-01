package com.highhx.app;

import android.content.*;
import android.net.Uri;
import android.database.*;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.*;

/** One temporary camera output. No arbitrary paths or directory access. */
public class ScanProvider extends ContentProvider {
 public boolean onCreate(){return true;}
 static Uri address(Context c){return Uri.parse("content://"+c.getPackageName()+".scan/page.jpg");}
 static File file(Context c){return new File(c.getCacheDir(),"camera-page.jpg");}
 private void check(Uri u){if(!address(getContext()).equals(u))throw new IllegalArgumentException("Invalid scan URI");}
 public ParcelFileDescriptor openFile(Uri u,String mode)throws FileNotFoundException{
  check(u);return ParcelFileDescriptor.open(file(getContext()),ParcelFileDescriptor.parseMode(mode));
 }
 public String getType(Uri u){check(u);return "image/jpeg";}
 public Cursor query(Uri u,String[] cols,String sel,String[] args,String order){
  check(u);MatrixCursor result=new MatrixCursor(new String[]{OpenableColumns.DISPLAY_NAME,OpenableColumns.SIZE});
  result.addRow(new Object[]{"page.jpg",file(getContext()).length()});return result;
 }
 public int update(Uri u,ContentValues v,String s,String[] a){throw new UnsupportedOperationException();}
 public int delete(Uri u,String s,String[] a){throw new UnsupportedOperationException();}
 public Uri insert(Uri u,ContentValues v){throw new UnsupportedOperationException();}
}
