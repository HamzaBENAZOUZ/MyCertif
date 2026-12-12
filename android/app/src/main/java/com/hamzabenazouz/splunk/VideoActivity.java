package com.hamzabenazouz.splunk;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;

/**
 * Lecteur des vidéos référencées (js/videos.js) dans un écran à part : le lecteur officiel YouTube intégré
 * (youtube-nocookie.com/embed) dans un WebView neuf, sans le reste de la page. Dans la page principale,
 * l'image du lecteur restait figée alors que le son jouait. Aucun blocage de pub, aucune extraction de flux.
 */
public class VideoActivity extends Activity {
    static final String BASE = "https://hamzabenazouz.github.io/MyCertif/video";
    private WebView web;
    private FrameLayout root;
    private View fullView;
    private WebChromeClient.CustomViewCallback fullCb;

    String id = "";
    static boolean validId(String id) { return id != null && id.matches("[A-Za-z0-9_-]{11}"); }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        id = getIntent().getStringExtra("id");
        int start = Math.max(0, getIntent().getIntExtra("start", 0));
        // reprise là où la vidéo s'était arrêtée (sur cet appareil ou un autre du compte)
        if (validId(id)) { long r = VideoProgress.INSTANCE.resumeMs(this, id) / 1000; if (r > start + 5) start = (int) r; }
        String title = getIntent().getStringExtra("title");
        if (!validId(id)) { finish(); return; }
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        getWindow().getDecorView().setBackgroundColor(Color.BLACK);

        root = new FrameLayout(this);
        root.setBackgroundColor(Color.BLACK);
        web = new WebView(this);
        web.setBackgroundColor(Color.BLACK);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface public void close() { runOnUiThread(new Runnable() { @Override public void run() { finish(); } }); }
            /** Avancement envoyé par le lecteur YouTube (API iframe par postMessage), partagé avec le compte. */
            @JavascriptInterface public void prog(double pos, double dur, boolean ended) {
                VideoProgress.INSTANCE.save(VideoActivity.this, id, (long) (pos * 1000), (long) (dur * 1000), ended);
            }
        }, "VideoPage");

        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onShowCustomView(View view, CustomViewCallback cb) {
                if (fullView != null) { cb.onCustomViewHidden(); return; }
                fullView = view; fullCb = cb;
                root.addView(view, new FrameLayout.LayoutParams(-1, -1));
                web.setVisibility(View.GONE);
                getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
            }
            @Override
            public void onHideCustomView() { exitFull(); }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                if (!req.isForMainFrame()) return false;          // le lecteur reste dans son cadre
                try { startActivity(new Intent(Intent.ACTION_VIEW, req.getUrl())); } catch (Exception ignored) { }
                return true;                                       // logo YouTube, « Regarder sur YouTube » : appli externe
            }
        });

        String src = "https://www.youtube-nocookie.com/embed/" + id + "?autoplay=1&rel=0&playsinline=1&enablejsapi=1&origin=" + android.net.Uri.encode("https://hamzabenazouz.github.io") + (start > 0 ? "&start=" + start : "");
        String t = esc(title == null || title.isEmpty() ? "Vidéo" : title);
        String html = "<!DOCTYPE html><html><head><meta charset='utf-8'><meta name='viewport' content='width=device-width,initial-scale=1'>"
            + "<style>html,body{margin:0;height:100%;background:#000;color:#fff;font:15px system-ui,sans-serif;overflow:hidden}"
            + "body{display:flex;flex-direction:column}header{display:flex;align-items:center;gap:10px;padding:10px 12px}"
            + "button{background:#222;color:#fff;border:1px solid #444;border-radius:10px;padding:8px 12px;font:inherit}"
            + "h1{font-size:15px;margin:0;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}"
            + "main{flex:1;display:flex;align-items:center;justify-content:center;min-height:0}"
            + ".f{position:relative;width:100%;max-height:100%;aspect-ratio:16/9}.f iframe{position:absolute;inset:0;width:100%;height:100%;border:0}"
            + "@media (orientation:landscape){header{position:absolute;top:0;left:0;right:0;z-index:2;opacity:.85}.f{height:100%;width:auto;max-width:100%}}"
            + "</style></head><body><header><button onclick='VideoPage.close()'>← Retour</button><h1>" + t + "</h1></header>"
            + "<main><div class='f'><iframe src='" + src + "' title='" + t + "' allow='autoplay; encrypted-media; picture-in-picture; fullscreen'"
            + " allowfullscreen referrerpolicy='strict-origin-when-cross-origin'></iframe></div></main>"
            // avancement : le lecteur YouTube envoie currentTime / duration (« infoDelivery ») une fois qu'on l'écoute
            + "<script>(function(){var f=document.querySelector('iframe'),t=0,d=0,last=0,st=-1;"
            + "function hi(){try{f.contentWindow.postMessage(JSON.stringify({event:'listening',id:1,channel:'widget'}),'*');}catch(e){}}"
            + "f.addEventListener('load',function(){hi();setTimeout(hi,1500);});"
            + "function send(end){if(d>0||end){try{VideoPage.prog(t,d,!!end);}catch(e){}}}"
            + "addEventListener('message',function(e){if(!/youtube(-nocookie)?\\.com$/.test((e.origin||'').replace(/^https?:\\/\\//,'')))return;var m;try{m=JSON.parse(e.data);}catch(x){return;}"
            + "var i=m&&m.info;if(!i)return;if(typeof i.duration==='number'&&i.duration>0)d=i.duration;if(typeof i.currentTime==='number')t=i.currentTime;"
            + "if(typeof i.playerState==='number'&&i.playerState!==st){st=i.playerState;if(st===0)send(true);else if(st===2)send(false);}"
            + "if(Date.now()-last>15000&&t>0){last=Date.now();send(false);}});"
            + "addEventListener('pagehide',function(){send(false);});document.addEventListener('visibilitychange',function(){if(document.hidden)send(false);});})();</script></body></html>";
        web.loadDataWithBaseURL(BASE, html, "text/html", "utf-8", null);
    }

    static String esc(String s) {
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("'", "&#39;").replace("\"", "&quot;");
    }

    void exitFull() {
        if (fullView == null) return;
        root.removeView(fullView);
        web.setVisibility(View.VISIBLE);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
        WebChromeClient.CustomViewCallback cb = fullCb;
        fullView = null; fullCb = null;
        if (cb != null) cb.onCustomViewHidden();
    }

    @Override
    public void onBackPressed() {
        if (fullView != null) { exitFull(); return; }
        super.onBackPressed();
    }

    @Override protected void onPause() { super.onPause(); if (web != null) web.onPause(); }
    @Override protected void onResume() { super.onResume(); if (web != null) web.onResume(); }
    @Override
    protected void onDestroy() {
        if (web != null) { web.loadUrl("about:blank"); web.destroy(); web = null; }
        super.onDestroy();
    }
}
