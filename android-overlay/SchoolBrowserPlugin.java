package app.yuandian.personal;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ContentResolver;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.media.MediaScannerConnection;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.provider.MediaStore;
import android.util.Base64;
import android.util.TypedValue;
import android.view.Gravity;
import android.view.HapticFeedbackConstants;
import android.view.View;
import android.view.ViewGroup;
import android.view.Window;
import android.webkit.CookieManager;
import android.webkit.MimeTypeMap;
import android.webkit.ValueCallback;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;

import androidx.appcompat.app.AppCompatDelegate;
import androidx.core.content.FileProvider;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import java.util.HashMap;
import java.util.HashSet;
import java.util.Iterator;
import java.util.Locale;
import java.util.Map;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.GZIPInputStream;

/**
 * 原点 (YuanDian) Android Native Bridge Plugin.
 * Handles:
 *  - Visible & hidden WebViews with shared CookieManager (HAUST EAMS / Chaoxing)
 *  - Domain-scoped cookie clearing
 *  - CORS-free native HTTP requests (RSS, GitHub API, Wikipedia, Bilibili, Meting/Parser APIs)
 *  - Direct MediaStore media downloads (Pictures/原点, Music/原点, Movies/原点, Downloads/原点)
 *  - Theme / edge-to-edge status bar / haptics / app launch / gallery save
 */
@CapacitorPlugin(
    name = "SchoolBrowser",
    permissions = {
        @Permission(alias = "storage", strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE })
    }
)
public class SchoolBrowserPlugin extends Plugin {
    private static final String TAG = "YuanDianBrowser";
    private static final String FOLDER_NAME = "原点";
    private static final String DEFAULT_UA =
        "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";

    private static final Set<String> ALLOWED_LAUNCH_PACKAGES = new HashSet<>(Arrays.asList(
        "com.chaoxing.mobile",
        "com.lantu.MobileCampus.haust"
    ));

    private static final int MAX_HTTP_BYTES = 6 * 1024 * 1024;
    private static SchoolBrowserPlugin activeInstance;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService ioPool = Executors.newCachedThreadPool();

    private FrameLayout overlay;
    private WebView visibleWv;
    private TextView titleView;
    private ProgressBar progressBar;

    private WebView hiddenWv;
    private PluginCall pendingLoadCall;
    private Runnable pendingLoadTimeout;

    private final Runnable cookieFlushTask = new Runnable() {
        @Override
        public void run() {
            flushCookies();
            if (overlay != null) main.postDelayed(this, 3000);
        }
    };

    private boolean isDarkThemeActive() {
        int night = getContext().getResources().getConfiguration().uiMode
            & android.content.res.Configuration.UI_MODE_NIGHT_MASK;
        return night == android.content.res.Configuration.UI_MODE_NIGHT_YES;
    }

    @Override
    public void load() {
        super.load();
        activeInstance = this;
        main.post(() -> {
            try {
                CookieManager cm = CookieManager.getInstance();
                cm.setAcceptCookie(true);
            } catch (Throwable ignored) {}
        });
    }

    @Override
    protected void handleOnDestroy() {
        if (activeInstance == this) activeInstance = null;
        main.removeCallbacks(cookieFlushTask);
        if (pendingLoadTimeout != null) main.removeCallbacks(pendingLoadTimeout);
        ioPool.shutdownNow();
        super.handleOnDestroy();
    }

    public static boolean handleGlobalBackPress() {
        SchoolBrowserPlugin inst = activeInstance;
        if (inst == null || inst.overlay == null) return false;
        if (inst.visibleWv != null && inst.visibleWv.canGoBack()) {
            inst.visibleWv.goBack();
            return true;
        }
        inst.closeOverlayInternal();
        return true;
    }

    private void flushCookies() {
        try {
            CookieManager.getInstance().flush();
        } catch (Throwable ignored) {}
    }

    private String maybeUpgradeChaoxing(String rawUrl) {
        if (rawUrl == null) return null;
        try {
            Uri u = Uri.parse(rawUrl);
            String host = u.getHost();
            if ("http".equalsIgnoreCase(u.getScheme()) && host != null
                && host.toLowerCase(Locale.ROOT).endsWith(".chaoxing.com")) {
                return u.buildUpon().scheme("https").build().toString();
            }
        } catch (Throwable ignored) {}
        return rawUrl;
    }

