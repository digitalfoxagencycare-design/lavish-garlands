package com.lavishgarlands.admin;

import android.app.Activity;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.print.PrintAttributes;
import android.print.PrintManager;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "OrderDocuments")
public class OrderDocuments extends Plugin {
    @PluginMethod
    public void saveCsv(PluginCall call) {
        if (call.getString("csv") == null) {
            call.reject("Missing order export");
            return;
        }
        Intent choose = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("text/csv")
            .putExtra(Intent.EXTRA_TITLE, "lavish-orders.csv");
        startActivityForResult(call, choose, "saveSelected");
    }

    @ActivityCallback
    private void saveSelected(PluginCall call, ActivityResult result) {
        if (call == null) return;
        if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null) {
            call.resolve();
            return;
        }
        Uri file = result.getData().getData();
        if (file == null || !"content".equals(file.getScheme())) {
            call.reject("Invalid destination");
            return;
        }
        execute(() -> {
            try (OutputStream stream = getContext().getContentResolver().openOutputStream(file, "wt")) {
                if (stream == null) throw new java.io.IOException();
                stream.write(call.getString("csv").getBytes(StandardCharsets.UTF_8));
            } catch (Exception ex) {
                call.reject("Unable to write CSV");
                return;
            }
            call.resolve();
        });
    }

    @PluginMethod
    public void printSlip(PluginCall call) {
        String html = call.getString("html");
        if (html == null) {
            call.reject("Missing receipt");
            return;
        }
        getActivity().runOnUiThread(() -> {
            PrintManager manager = (PrintManager) getActivity().getSystemService(Context.PRINT_SERVICE);
            if (manager == null) {
                call.reject("Printing unavailable");
                return;
            }
            // Isolate the receipt from dashboard content and the Capacitor bridge.
            WebView receipt = new WebView(getActivity());
            receipt.getSettings().setBlockNetworkLoads(true);
            receipt.getSettings().setAllowFileAccess(false);
            receipt.getSettings().setAllowContentAccess(false);
            receipt.setWebViewClient(new WebViewClient() {
                @Override
                public void onPageFinished(WebView page, String url) {
                    page.setWebViewClient(null);
                    String name = "Lavish Garlands order";
                    manager.print(name, page.createPrintDocumentAdapter(name), new PrintAttributes.Builder().build());
                    call.resolve();
                }
            });
            receipt.loadDataWithBaseURL(null, "<meta charset='utf-8'><style>body{font:14px sans-serif;overflow-wrap:anywhere}.ops-pair{display:flex;justify-content:space-between;gap:10px;padding:6px 0}</style>" + html, "text/html", "UTF-8", null);
        });
    }
}
