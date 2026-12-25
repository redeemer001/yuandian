package app.yuandian.personal;

import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Bundle;
import android.webkit.CookieManager;
import androidx.activity.OnBackPressedCallback;
import androidx.appcompat.app.AppCompatDelegate;
import androidx.core.view.WindowCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    public static final String THEME_PREFS_NAME = "yuandian_prefs";
    public static final String KEY_THEME_MODE = "theme_mode";

    public static int nightModeFor(String mode) {
        if ("dark".equalsIgnoreCase(mode)) return AppCompatDelegate.MODE_NIGHT_YES;
        if ("light".equalsIgnoreCase(mode)) return AppCompatDelegate.MODE_NIGHT_NO;
        return AppCompatDelegate.MODE_NIGHT_FOLLOW_SYSTEM;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        SharedPreferences prefs = getSharedPreferences(THEME_PREFS_NAME, MODE_PRIVATE);
        String savedTheme = prefs.getString(KEY_THEME_MODE, "light");
        AppCompatDelegate.setDefaultNightMode(nightModeFor(savedTheme));

        registerPlugin(SchoolBrowserPlugin.class);
        super.onCreate(savedInstanceState);

        WindowCompat.setDecorFitsSystemWindows(getWindow(), false);
        try {
            getWindow().setStatusBarColor(Color.TRANSPARENT);
            getWindow().setNavigationBarColor(Color.TRANSPARENT);
        } catch (Throwable ignored) {}

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (SchoolBrowserPlugin.handleGlobalBackPress()) {
                    return;
                }
                if (bridge != null && bridge.getWebView() != null && bridge.getWebView().canGoBack()) {
                    bridge.getWebView().goBack();
                    return;
                }
                setEnabled(false);
                getOnBackPressedDispatcher().onBackPressed();
                setEnabled(true);
            }
        });
    }

    @Override
    public void onPause() {
        super.onPause();
        try {
            CookieManager.getInstance().flush();
        } catch (Throwable ignored) {}
    }

    @Override
    public void onDestroy() {
        try {
            CookieManager.getInstance().flush();
        } catch (Throwable ignored) {}
        super.onDestroy();
    }
}
