package dev.bztes.tavla;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.graphics.Color;
import android.net.http.SslError;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import android.text.Html;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowInsetsController;
import android.webkit.JavascriptInterface;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.window.OnBackInvokedDispatcher;

/**
 * The kiosk: Tavla full screen in a WebView, the screen kept on, and a JavaScript bridge
 * ({@code window.tavla}) through which the page switches the display off and on and updates the app.
 *
 * <p>Five quick taps in the top right corner open the settings.
 */
public class MainActivity extends Activity {
    /** a failed page load is tried again after this long */
    private static final long RETRY_AFTER = 10_000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private Prefs prefs;
    private Screen screen;
    private WebView web;
    private String loadedUrl = "";
    /** set when the server changed: the next finished page drops the old server's history */
    private boolean clearHistory;

    private final Runnable retry = () -> {
        if (web != null && !loadedUrl.isEmpty()) web.loadUrl(loadedUrl);
    };

    /** after a real screen off, the power button turns the screen on: tell the page */
    private final BroadcastReceiver screenOn = new BroadcastReceiver() {
        @Override
        public void onReceive(Context context, Intent intent) {
            if (screen.state() != Screen.State.OFF) return;
            screen.wokenByUser();
            if (web != null)
                web.evaluateJavascript("window.dispatchEvent(new Event('tavla:screenon'))", null);
        }
    };

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        prefs = new Prefs(this);
        screen = new Screen(this, prefs);

        Screen.showOverLockScreen(this);

        web = createWebView();
        setContentView(web);

        registerReceiver(screenOn, new IntentFilter(Intent.ACTION_SCREEN_ON));

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            getOnBackInvokedDispatcher()
                    .registerOnBackInvokedCallback(
                            OnBackInvokedDispatcher.PRIORITY_DEFAULT, this::back);
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private WebView createWebView() {
        WebView view = new WebView(this);
        view.setBackgroundColor(Color.BLACK);
        view.setOverScrollMode(View.OVER_SCROLL_NEVER);

        WebSettings s = view.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setMixedContentMode(WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setTextZoom(100);

        view.addJavascriptInterface(new Bridge(), "tavla");
        view.setWebChromeClient(new WebChromeClient());
        view.setWebViewClient(new Client());
        return view;
    }

    @Override
    protected void onResume() {
        super.onResume();
        hideSystemBars();

        String url = prefs.url();
        if (url.isEmpty()) {
            openSettings();
            return;
        }
        if (!url.equals(loadedUrl)) {
            clearHistory = !loadedUrl.isEmpty();
            loadedUrl = url;
            web.loadUrl(url);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean hasFocus) {
        super.onWindowFocusChanged(hasFocus);
        if (hasFocus) hideSystemBars();
    }

    @Override
    protected void onDestroy() {
        main.removeCallbacksAndMessages(null);
        unregisterReceiver(screenOn);
        web.destroy();
        super.onDestroy();
    }

    @SuppressWarnings("deprecation")
    private void hideSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            WindowInsetsController c = getWindow().getInsetsController();
            if (c == null) return;
            c.hide(WindowInsets.Type.systemBars());
            c.setSystemBarsBehavior(WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE);
        } else {
            getWindow()
                    .getDecorView()
                    .setSystemUiVisibility(
                            View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                                    | View.SYSTEM_UI_FLAG_FULLSCREEN
                                    | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                                    | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                                    | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                                    | View.SYSTEM_UI_FLAG_LAYOUT_STABLE);
        }
    }

    /** back goes back in the page, never out of the kiosk */
    private void back() {
        if (web.canGoBack()) web.goBack();
    }

    /** Android 12 and older; newer ones use the callback registered in onCreate. */
    @Override
    @SuppressWarnings("deprecation")
    @SuppressLint("GestureBackNavigation")
    public void onBackPressed() {
        back();
    }

    // five quick taps in the top right corner open the settings
    private int cornerTaps;
    private long firstCornerTap;

    @Override
    public boolean dispatchTouchEvent(MotionEvent e) {
        if (e.getActionMasked() == MotionEvent.ACTION_DOWN) {
            float corner = 72 * getResources().getDisplayMetrics().density;
            boolean inCorner = e.getX() > web.getWidth() - corner && e.getY() < corner;
            long now = SystemClock.uptimeMillis();
            if (!inCorner || now - firstCornerTap > 3000) {
                cornerTaps = 0;
                firstCornerTap = now;
            }
            if (inCorner && ++cornerTaps >= 5) {
                cornerTaps = 0;
                openSettings();
            }
        }
        return super.dispatchTouchEvent(e);
    }

    private void openSettings() {
        startActivity(new Intent(this, SettingsActivity.class));
    }

    private void showError(String description) {
        String html =
                "<html><body style='margin:0;height:100vh;display:grid;place-items:center;"
                        + "background:#000;color:#aaa;font-family:sans-serif;text-align:center'>"
                        + "<div><p style='font-size:1.25rem;color:#eee'>Tavla is not reachable</p>"
                        + "<p>"
                        + Html.escapeHtml(loadedUrl)
                        + "<br>"
                        + Html.escapeHtml(description)
                        + "</p><p>Trying again in a few seconds.</p></div></body></html>";
        web.loadDataWithBaseURL(null, html, "text/html", "utf-8", null);
        main.removeCallbacks(retry);
        main.postDelayed(retry, RETRY_AFTER);
    }

    private class Client extends WebViewClient {
        @Override
        public void onPageFinished(WebView view, String url) {
            // clearHistory keeps the current entry, so it has to wait for the new page
            if (clearHistory) {
                clearHistory = false;
                view.clearHistory();
            }
        }

        @Override
        public void onReceivedError(
                WebView view, WebResourceRequest request, WebResourceError error) {
            if (request.isForMainFrame()) showError(String.valueOf(error.getDescription()));
        }

        @Override
        public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
            handler.cancel();
            showError("Certificate not trusted");
        }

        @Override
        public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
            // the page crashed or was killed: start over with a fresh WebView
            recreate();
            return true;
        }
    }

    /** {@code window.tavla} in the page. Called off the main thread. */
    private class Bridge {
        /** Turns the display off: dimmed to black, or really off if set up so. */
        @JavascriptInterface
        public void turnScreenOff() {
            main.post(screen::off);
        }

        @JavascriptInterface
        public void turnScreenOn() {
            main.post(screen::on);
        }

        @JavascriptInterface
        public int versionCode() {
            return BuildConfig.VERSION_CODE;
        }

        /** Downloads the APK from the server and opens Android's install prompt. */
        @JavascriptInterface
        public void installUpdate() {
            main.post(() -> Updater.install(MainActivity.this, prefs.url()));
        }
    }
}