    private int dp(int value) {
        return Math.round(TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP, value, getContext().getResources().getDisplayMetrics()
        ));
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView(WebView wv, boolean blockImages) {
        WebSettings s = wv.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setDatabaseEnabled(true);
        s.setLoadWithOverviewMode(true);
        s.setUseWideViewPort(true);
        s.setSupportZoom(true);
        s.setBuiltInZoomControls(true);
        s.setDisplayZoomControls(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setCacheMode(WebSettings.LOAD_DEFAULT);
        s.setUserAgentString(DEFAULT_UA);
        s.setLoadsImagesAutomatically(!blockImages);
        s.setBlockNetworkImage(blockImages);

        CookieManager cm = CookieManager.getInstance();
        cm.setAcceptCookie(true);
        cm.setAcceptThirdPartyCookies(wv, true);
    }

    // ------------------------------------------------------------------
    // Visible Overlay WebView (Login / In-app school portal browsing)
    // ------------------------------------------------------------------
    @PluginMethod
    public void open(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.isEmpty()) {
            call.reject("Missing url");
            return;
        }
        String upgraded = maybeUpgradeChaoxing(url);
        String title = call.getString("title", "网页登录");

        main.post(() -> {
            try {
                Activity act = getActivity();
                if (act == null) {
                    call.reject("Activity unavailable");
                    return;
                }
                if (overlay == null) buildOverlay(act);
                titleView.setText(title);
                overlay.setVisibility(View.VISIBLE);
                overlay.bringToFront();
                visibleWv.requestFocus();
                visibleWv.loadUrl(upgraded);
                main.removeCallbacks(cookieFlushTask);
                main.postDelayed(cookieFlushTask, 3000);
                JSObject ret = new JSObject();
                ret.put("ok", true);
                call.resolve(ret);
            } catch (Throwable e) {
                call.reject("Failed to open overlay: " + e.getMessage());
            }
        });
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void buildOverlay(Activity act) {
        boolean dark = isDarkThemeActive();
        int bgColor = dark ? Color.parseColor("#111110") : Color.parseColor("#F7F5F0");
        int barColor = dark ? Color.parseColor("#191917") : Color.parseColor("#FFFFFF");
        int textColor = dark ? Color.parseColor("#EBE8E1") : Color.parseColor("#141413");
        int mutedColor = dark ? Color.parseColor("#96928A") : Color.parseColor("#68655E");
        int borderColor = dark ? Color.parseColor("#2B2A27") : Color.parseColor("#E2DDD2");

        overlay = new FrameLayout(act);
        overlay.setBackgroundColor(bgColor);
        overlay.setClickable(true);
        overlay.setFocusable(false);
        overlay.setFocusableInTouchMode(false);

        LinearLayout column = new LinearLayout(act);
        column.setOrientation(LinearLayout.VERTICAL);

        LinearLayout bar = new LinearLayout(act);
        bar.setOrientation(LinearLayout.HORIZONTAL);
        bar.setGravity(Gravity.CENTER_VERTICAL);
        bar.setBackgroundColor(barColor);
        bar.setPadding(dp(8), dp(6), dp(8), dp(6));
        bar.setMinimumHeight(dp(48));

        TextView backBtn = new TextView(act);
        backBtn.setText("返回");
        backBtn.setTextColor(mutedColor);
        backBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        backBtn.setPadding(dp(12), dp(8), dp(12), dp(8));
        backBtn.setOnClickListener(v -> {
            if (visibleWv != null && visibleWv.canGoBack()) {
                visibleWv.goBack();
            } else {
                closeOverlayInternal();
            }
        });

        titleView = new TextView(act);
        titleView.setTextColor(textColor);
        titleView.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        titleView.setSingleLine(true);
        titleView.setGravity(Gravity.CENTER);
        titleView.setPadding(dp(8), 0, dp(8), 0);

        TextView doneBtn = new TextView(act);
        doneBtn.setText("完成");
        doneBtn.setTextColor(textColor);
        doneBtn.setTextSize(TypedValue.COMPLEX_UNIT_SP, 14);
        doneBtn.setPadding(dp(12), dp(8), dp(12), dp(8));
        doneBtn.setOnClickListener(v -> closeOverlayInternal());

        bar.addView(backBtn, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        bar.addView(titleView, new LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f));
        bar.addView(doneBtn, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT));

        View divider = new View(act);
        divider.setBackgroundColor(borderColor);

        progressBar = new ProgressBar(act, null, android.R.attr.progressBarStyleHorizontal);
        progressBar.setMax(100);
        progressBar.setVisibility(View.GONE);

        visibleWv = new WebView(act);
        visibleWv.setFocusable(true);
        visibleWv.setFocusableInTouchMode(true);
        visibleWv.setOnTouchListener((v, event) -> {
            switch (event.getAction()) {
                case android.view.MotionEvent.ACTION_DOWN:
                case android.view.MotionEvent.ACTION_UP:
                    if (!v.hasFocus()) {
                        v.requestFocus(View.FOCUS_DOWN);
                    }
                    break;
                default:
                    break;
            }
            return false;
        });
        configureWebView(visibleWv, false);
        visibleWv.setWebChromeClient(new android.webkit.WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (progressBar != null) {
                    progressBar.setVisibility(newProgress < 100 ? View.VISIBLE : View.GONE);
                    progressBar.setProgress(newProgress);
                }
            }
        });
        visibleWv.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String reqUrl = request.getUrl().toString();
                if (!reqUrl.startsWith("http://") && !reqUrl.startsWith("https://")) {
                    return true;
                }
                String upgraded = maybeUpgradeChaoxing(reqUrl);
                if (!upgraded.equals(reqUrl)) {
                    view.loadUrl(upgraded);
                    return true;
                }
                return false;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                flushCookies();
                JSObject ev = new JSObject();
                ev.put("url", url == null ? "" : url);
                notifyListeners("browserUrlChanged", ev);
            }
        });

        column.addView(bar, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        column.addView(divider, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, 1));
        column.addView(progressBar, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, dp(2)));
        column.addView(visibleWv, new LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));

        overlay.addView(column, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));

        ViewCompat.setOnApplyWindowInsetsListener(overlay, (v, insets) -> {
            Insets bars = insets.getInsets(
                WindowInsetsCompat.Type.statusBars()
                | WindowInsetsCompat.Type.displayCutout()
                | WindowInsetsCompat.Type.navigationBars()
                | WindowInsetsCompat.Type.ime()
            );
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return insets;
        });

        ViewGroup root = act.findViewById(android.R.id.content);
        root.addView(overlay, new FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT));
        ViewCompat.requestApplyInsets(overlay);
    }

    private void closeOverlayInternal() {
        main.post(() -> {
            flushCookies();
            main.removeCallbacks(cookieFlushTask);
            if (overlay != null) {
                overlay.setVisibility(View.GONE);
            }
            String lastUrl = "";
            if (visibleWv != null) {
                lastUrl = visibleWv.getUrl() == null ? "" : visibleWv.getUrl();
            }
            JSObject ev = new JSObject();
            ev.put("url", lastUrl);
            notifyListeners("browserClosed", ev);
        });
    }

    @PluginMethod
    public void close(PluginCall call) {
        closeOverlayInternal();
        call.resolve();
    }

    @PluginMethod
    public void isOpen(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("open", overlay != null && overlay.getVisibility() == View.VISIBLE);
        call.resolve(ret);
    }

    @PluginMethod
    public void evalOverlay(PluginCall call) {
        String js = call.getString("js");
        if (js == null) {
            call.reject("Missing js");
            return;
        }
        main.post(() -> {
            if (visibleWv == null) {
                JSObject ret = new JSObject();
                ret.put("value", "");
                call.resolve(ret);
                return;
            }
            visibleWv.evaluateJavascript(js, value -> {
                JSObject ret = new JSObject();
                ret.put("value", unquoteJsResult(value));
                call.resolve(ret);
            });
        });
    }

    // ------------------------------------------------------------------
    // Hidden Background WebView (EAMS & Chaoxing DOM fetching)
    // ------------------------------------------------------------------
    private void ensureHiddenWebView() {
        if (hiddenWv != null) return;
        Activity act = getActivity();
        if (act == null) return;
        hiddenWv = new WebView(act);
        configureWebView(hiddenWv, true);
        hiddenWv.setVisibility(View.INVISIBLE);
        ViewGroup root = act.findViewById(android.R.id.content);
        FrameLayout.LayoutParams lp = new FrameLayout.LayoutParams(1, 1);
        root.addView(hiddenWv, 0, lp);

        hiddenWv.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                String reqUrl = request.getUrl().toString();
                if (!reqUrl.startsWith("http://") && !reqUrl.startsWith("https://")) return true;
                String upgraded = maybeUpgradeChaoxing(reqUrl);
                if (!upgraded.equals(reqUrl)) {
                    view.loadUrl(upgraded);
                    return true;
                }
                return false;
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                flushCookies();
                finishPendingLoad(url, null);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                if (request != null && request.isForMainFrame()) {
                    finishPendingLoad(view.getUrl(), error.getDescription() != null ? error.getDescription().toString() : "load error");
                }
            }
        });
    }

    private void finishPendingLoad(String url, String error) {
        PluginCall call = pendingLoadCall;
        if (call == null) return;
        pendingLoadCall = null;
        if (pendingLoadTimeout != null) {
            main.removeCallbacks(pendingLoadTimeout);
            pendingLoadTimeout = null;
        }
        if (error != null) {
            call.reject(error);
        } else {
            JSObject ret = new JSObject();
            ret.put("url", url == null ? "" : url);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void load(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.isEmpty()) {
            call.reject("Missing url");
            return;
        }
        String upgraded = maybeUpgradeChaoxing(url);
        int timeoutMs = call.getInt("timeoutMs", 22000);
        String referer = call.getString("referer", "");

        main.post(() -> {
            ensureHiddenWebView();
            if (hiddenWv == null) {
                call.reject("Hidden WebView unavailable");
                return;
            }
            if (pendingLoadCall != null) {
                finishPendingLoad(hiddenWv.getUrl(), "cancelled");
            }
            pendingLoadCall = call;
            pendingLoadTimeout = () -> finishPendingLoad(hiddenWv.getUrl(), "timeout");
            main.postDelayed(pendingLoadTimeout, timeoutMs);

            if (referer != null && !referer.isEmpty()) {
                Map<String, String> headers = new HashMap<>();
                headers.put("Referer", referer);
                hiddenWv.loadUrl(upgraded, headers);
            } else {
                hiddenWv.loadUrl(upgraded);
            }
        });
    }

    @PluginMethod
    public void eval(PluginCall call) {
        String js = call.getString("js");
        if (js == null) {
            call.reject("Missing js");
            return;
        }
        main.post(() -> {
            if (hiddenWv == null) {
                JSObject ret = new JSObject();
                ret.put("value", "");
                call.resolve(ret);
                return;
            }
            hiddenWv.evaluateJavascript(js, (ValueCallback<String>) value -> {
                JSObject ret = new JSObject();
                ret.put("value", unquoteJsResult(value));
                call.resolve(ret);
            });
        });
    }

    private String unquoteJsResult(String value) {
        if (value == null || "null".equals(value)) return "";
        if (value.startsWith("\"") && value.endsWith("\"") && value.length() >= 2) {
            try {
                return new org.json.JSONArray("[" + value + "]").getString(0);
            } catch (Throwable ignored) {}
        }
        return value;
    }

    @PluginMethod
    public void currentUrl(PluginCall call) {
        main.post(() -> {
            JSObject ret = new JSObject();
            ret.put("url", hiddenWv != null && hiddenWv.getUrl() != null ? hiddenWv.getUrl() : "");
            call.resolve(ret);
        });
    }

    // ------------------------------------------------------------------
    // Cookie Management (domain-scoped logout)
    // ------------------------------------------------------------------
    @PluginMethod
    public void cookies(PluginCall call) {
        String url = call.getString("url", "");
        main.post(() -> {
            String raw = "";
            try {
                raw = CookieManager.getInstance().getCookie(url);
            } catch (Throwable ignored) {}
            JSObject ret = new JSObject();
            ret.put("value", raw == null ? "" : raw);
            call.resolve(ret);
        });
    }

    @PluginMethod
    public void clearCookiesForHosts(PluginCall call) {
        String hostsRaw = call.getString("hosts", "");
        main.post(() -> {
            try {
                CookieManager cm = CookieManager.getInstance();
                String[] hosts = hostsRaw.split(",");
                for (String rawHost : hosts) {
                    String host = rawHost.trim();
                    if (host.isEmpty()) continue;
                    for (String scheme : new String[]{"https://", "http://"}) {
                        String origin = scheme + host;
                        String existing = cm.getCookie(origin);
                        if (existing == null || existing.isEmpty()) continue;
                        for (String pair : existing.split(";")) {
                            int eq = pair.indexOf('=');
                            String name = (eq >= 0 ? pair.substring(0, eq) : pair).trim();
                            if (name.isEmpty()) continue;
                            cm.setCookie(origin, name + "=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/");
                            cm.setCookie(origin, name + "=; Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; Path=/; Domain=." + host);
                        }
                    }
                }
                cm.flush();
            } catch (Throwable ignored) {}
            call.resolve();
        });
    }

    @PluginMethod
    public void clearCookies(PluginCall call) {
        main.post(() -> {
            try {
                CookieManager cm = CookieManager.getInstance();
                cm.removeAllCookies(null);
                cm.flush();
            } catch (Throwable ignored) {}
            call.resolve();
        });
    }

    @PluginMethod
    public void clearWebCache(PluginCall call) {
        main.post(() -> {
            try {
                if (visibleWv != null) visibleWv.clearCache(true);
                if (hiddenWv != null) hiddenWv.clearCache(true);
            } catch (Throwable ignored) {}
            call.resolve();
        });
    }

    // ------------------------------------------------------------------
    // Appearance / Haptics / External Launch
    // ------------------------------------------------------------------
    @PluginMethod
    public void statusBar(PluginCall call) {
        boolean darkIcons = call.getBoolean("dark", true);
        String colorStr = call.getString("color", "#F7F5F0");
        main.post(() -> {
            Activity act = getActivity();
            if (act == null) {
                call.resolve();
                return;
            }
            try {
                Window w = act.getWindow();
                WindowCompat.setDecorFitsSystemWindows(w, false);
                int parsed = Color.parseColor(colorStr);
                w.setStatusBarColor(Color.TRANSPARENT);
                w.setNavigationBarColor(Color.TRANSPARENT);
                w.getDecorView().setBackgroundColor(parsed);
                WindowInsetsControllerCompat ctrl = WindowCompat.getInsetsController(w, w.getDecorView());
                if (ctrl != null) {
                    ctrl.setAppearanceLightStatusBars(darkIcons);
                    ctrl.setAppearanceLightNavigationBars(darkIcons);
                }
            } catch (Throwable ignored) {}
            call.resolve();
        });
    }

    @PluginMethod
    public void setThemeMode(PluginCall call) {
        String mode = call.getString("mode", "light");
        main.post(() -> {
            try {
                SharedPreferences prefs = getContext().getSharedPreferences(MainActivity.THEME_PREFS_NAME, Context.MODE_PRIVATE);
                prefs.edit().putString(MainActivity.KEY_THEME_MODE, mode).apply();
                AppCompatDelegate.setDefaultNightMode(MainActivity.nightModeFor(mode));
            } catch (Throwable ignored) {}
            call.resolve();
        });
    }

    @PluginMethod
    public void haptic(PluginCall call) {
        String style = call.getString("style", "light");
        main.post(() -> {
            try {
                View v = getBridge() != null ? getBridge().getWebView() : null;
                if (v != null) {
                    int flag = "medium".equals(style)
                        ? HapticFeedbackConstants.CONTEXT_CLICK
                        : HapticFeedbackConstants.CLOCK_TICK;
                    v.performHapticFeedback(flag);
                }
            } catch (Throwable ignored) {}
            call.resolve();
        });
    }

    @PluginMethod
    public void launchApp(PluginCall call) {
        String pkg = call.getString("packageName", "");
        if (!ALLOWED_LAUNCH_PACKAGES.contains(pkg)) {
            call.reject("Package not permitted");
            return;
        }
        try {
            PackageManager pm = getContext().getPackageManager();
            Intent intent = pm.getLaunchIntentForPackage(pkg);
            if (intent == null) {
                JSObject ret = new JSObject();
                ret.put("launched", false);
                call.resolve(ret);
                return;
            }
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            JSObject ret = new JSObject();
            ret.put("launched", true);
            call.resolve(ret);
        } catch (Throwable e) {
            JSObject ret = new JSObject();
            ret.put("launched", false);
            call.resolve(ret);
        }
    }

    @PluginMethod
    public void openExternal(PluginCall call) {
        String url = call.getString("url", "");
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
            call.reject("Invalid URL scheme");
            return;
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (Throwable e) {
            call.reject("No app to open URL");
        }
    }

    // ------------------------------------------------------------------
    // CORS-Free Native HTTP Request (for RSS, GitHub, Wiki, Bilibili, Meting)
    // ------------------------------------------------------------------
    @PluginMethod
    public void httpRequest(PluginCall call) {
        String rawUrl = call.getString("url");
        if (rawUrl == null || (!rawUrl.startsWith("http://") && !rawUrl.startsWith("https://"))) {
            call.reject("Invalid HTTP URL");
            return;
        }
        String method = call.getString("method", "GET").toUpperCase(Locale.ROOT);
        JSObject headersObj = call.getObject("headers", new JSObject());
        String body = call.getString("body");
        int timeoutMs = Math.max(3000, Math.min(30000, call.getInt("timeoutMs", 12000)));

        ioPool.execute(() -> {
            HttpURLConnection conn = null;
            try {
                String currentUrl = rawUrl;
                int redirects = 0;
                int status = 0;

                while (redirects <= 6) {
                    URL u = new URL(currentUrl);
                    String proto = u.getProtocol().toLowerCase(Locale.ROOT);
                    if (!"http".equals(proto) && !"https".equals(proto)) {
                        call.reject("Blocked redirect scheme");
                        return;
                    }
                    conn = (HttpURLConnection) u.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(timeoutMs);
                    conn.setReadTimeout(timeoutMs);
                    conn.setRequestMethod(method);
                    conn.setRequestProperty("User-Agent", DEFAULT_UA);
                    conn.setRequestProperty("Accept-Encoding", "gzip");

                    if (headersObj != null) {
                        Iterator<String> it = headersObj.keys();
                        while (it.hasNext()) {
                            String k = it.next();
                            String v = headersObj.optString(k, "");
                            if (!v.isEmpty()) conn.setRequestProperty(k, v);
                        }
                    }

                    if (body != null && ("POST".equals(method) || "PUT".equals(method))) {
                        conn.setDoOutput(true);
                        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
                        conn.setFixedLengthStreamingMode(bytes.length);
                        try (OutputStream os = conn.getOutputStream()) {
                            os.write(bytes);
                        }
                    }

                    status = conn.getResponseCode();
                    if (status >= 300 && status < 400) {
                        String loc = conn.getHeaderField("Location");
                        conn.disconnect();
                        conn = null;
                        if (loc == null || loc.isEmpty()) break;
                        currentUrl = new URL(u, loc).toString();
                        redirects++;
                        continue;
                    }
                    break;
                }

                if (conn == null) {
                    call.reject("Empty HTTP response");
                    return;
                }

                InputStream rawIn = status >= 400 ? conn.getErrorStream() : conn.getInputStream();
                String text = "";
                if (rawIn != null) {
                    String enc = conn.getContentEncoding();
                    InputStream in = (enc != null && enc.toLowerCase(Locale.ROOT).contains("gzip"))
                        ? new GZIPInputStream(rawIn)
                        : rawIn;
                    try (BufferedInputStream bis = new BufferedInputStream(in);
                         ByteArrayOutputStream baos = new ByteArrayOutputStream()) {
                        byte[] buf = new byte[8192];
                        int n;
                        int total = 0;
                        while ((n = bis.read(buf)) != -1) {
                            total += n;
                            if (total > MAX_HTTP_BYTES) break;
                            baos.write(buf, 0, n);
                        }
                        text = baos.toString("UTF-8");
                    }
                }

                JSObject ret = new JSObject();
                ret.put("status", status);
                ret.put("ok", status >= 200 && status < 300);
                ret.put("data", text);
                ret.put("contentType", conn.getContentType() == null ? "" : conn.getContentType());
                ret.put("url", currentUrl);
                call.resolve(ret);
            } catch (Throwable e) {
                call.reject("HTTP request failed: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    // ------------------------------------------------------------------
    // Direct Media Download to Android MediaStore (image/video/audio/download)
    // ------------------------------------------------------------------
    private boolean needsLegacyStoragePermission() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.Q
            && getPermissionState("storage") != PermissionState.GRANTED;
    }

    private String sanitizeFileName(String raw, String fallbackExt) {
        String s = raw == null ? "" : raw.trim();
        s = s.replaceAll("[\\\\/:*?\"<>|\\r\\n\\t]", "_");
        s = s.replaceAll("\\s+", " ").trim();
        if (s.startsWith(".")) s = s.substring(1);
        if (s.length() > 80) {
            int dot = s.lastIndexOf('.');
            if (dot > 0 && s.length() - dot <= 8) {
                String ext = s.substring(dot);
                s = s.substring(0, 80 - ext.length()) + ext;
            } else {
                s = s.substring(0, 80);
            }
        }
        if (s.isEmpty()) s = "yuandian_" + System.currentTimeMillis() + fallbackExt;
        if (!s.contains(".") && fallbackExt != null && !fallbackExt.isEmpty()) {
            s = s + fallbackExt;
        }
        return s;
    }

    private String extractFileNameFromDisposition(String cd) {
        if (cd == null || cd.isEmpty()) return null;
        Matcher mStar = Pattern.compile("filename\\*=UTF-8''([^;]+)", Pattern.CASE_INSENSITIVE).matcher(cd);
        if (mStar.find()) {
            try {
                return URLDecoder.decode(mStar.group(1).trim(), "UTF-8");
            } catch (Throwable ignored) {}
        }
        Matcher mBasic = Pattern.compile("filename=\"?([^\";]+)\"?", Pattern.CASE_INSENSITIVE).matcher(cd);
        if (mBasic.find()) {
            return mBasic.group(1).trim();
        }
        return null;
    }

    private String extFromMime(String mime, String category) {
        if (mime != null) {
            String clean = mime.split(";")[0].trim().toLowerCase(Locale.ROOT);
            if ("image/jpeg".equals(clean)) return ".jpg";
            if ("image/png".equals(clean)) return ".png";
            if ("image/webp".equals(clean)) return ".webp";
            if ("image/gif".equals(clean)) return ".gif";
            if ("video/mp4".equals(clean)) return ".mp4";
            if ("video/webm".equals(clean)) return ".webm";
            if ("audio/mpeg".equals(clean)) return ".mp3";
            if ("audio/mp4".equals(clean) || "audio/x-m4a".equals(clean) || "audio/aac".equals(clean)) return ".m4a";
            if ("audio/flac".equals(clean)) return ".flac";
            String guessed = MimeTypeMap.getSingleton().getExtensionFromMimeType(clean);
            if (guessed != null && !guessed.isEmpty()) return "." + guessed;
        }
        if ("image".equals(category)) return ".jpg";
        if ("video".equals(category)) return ".mp4";
        if ("audio".equals(category)) return ".m4a";
        return ".bin";
    }

    @PluginMethod
    public void downloadMedia(PluginCall call) {
        String url = call.getString("url");
        if (url == null || (!url.startsWith("http://") && !url.startsWith("https://"))) {
            call.reject("Invalid download URL");
            return;
        }
        if (needsLegacyStoragePermission()) {
            requestPermissionForAlias("storage", call, "onDownloadStoragePerm");
            return;
        }
        executeMediaDownload(call);
    }

    @PermissionCallback
    private void onDownloadStoragePerm(PluginCall call) {
        if (getPermissionState("storage") == PermissionState.GRANTED) {
            executeMediaDownload(call);
        } else {
            call.reject("Storage permission denied");
        }
    }

    private void executeMediaDownload(PluginCall call) {
        String rawUrl = call.getString("url");
        String requestedName = call.getString("fileName", "");
        String category = call.getString("category", "download").toLowerCase(Locale.ROOT);
        String referer = call.getString("referer", "");
        String ua = call.getString("userAgent", DEFAULT_UA);
        String downloadId = call.getString("downloadId", String.valueOf(System.currentTimeMillis()));

        ioPool.execute(() -> {
            HttpURLConnection conn = null;
            Uri createdUri = null;
            File legacyFile = null;
            ContentResolver cr = getContext().getContentResolver();
            try {
                String currentUrl = rawUrl;
                int redirects = 0;
                int status = 0;
                while (redirects <= 6) {
                    URL u = new URL(currentUrl);
                    conn = (HttpURLConnection) u.openConnection();
                    conn.setInstanceFollowRedirects(false);
                    conn.setConnectTimeout(15000);
                    conn.setReadTimeout(30000);
                    conn.setRequestProperty("User-Agent", ua != null && !ua.isEmpty() ? ua : DEFAULT_UA);
                    conn.setRequestProperty("Accept-Encoding", "identity");
                    if (referer != null && !referer.isEmpty()) {
                        conn.setRequestProperty("Referer", referer);
                    }
                    status = conn.getResponseCode();
                    if (status >= 300 && status < 400) {
                        String loc = conn.getHeaderField("Location");
                        conn.disconnect();
                        conn = null;
                        if (loc == null || loc.isEmpty()) break;
                        currentUrl = new URL(u, loc).toString();
                        redirects++;
                        continue;
                    }
                    break;
                }

                if (conn == null || status < 200 || status >= 300) {
                    call.reject("下载失败 (HTTP " + status + ")");
                    return;
                }

                String rawMime = conn.getContentType();
                String mime = rawMime != null ? rawMime.split(";")[0].trim() : "application/octet-stream";
                String ext = extFromMime(mime, category);
                String dispName = extractFileNameFromDisposition(conn.getHeaderField("Content-Disposition"));
                String baseName = !requestedName.isEmpty() ? requestedName : (dispName != null ? dispName : "yuandian_" + System.currentTimeMillis() + ext);
                String finalName = sanitizeFileName(baseName, ext);
                long totalBytes = conn.getContentLengthLong();

                OutputStream out;
                String displayFolder;

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    Uri collection;
                    String relPath;
                    if ("image".equals(category)) {
                        collection = MediaStore.Images.Media.EXTERNAL_CONTENT_URI;
                        relPath = Environment.DIRECTORY_PICTURES + "/" + FOLDER_NAME;
                        if (!mime.startsWith("image/")) mime = "image/jpeg";
                        displayFolder = "Pictures/" + FOLDER_NAME;
                    } else if ("video".equals(category)) {
                        collection = MediaStore.Video.Media.EXTERNAL_CONTENT_URI;
                        relPath = Environment.DIRECTORY_MOVIES + "/" + FOLDER_NAME;
                        if (!mime.startsWith("video/")) mime = "video/mp4";
                        displayFolder = "Movies/" + FOLDER_NAME;
                    } else if ("audio".equals(category)) {
                        collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI;
                        relPath = Environment.DIRECTORY_MUSIC + "/" + FOLDER_NAME;
                        if (!mime.startsWith("audio/")) mime = "audio/mp4";
                        displayFolder = "Music/" + FOLDER_NAME;
                    } else {
                        collection = MediaStore.Downloads.EXTERNAL_CONTENT_URI;
                        relPath = Environment.DIRECTORY_DOWNLOADS + "/" + FOLDER_NAME;
                        displayFolder = "Download/" + FOLDER_NAME;
                    }
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.MediaColumns.DISPLAY_NAME, finalName);
                    cv.put(MediaStore.MediaColumns.MIME_TYPE, mime);
                    cv.put(MediaStore.MediaColumns.RELATIVE_PATH, relPath);
                    cv.put(MediaStore.MediaColumns.IS_PENDING, 1);
                    createdUri = cr.insert(collection, cv);
                    if (createdUri == null) {
                        call.reject("无法创建媒体文件");
                        return;
                    }
                    out = cr.openOutputStream(createdUri);
                    if (out == null) {
                        cr.delete(createdUri, null, null);
                        call.reject("无法写入媒体文件");
                        return;
                    }
                } else {
                    String envDir = Environment.DIRECTORY_DOWNLOADS;
                    if ("image".equals(category)) envDir = Environment.DIRECTORY_PICTURES;
                    else if ("video".equals(category)) envDir = Environment.DIRECTORY_MOVIES;
                    else if ("audio".equals(category)) envDir = Environment.DIRECTORY_MUSIC;
                    File dir = new File(Environment.getExternalStoragePublicDirectory(envDir), FOLDER_NAME);
                    if (!dir.exists()) dir.mkdirs();
                    legacyFile = new File(dir, finalName);
                    out = new FileOutputStream(legacyFile);
                    displayFolder = envDir + "/" + FOLDER_NAME;
                }

                long received = 0;
                long lastEmit = 0;
                try (InputStream in = new BufferedInputStream(conn.getInputStream()); OutputStream os = out) {
                    byte[] buf = new byte[16384];
                    int n;
                    while ((n = in.read(buf)) != -1) {
                        os.write(buf, 0, n);
                        received += n;
                        long now = SystemClock.elapsedRealtime();
                        if (now - lastEmit >= 160) {
                            lastEmit = now;
                            JSObject ev = new JSObject();
                            ev.put("downloadId", downloadId);
                            ev.put("received", received);
                            ev.put("total", totalBytes);
                            ev.put("percent", totalBytes > 0 ? Math.min(99, Math.round(received * 100f / totalBytes)) : -1);
                            notifyListeners("mediaDownloadProgress", ev);
                        }
                    }
                    os.flush();
                }

                String outUriStr;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && createdUri != null) {
                    ContentValues done = new ContentValues();
                    done.put(MediaStore.MediaColumns.IS_PENDING, 0);
                    cr.update(createdUri, done, null, null);
                    outUriStr = createdUri.toString();
                } else if (legacyFile != null) {
                    MediaScannerConnection.scanFile(getContext(), new String[]{legacyFile.getAbsolutePath()}, new String[]{mime}, null);
                    outUriStr = FileProvider.getUriForFile(
                        getContext(), getContext().getPackageName() + ".fileprovider", legacyFile
                    ).toString();
                } else {
                    outUriStr = "";
                }

                JSObject doneEv = new JSObject();
                doneEv.put("downloadId", downloadId);
                doneEv.put("received", received);
                doneEv.put("total", received);
                doneEv.put("percent", 100);
                notifyListeners("mediaDownloadProgress", doneEv);

                JSObject ret = new JSObject();
                ret.put("ok", true);
                ret.put("uri", outUriStr);
                ret.put("fileName", finalName);
                ret.put("size", received);
                ret.put("mimeType", mime);
                ret.put("folder", displayFolder);
                call.resolve(ret);
            } catch (Throwable e) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && createdUri != null) {
                    try { cr.delete(createdUri, null, null); } catch (Throwable ignored) {}
                }
                if (legacyFile != null && legacyFile.exists()) {
                    try { legacyFile.delete(); } catch (Throwable ignored) {}
                }
                call.reject("下载出错: " + e.getMessage());
            } finally {
                if (conn != null) conn.disconnect();
            }
        });
    }

    // ------------------------------------------------------------------
    // Save Canvas DataURL Image to Gallery (Pictures/原点)
    // ------------------------------------------------------------------
    @PluginMethod
    public void saveImageToGallery(PluginCall call) {
        String dataUrl = call.getString("dataUrl");
        if (dataUrl == null || !dataUrl.startsWith("data:image/")) {
            call.reject("Invalid image dataUrl");
            return;
        }
        if (needsLegacyStoragePermission()) {
            requestPermissionForAlias("storage", call, "onSaveImageStoragePerm");
            return;
        }
        executeSaveImage(call);
    }

    @PermissionCallback
    private void onSaveImageStoragePerm(PluginCall call) {
        if (getPermissionState("storage") == PermissionState.GRANTED) {
            executeSaveImage(call);
        } else {
            call.reject("Storage permission denied");
        }
    }

    private void executeSaveImage(PluginCall call) {
        String dataUrl = call.getString("dataUrl", "");
        String rawName = call.getString("filename", "yuandian_" + System.currentTimeMillis() + ".png");

        ioPool.execute(() -> {
            try {
                int comma = dataUrl.indexOf(',');
                if (comma < 0) {
                    call.reject("Malformed dataUrl");
                    return;
                }
                String meta = dataUrl.substring(5, comma).toLowerCase(Locale.ROOT);
                String mime = meta.startsWith("image/jpeg") ? "image/jpeg"
                    : (meta.startsWith("image/webp") ? "image/webp" : "image/png");
                String ext = "image/jpeg".equals(mime) ? ".jpg" : ("image/webp".equals(mime) ? ".webp" : ".png");
                byte[] bytes = Base64.decode(dataUrl.substring(comma + 1), Base64.DEFAULT);
                String fileName = sanitizeFileName(rawName, ext);

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
                    ContentResolver cr = getContext().getContentResolver();
                    ContentValues cv = new ContentValues();
                    cv.put(MediaStore.Images.Media.DISPLAY_NAME, fileName);
                    cv.put(MediaStore.Images.Media.MIME_TYPE, mime);
                    cv.put(MediaStore.Images.Media.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/" + FOLDER_NAME);
                    cv.put(MediaStore.Images.Media.IS_PENDING, 1);
                    Uri uri = cr.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, cv);
                    if (uri == null) {
                        call.reject("MediaStore insert failed");
                        return;
                    }
                    try (OutputStream os = cr.openOutputStream(uri)) {
                        if (os == null) throw new IllegalStateException("null output stream");
                        os.write(bytes);
                        os.flush();
                    }
                    ContentValues done = new ContentValues();
                    done.put(MediaStore.Images.Media.IS_PENDING, 0);
                    cr.update(uri, done, null, null);
                    JSObject ret = new JSObject();
                    ret.put("ok", true);
                    ret.put("uri", uri.toString());
                    ret.put("fileName", fileName);
                    ret.put("folder", "Pictures/" + FOLDER_NAME);
                    call.resolve(ret);
                } else {
                    File dir = new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_PICTURES), FOLDER_NAME);
                    if (!dir.exists()) dir.mkdirs();
                    File file = new File(dir, fileName);
                    try (FileOutputStream fos = new FileOutputStream(file)) {
                        fos.write(bytes);
                        fos.flush();
                    }
                    MediaScannerConnection.scanFile(getContext(), new String[]{file.getAbsolutePath()}, new String[]{mime}, null);
                    Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", file);
                    JSObject ret = new JSObject();
                    ret.put("ok", true);
                    ret.put("uri", uri.toString());
                    ret.put("fileName", fileName);
                    ret.put("folder", "Pictures/" + FOLDER_NAME);
                    call.resolve(ret);
                }
            } catch (Throwable e) {
                call.reject("保存图片失败: " + e.getMessage());
            }
        });
    }

    @PluginMethod
    public void openDownloadedFile(PluginCall call) {
        String uriStr = call.getString("uri", "");
        String mime = call.getString("mimeType", "*/*");
        if (uriStr.isEmpty()) {
            call.reject("Missing uri");
            return;
        }
        try {
            Uri uri = Uri.parse(uriStr);
            String auth = uri.getAuthority();
            String ownFp = getContext().getPackageName() + ".fileprovider";
            boolean allowed = "content".equalsIgnoreCase(uri.getScheme()) && auth != null
                && (auth.equals("media") || auth.equals(ownFp) || auth.endsWith(".downloads.documents"));
            if (!allowed) {
                call.reject("Disallowed file URI");
                return;
            }
            if (mime != null && mime.toLowerCase(Locale.ROOT).contains("android.package-archive")) {
                call.reject("Blocked APK auto-open");
                return;
            }
            Intent intent = new Intent(Intent.ACTION_VIEW);
            intent.setDataAndType(uri, (mime == null || mime.isEmpty()) ? "*/*" : mime);
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            getContext().startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException e) {
            call.reject("系统未找到可打开此文件的应用");
        } catch (Throwable e) {
            call.reject("打开失败: " + e.getMessage());
        }
    }
}
