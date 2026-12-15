package com.highhx.app;
import android.content.Context;
import com.android.billingclient.api.*;
import java.util.function.Consumer;

/** Internal only. Return purchase tokens to a trusted verification service, never to local preferences. */
final class PlayReceipts implements BillingClientStateListener, AutoCloseable {
 private final BillingClient client;
 private final Consumer<Purchase> receipt;
 private final Consumer<String> error;
 PlayReceipts(Context context,Consumer<Purchase> sink,Consumer<String> errors){
  receipt=sink;error=errors;
  client=BillingClient.newBuilder(context).enablePendingPurchases(PendingPurchasesParams.newBuilder().enableOneTimeProducts().build())
    .setListener((result,list)->{if(list!=null)accept(result,list);else error.accept(result.getDebugMessage());}).build();
 }
 void restore(){client.startConnection(this);}
 private void accept(BillingResult result,java.util.List<Purchase> list){
  if(result.getResponseCode()!=BillingClient.BillingResponseCode.OK){error.accept(result.getDebugMessage());return;}
  for(Purchase purchase:list)if(purchase.getPurchaseState()==Purchase.PurchaseState.PURCHASED)receipt.accept(purchase);
 }
 public void onBillingSetupFinished(BillingResult result){
  if(result.getResponseCode()!=BillingClient.BillingResponseCode.OK){error.accept(result.getDebugMessage());return;}
  for(String type:new String[]{BillingClient.ProductType.INAPP,BillingClient.ProductType.SUBS})
   client.queryPurchasesAsync(QueryPurchasesParams.newBuilder().setProductType(type).build(),this::accept);
 }
 public void onBillingServiceDisconnected(){error.accept("Billing disconnected");}
 public void close(){client.endConnection();}
}
