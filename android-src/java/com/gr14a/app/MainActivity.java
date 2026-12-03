package com.gr14a.app;

import android.app.Activity;
import android.app.AlertDialog;
import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ActivityInfo;
import android.graphics.Color;
import android.media.AudioAttributes;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.VibrationAttributes;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.os.VibratorManager;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import java.io.BufferedReader;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import org.json.JSONObject;

public class MainActivity extends Activity {

    private static final String LEGACY_PACKAGE = "com.gr14a.finance";
    private WebView webView;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setRequestedOrientation(ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE);

        Window window = getWindow();
        if (window != null) {
            window.setStatusBarColor(Color.parseColor("#0B0A10"));
            window.setNavigationBarColor(Color.parseColor("#0B0A10"));
        }

        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.parseColor("#0B0A10"));
        root.setFitsSystemWindows(false);

        webView = new WebView(this);
        webView.setBackgroundColor(Color.parseColor("#0B0A10"));
        webView.setVerticalScrollBarEnabled(false);
        webView.setHorizontalScrollBarEnabled(false);
        webView.setOverScrollMode(WebView.OVER_SCROLL_NEVER);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(false);
        settings.setAllowFileAccessFromFileURLs(false);
        settings.setAllowUniversalAccessFromFileURLs(false);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setTextZoom(100);

        webView.removeJavascriptInterface("searchBoxJavaBridge_");
        webView.removeJavascriptInterface("accessibility");
        webView.removeJavascriptInterface("accessibilityTraversal");
        webView.addJavascriptInterface(new Bridge(), "AndroidBridge");
        webView.setWebChromeClient(new WebChromeClient());
        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (uri == null) return false;
                String url = uri.toString();
                String internalPrefix = "file://" + getFilesDir().getAbsolutePath();
                if (url.startsWith("file:///android_asset/") || url.startsWith(internalPrefix)) {
                    return false;
                }
                try {
                    Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                    startActivity(intent);
                } catch (Exception ignored) {
                }
                return true;
            }
        });

        root.addView(
            webView,
            new FrameLayout.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        );
        setContentView(root);
        applyImmersiveMode();

        if (Build.VERSION.SDK_INT >= 33) {
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(
                OnBackInvokedDispatcher.PRIORITY_DEFAULT,
                new OnBackInvokedCallback() {
                    @Override
                    public void onBackInvoked() {
                        handleBackNavigation();
                    }
                }
            );
        }

        int localVer = readLocalVersionCode();
        File otaFile = new File(new File(getFilesDir(), "ota_www"), "index.html");
        SharedPreferences otaPrefs = getSharedPreferences("gr14a_ota", Context.MODE_PRIVATE);
        if (otaFile.exists() && otaFile.length() > 10000 && otaPrefs.getInt("apk_ver", 0) == localVer) {
            webView.loadUrl("file://" + otaFile.getAbsolutePath());
        } else {
            webView.loadUrl("file:///android_asset/www/index.html");
        }
        syncOtaAssetsAsync(localVer);
        promptUninstallLegacyPackageIfPresent();
    }

    private void promptUninstallLegacyPackageIfPresent() {
        try {
            getPackageManager().getPackageInfo(LEGACY_PACKAGE, 0);
        } catch (Exception notInstalled) {
            return;
        }
        try {
            new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Dialog_Alert)
                .setTitle("Remover versão antiga")
                .setMessage("A nova versão GR14A 2.9.0 com o módulo Automóvel já está ativa. Deseja remover o aplicativo antigo para manter apenas um ícone no celular?")
                .setPositiveButton("Remover antiga", new DialogInterface.OnClickListener() {
                    @Override
                    public void onClick(DialogInterface dialog, int which) {
                        try {
                            Intent uninstall = new Intent(Intent.ACTION_DELETE, Uri.parse("package:" + LEGACY_PACKAGE));
                            startActivity(uninstall);
                        } catch (Exception ignored) {
                        }
                    }
                })
                .setNegativeButton("Depois", null)
                .show();
        } catch (Exception ignored) {
        }
    }

    private int readLocalVersionCode() {
        try {
            return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
        } catch (Exception e) {
            return 15;
        }
    }

    private String httpGetText(String urlStr) {
        HttpURLConnection conn = null;
        try {
            URL url = new URL(urlStr);
            conn = (HttpURLConnection) url.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(9000);
            conn.setReadTimeout(12000);
            conn.setRequestProperty("User-Agent", "GR14A-Android/2.9");
            int code = conn.getResponseCode();
            if (code >= 200 && code < 300) {
                StringBuilder sb = new StringBuilder();
                BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8));
                try {
                    String line;
                    while ((line = br.readLine()) != null) {
                        sb.append(line).append('\n');
                    }
                } finally {
                    br.close();
                }
                return sb.toString();
            }
        } catch (Exception ignored) {
        } finally {
            if (conn != null) conn.disconnect();
        }
        return null;
    }

    private void syncOtaAssetsAsync(final int localVer) {
        new Thread(new Runnable() {
            @Override
            public void run() {
                try {
                    String swBody = httpGetText("https://raw.githubusercontent.com/warzonisoficial-gif/gr14a/main/sw.js?t=" + System.currentTimeMillis());
                    if (swBody == null || swBody.isEmpty()) return;
                    int q1 = swBody.indexOf("gr14a-pwa-v");
                    if (q1 < 0) return;
                    int q2 = swBody.indexOf("\"", q1);
                    if (q2 < 0) return;
                    String remoteCacheTag = swBody.substring(q1, q2).trim();
                    if (remoteCacheTag.isEmpty()) return;

                    SharedPreferences prefs = getSharedPreferences("gr14a_ota", Context.MODE_PRIVATE);
                    String savedTag = prefs.getString("cache_tag", "gr14a-pwa-v46");
                    if (remoteCacheTag.equals(savedTag) && prefs.getInt("apk_ver", 0) == localVer) {
                        return;
                    }

                    String bundleHtml = httpGetText("https://raw.githubusercontent.com/warzonisoficial-gif/gr14a/main/GR14A-Arquivo-Unico.html?t=" + System.currentTimeMillis());
                    if (bundleHtml == null || bundleHtml.length() < 50000 || !bundleHtml.contains("GR14AEngine") || !bundleHtml.contains("</html>")) {
                        return;
                    }

                    File otaDir = new File(getFilesDir(), "ota_www");
                    if (!otaDir.exists()) {
                        otaDir.mkdirs();
                    }
                    File targetFile = new File(otaDir, "index.html");
                    File tmpFile = new File(otaDir, "index.html.tmp");
                    FileOutputStream fos = new FileOutputStream(tmpFile, false);
                    try {
                        fos.write(bundleHtml.getBytes(StandardCharsets.UTF_8));
                        fos.flush();
                    } finally {
                        fos.close();
                    }
                    if (targetFile.exists()) {
                        targetFile.delete();
                    }
                    if (tmpFile.renameTo(targetFile)) {
                        prefs.edit()
                            .putString("cache_tag", remoteCacheTag)
                            .putInt("apk_ver", localVer)
                            .apply();
                    }
                } catch (Exception ignored) {
                }
            }
        }).start();
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) {
            applyImmersiveMode();
        }
    }

    @SuppressWarnings("deprecation")
    private void applyImmersiveMode() {
        Window window = getWindow();
        if (window == null) return;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController ctrl = window.getInsetsController();
            if (ctrl != null) {
                ctrl.hide(WindowInsets.Type.statusBars() | WindowInsets.Type.navigationBars());
                ctrl.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
            }
        } else {
            View decor = window.getDecorView();
            decor.setSystemUiVisibility(
                View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
            );
        }
    }

    private void handleBackNavigation() {
        if (webView == null) {
            finish();
            return;
        }
        webView.evaluateJavascript(
            "(function(){ return window.gr14aHandleBack ? window.gr14aHandleBack() : false; })()",
            value -> {
                if (!"true".equals(value)) {
                    finish();
                }
            }
        );
    }

    @Override
    @SuppressWarnings("deprecation")
    public void onBackPressed() {
        handleBackNavigation();
    }

    @Override
    protected void onDestroy() {
        if (webView != null) {
            webView.destroy();
            webView = null;
        }
        super.onDestroy();
    }

    public class Bridge {
        @JavascriptInterface
        @SuppressWarnings("deprecation")
        public void vibrate(int ms) {
            try {
                Vibrator v = null;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    VibratorManager vm = (VibratorManager) getSystemService(Context.VIBRATOR_MANAGER_SERVICE);
                    if (vm != null) {
                        v = vm.getDefaultVibrator();
                    }
                }
                if (v == null) {
                    v = (Vibrator) getSystemService(Context.VIBRATOR_SERVICE);
                }
                if (v != null && v.hasVibrator()) {
                    int dur = Math.max(38, Math.min(80, ms));
                    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                        VibrationAttributes attrs = VibrationAttributes.createForUsage(VibrationAttributes.USAGE_MEDIA);
                        v.vibrate(VibrationEffect.createOneShot(dur, 235), attrs);
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        AudioAttributes audioAttrs = new AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_GAME)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION)
                            .build();
                        v.vibrate(VibrationEffect.createOneShot(dur, 230), audioAttrs);
                    } else {
                        v.vibrate(dur);
                    }
                }
            } catch (Exception ignored) {
            }
        }

        @JavascriptInterface
        public void copyText(final String text) {
            runOnUiThread(() -> {
                try {
                    ClipboardManager cb = (ClipboardManager) getSystemService(Context.CLIPBOARD_SERVICE);
                    if (cb != null) {
                        cb.setPrimaryClip(ClipData.newPlainText("GR14A", text));
                    }
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void shareWhatsApp(final String text) {
            runOnUiThread(() -> {
                try {
                    Intent sendIntent = new Intent(Intent.ACTION_SEND);
                    sendIntent.setType("text/plain");
                    sendIntent.putExtra(Intent.EXTRA_TEXT, text);
                    sendIntent.setPackage("com.whatsapp");
                    startActivity(sendIntent);
                } catch (Exception e1) {
                    try {
                        Intent sendBiz = new Intent(Intent.ACTION_SEND);
                        sendBiz.setType("text/plain");
                        sendBiz.putExtra(Intent.EXTRA_TEXT, text);
                        sendBiz.setPackage("com.whatsapp.w4b");
                        startActivity(sendBiz);
                    } catch (Exception e2) {
                        try {
                            Intent chooser = new Intent(Intent.ACTION_SEND);
                            chooser.setType("text/plain");
                            chooser.putExtra(Intent.EXTRA_TEXT, text);
                            startActivity(Intent.createChooser(chooser, "Compartilhar GR14A"));
                        } catch (Exception ignored) {
                        }
                    }
                }
            });
        }

        @JavascriptInterface
        public boolean isNativeApk() {
            return true;
        }

        @JavascriptInterface
        public int getAppVersionCode() {
            try {
                return getPackageManager().getPackageInfo(getPackageName(), 0).versionCode;
            } catch (Exception e) {
                return 15;
            }
        }

        @JavascriptInterface
        public String getDeviceModel() {
            try {
                String man = Build.MANUFACTURER != null ? Build.MANUFACTURER.trim() : "";
                String mod = Build.MODEL != null ? Build.MODEL.trim() : "";
                String brandModel = mod.toLowerCase().startsWith(man.toLowerCase())
                    ? mod
                    : (man + " " + mod).trim();
                if (!brandModel.isEmpty()) {
                    brandModel = Character.toUpperCase(brandModel.charAt(0)) + brandModel.substring(1);
                }
                return brandModel + " (Android " + Build.VERSION.RELEASE + ")";
            } catch (Exception e) {
                return "Android APK";
            }
        }

        @JavascriptInterface
        public void postSupabaseRpc(final String reqId, final String rpcName, final String jsonBody) {
            if (rpcName == null || (
                !"ping_device".equals(rpcName)
                && !"get_admin_stats".equals(rpcName)
                && !"change_admin_pin".equals(rpcName)
            )) {
                deliverHttpResult(reqId, "");
                return;
            }
            new Thread(() -> {
                String result = "";
                HttpURLConnection conn = null;
                try {
                    URL url = new URL("https://zczetgwgcmwdaiwvwnep.supabase.co/rest/v1/rpc/" + rpcName);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setRequestMethod("POST");
                    conn.setConnectTimeout(8000);
                    conn.setReadTimeout(8000);
                    conn.setDoOutput(true);
                    conn.setRequestProperty("apikey", "sb_publishable_FnoTfGLO75J652fLQUpYrQ_-tlzXnlD");
                    conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
                    conn.setRequestProperty("Accept", "application/json");
                    byte[] payloadBytes = (jsonBody != null ? jsonBody : "{}").getBytes(StandardCharsets.UTF_8);
                    conn.getOutputStream().write(payloadBytes);
                    int code = conn.getResponseCode();
                    if (code >= 200 && code < 300) {
                        StringBuilder sb = new StringBuilder();
                        try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                            String line;
                            while ((line = br.readLine()) != null) {
                                sb.append(line);
                            }
                        }
                        result = sb.toString();
                    }
                } catch (Exception ignored) {
                } finally {
                    if (conn != null) conn.disconnect();
                }
                deliverHttpResult(reqId, result);
            }).start();
        }

        @JavascriptInterface
        public void openExternalUrl(final String urlStr) {
            runOnUiThread(() -> {
                try {
                    if (urlStr != null && urlStr.startsWith("https://")) {
                        Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(urlStr));
                        startActivity(intent);
                    }
                } catch (Exception ignored) {
                }
            });
        }

        @JavascriptInterface
        public void fetchUrl(final String reqId, final String urlStr) {
            if (urlStr == null || (
                !urlStr.startsWith("https://servicodados.ibge.gov.br/")
                && !urlStr.startsWith("https://brasilapi.com.br/")
                && !urlStr.startsWith("https://economia.awesomeapi.com.br/")
                && !urlStr.startsWith("https://api.bcb.gov.br/")
                && !urlStr.startsWith("https://warzonisoficial-gif.github.io/")
                && !urlStr.startsWith("https://raw.githubusercontent.com/warzonisoficial-gif/gr14a/")
            )) {
                deliverHttpResult(reqId, "");
                return;
            }
            new Thread(() -> {
                String result = "";
                HttpURLConnection conn = null;
                try {
                    URL url = new URL(urlStr);
                    conn = (HttpURLConnection) url.openConnection();
                    conn.setRequestMethod("GET");
                    conn.setConnectTimeout(8000);
                    conn.setReadTimeout(8000);
                    conn.setRequestProperty("Accept", "application/json");
                    conn.setRequestProperty("User-Agent", "GR14A-Android/2.9");
                    int code = conn.getResponseCode();
                    if (code >= 200 && code < 300) {
                        StringBuilder sb = new StringBuilder();
                        try (BufferedReader br = new BufferedReader(new InputStreamReader(conn.getInputStream(), StandardCharsets.UTF_8))) {
                            String line;
                            while ((line = br.readLine()) != null) {
                                sb.append(line);
                            }
                        }
                        result = sb.toString();
                    }
                } catch (Exception ignored) {
                } finally {
                    if (conn != null) conn.disconnect();
                }
                deliverHttpResult(reqId, result);
            }).start();
        }

        private void deliverHttpResult(final String reqId, final String body) {
            runOnUiThread(() -> {
                if (webView == null) return;
                String safeId = JSONObject.quote(reqId);
                String safeBody = JSONObject.quote(body != null ? body : "");
                webView.evaluateJavascript(
                    "window.__gr14aNativeHttpCb && window.__gr14aNativeHttpCb(" + safeId + "," + safeBody + ");",
                    null
                );
            });
        }
    }
}
