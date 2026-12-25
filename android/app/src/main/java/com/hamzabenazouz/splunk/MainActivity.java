package com.hamzabenazouz.splunk;

import android.app.Activity;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.database.Cursor;
import android.provider.OpenableColumns;
import android.view.View;
import android.widget.FrameLayout;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Application MyCertif : affiche le site https://mycertif.pages.dev/ dans une WebView.
 * Les questions restent dans Supabase (connexion avec le compte habituel), rien n'est embarqué dans l'APK.
 * Le bouton « Écouter (EN) » du site passe par le pont AndroidTTS (moteur vocal du téléphone, en anglais US).
 */
public class MainActivity extends Activity {
    // Depuis la 4.34 : origine Cloudflare Pages. La navigation sécurisée de la WebView bloquait
    // hamzabenazouz.github.io (écran rouge « Site dangereux » à l'ouverture de l'appli).
    static final String SITE = "https://mycertif.pages.dev/";
    static final String HOST = "mycertif.pages.dev";
    static final String BASE = "/";
    /** Adresse GitHub Pages du site : config.js de secours seulement (jamais chargée dans la WebView). */
    static final String SITE_OLD = "https://hamzabenazouz.github.io/MyCertif/";
    static final String BASE_OLD = "/splunk-qcm/";

    /**
     * Remplace speechSynthesis (absent ou muet dans la WebView Android) par la voix du téléphone.
     * Injecté au tout début de la page : le bouton « Écouter (EN) » du site s'affiche et parle,
     * quelle que soit la version de js/app.js en ligne.
     */
    static final String TTS_POLYFILL = "<script>(function(){if(!window.AndroidTTS)return;var cur=null;"
        + "function U(t){this.text=t;this.lang='en-US';this.rate=1;this.pitch=1;this.volume=1;this.voice=null;this.onend=null;this.onerror=null;this.onstart=null;}"
        + "var ss={speaking:false,pending:false,paused:false,onvoiceschanged:null,"
        + "getVoices:function(){return[];},addEventListener:function(){},removeEventListener:function(){},"
        + "pause:function(){},resume:function(){},"
        + "cancel:function(){cur=null;AndroidTTS.stop();},"
        + "speak:function(u){cur=u;var t=String(u.text||'');if(/^fr/i.test(u.lang||'')&&AndroidTTS.speakLang)AndroidTTS.speakLang(t,'fr-FR');else AndroidTTS.speak(t);}};"
        + "try{Object.defineProperty(window,'speechSynthesis',{value:ss,configurable:true,writable:true});}catch(e){}"
        + "window.SpeechSynthesisUtterance=U;"
        + "window.__ttsDone=function(){var u=cur;cur=null;if(u&&u.onend)u.onend();};"
        + "})();</script>";

    /**
     * Réglages propres à l'application, valables même si le site en ligne n'est pas encore à jour :
     * anglais par défaut (tant qu'aucune langue n'a été choisie) et barre du haut lisible sur téléphone,
     * pour que le sélecteur FR / EN ne soit jamais écrasé par « Log out ».
     */
    static final String APP_TWEAKS = "<script>try{if(!localStorage.getItem('splunk-lang'))localStorage.setItem('splunk-lang','en');}catch(e){}</script>"
        + "<style>.topbar-right>*{flex-shrink:0}"
        + ".topbar-right .user-label{flex-shrink:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}"
        + "@media (max-width:560px){.brand-text{display:none}.topbar-right{gap:8px}#btn-logout{padding:6px 10px}}</style>";

    private WebView web;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private String lastUtterance = null;
    private float speechRate = 1f;
    static final int PICK_FILE = 41;
    private ValueCallback<Uri[]> pickCallback = null;
    private boolean pickKeep = false;
    private volatile String lastImport = "";
    /** Activité visible (pour renvoyer à la page les commandes du casque, du volant, de la notification). */
    static MainActivity visible = null, last = null;
    /** Un livre est en cours d'écoute (lecteur ouvert) : la lecture continue écran éteint ou appli en arrière-plan. */
    private volatile boolean listening = false;
    /** Un livre est en train d'être lu (pas seulement lecteur ouvert en pause). */
    private volatile boolean playingNow = false;
    private boolean askedNotif = false;

    /** Police Android respectée, mais entre 85 % et 115 % pour que la page tienne dans l'écran. */
    private void applyTextZoom(android.content.res.Configuration c) {
        if (web == null || c == null) return;
        web.getSettings().setTextZoom(Math.max(85, Math.min(115, Math.round(c.fontScale * 100))));
    }

    @Override
    public void onConfigurationChanged(android.content.res.Configuration c) {
        super.onConfigurationChanged(c);
        applyTextZoom(c);   // rotation, pliable, changement de taille de police : la page se réajuste
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(Color.parseColor("#0b0c0e"));
        setContentView(web);
        // la page qui pilote la lecture garde sa priorité quand l'appli passe en arrière-plan (écran éteint, autre appli)
        if (android.os.Build.VERSION.SDK_INT >= 26) web.setRendererPriorityPolicy(WebView.RENDERER_PRIORITY_IMPORTANT, false);

        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);          // localStorage : session Supabase, thème, langue
        s.setDatabaseEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        // Taille de l'écran : la page suit la largeur réelle de l'appareil (balise viewport), sans zoom
        // ni débordement. La taille de police d'Android est respectée mais plafonnée à 115 %, sinon les
        // grandes polices font déborder les cartes et les boutons sur les petits écrans.
        s.setUseWideViewPort(true);
        s.setLoadWithOverviewMode(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        s.setDisplayZoomControls(false);
        applyTextZoom(getResources().getConfiguration());
        // Version installée, lue par le site pour signaler une nouvelle version (app/version.json)
        String ver = "";
        try {
            android.content.pm.PackageInfo pi = getPackageManager().getPackageInfo(getPackageName(), 0);
            ver = " SplunkAppVersion/" + pi.versionCode + " (" + pi.versionName + ")";
        } catch (Exception ignored) { }
        // Télé (Android TV) : le site passe en mode télécommande
        android.app.UiModeManager ui = (android.app.UiModeManager) getSystemService(UI_MODE_SERVICE);
        boolean tv = ui != null && ui.getCurrentModeType() == android.content.res.Configuration.UI_MODE_TYPE_TELEVISION;
        s.setUserAgentString(s.getUserAgentString() + " SplunkApp/1.0" + ver + (tv ? " SplunkTV/1" : ""));
        visible = this; last = this;

        initTts();
        web.addJavascriptInterface(new TtsBridge(), "AndroidTTS");
        web.addJavascriptInterface(new VoiceBridge(), "AndroidVoice");
        web.addJavascriptInterface(new FilesBridge(), "AndroidFiles");
        web.addJavascriptInterface(new MediaBridge(), "AndroidMedia");
        web.addJavascriptInterface(new CarBridge(), "AndroidCar");
        web.addJavascriptInterface(new ListenBridge(), "AndroidListen");
        web.addJavascriptInterface(new TranslateBridge(), "AndroidTranslate");
        web.addJavascriptInterface(new CastBridge(), "AndroidCast");
        web.addJavascriptInterface(new UpdateBridge(), "AndroidUpdate");
        web.addJavascriptInterface(new VideoBridge(), "AndroidVideo");
        web.addJavascriptInterface(new PdfBridge(), "AndroidPdf");
        // Google TV : la télé reste joignable par le téléphone associé (serveur local + annonce sur le réseau)
        if (tv) CastService.start(this);
        web.setFocusable(true);
        web.setFocusableInTouchMode(true);
        web.requestFocus();

        web.setWebChromeClient(new WebChromeClient() {
            /** Plein écran du lecteur YouTube intégré (vidéos référencées) : la vue vidéo passe par-dessus la page. */
            @Override
            public void onShowCustomView(View view, CustomViewCallback cb) {
                if (fullView != null) { cb.onCustomViewHidden(); return; }
                fullView = view; fullCb = cb;
                ((FrameLayout) getWindow().getDecorView()).addView(view, new FrameLayout.LayoutParams(-1, -1));
                getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_FULLSCREEN | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    | View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
            }
            @Override
            public void onHideCustomView() { exitFull(); }
            /** Choix d'un fichier (onglet Books : cours PDF / EPUB, livre .book.json). */
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> cb, FileChooserParams params) {
                if (pickCallback != null) pickCallback.onReceiveValue(null);
                pickCallback = cb;
                pickKeep = false;
                for (String a : params.getAcceptTypes()) {
                    String x = a == null ? "" : a.toLowerCase(Locale.ROOT);
                    if (x.contains("pdf") || x.contains("epub")) pickKeep = true;
                }
                Intent i = new Intent(Intent.ACTION_OPEN_DOCUMENT);
                i.addCategory(Intent.CATEGORY_OPENABLE);
                i.setType("*/*");   // certains gestionnaires de fichiers ne connaissent pas le type des .epub
                try { startActivityForResult(i, PICK_FILE); }
                catch (Exception e) { pickCallback = null; cb.onReceiveValue(null); return false; }
                return true;
            }
        });
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) {
                Uri u = req.getUrl();
                // cadres intégrés (lecteur YouTube des vidéos référencées) : ils restent dans la page
                if (!req.isForMainFrame()) return false;
                String p = u.getPath() == null ? "" : u.getPath().toLowerCase(Locale.ROOT);
                // le site reste dans l'application ; un .apk (mise à jour) s'ouvre dans le navigateur, qui le télécharge
                if (HOST.equals(u.getHost()) && !p.endsWith(".apk")) return false;
                try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (Exception ignored) { }
                return true;                                   // liens externes : navigateur
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                if (!"GET".equals(req.getMethod())) return null;
                return local(req.getUrl());
            }

            @Override
            public void onPageStarted(WebView view, String url, android.graphics.Bitmap icon) {
                // filet de sécurité si l'injection dans le HTML n'a pas pu se faire
                String js = TTS_POLYFILL.replace("<script>", "").replace("</script>", "");
                view.evaluateJavascript("try{if(!localStorage.getItem('splunk-lang'))localStorage.setItem('splunk-lang','en');}catch(e){}"
                    + "if(!window.__ttsPoly){window.__ttsPoly=1;" + js + "}", null);
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest req, WebResourceError err) {
                if (req.isForMainFrame()) view.loadDataWithBaseURL(null, offlinePage(), "text/html", "utf-8", null);
            }
        });

        // un service worker éventuellement resté inscrit ne doit pas servir un ancien code du site : l'APK passe d'abord
        if (android.os.Build.VERSION.SDK_INT >= 24) {
            try {
                android.webkit.ServiceWorkerController.getInstance().setServiceWorkerClient(new android.webkit.ServiceWorkerClient() {
                    @Override public WebResourceResponse shouldInterceptRequest(WebResourceRequest req) {
                        return "GET".equals(req.getMethod()) ? local(req.getUrl()) : null;
                    }
                });
            } catch (Exception ignored) { }
        }
        if (state != null) web.restoreState(state);
        else web.loadUrl(SITE);
    }

    // ------------------------------------------------------------------ site embarqué (hors ligne)
    /**
     * Le code du site (HTML, CSS, JS, supabase-js) est embarqué dans l'APK et servi à la place du réseau,
     * à la même adresse que le site GitHub : la session et les données hors ligne restent les mêmes,
     * et l'application démarre sans connexion. Les questions, elles, ne sont pas dans l'APK : elles sont
     * téléchargées depuis Supabase après connexion (bloc « Hors ligne »), sur le téléphone uniquement.
     * Seul js/config.js (adresse et clé publique Supabase) vient du site en ligne, puis est gardé en cache.
     */
    private WebResourceResponse local(Uri u) {
        String host = u.getHost(), path = u.getPath();
        if (host == null || path == null) return null;
        if ("i.ytimg.com".equals(host) && path.startsWith("/vi/") && path.length() >= 15) {   // miniature d'une vidéo hors ligne
            java.io.File th = OfflineVideos.INSTANCE.thumb(this, path.substring(4, 15));
            if (th != null) {
                try { return new WebResourceResponse("image/jpeg", null, new java.io.FileInputStream(th)); } catch (Exception ignored) { }
            }
            return null;
        }
        if ("cdn.jsdelivr.net".equals(host) && path.startsWith("/npm/@supabase/supabase-js@"))
            return asset("vendor/supabase.js", "text/javascript");
        if (!HOST.equals(host)) return null;
        String rel;
        if (path.startsWith(BASE)) rel = path.substring(BASE.length());
        else if (path.startsWith(BASE_OLD)) rel = path.substring(BASE_OLD.length());
        else return null;
        if (rel.isEmpty() || rel.equals("index.html")) return indexHtml();
        if (rel.equals("js/config.js")) return config();
        if (rel.startsWith("__files/")) return importedFile(Uri.decode(rel.substring(8)));
        if (rel.startsWith("__models/")) return modelFile(rel.substring(9));
        if (rel.startsWith("private/") || rel.contains("..")) return null;
        return asset("site/" + rel, mime(rel));          // absent de l'APK : réseau
    }

    /** Modèle de traduction hors ligne (voir Translate) : registre et fichiers, servis depuis files/models. */
    private WebResourceResponse modelFile(String rel) {
        try {
            if (translate == null) translate = new Translate(this);
            if (rel.equals("registry.json"))
                return new WebResourceResponse("application/json", "utf-8", new ByteArrayInputStream(translate.registry().getBytes("UTF-8")));
            if (!rel.startsWith("enfr/")) return null;
            java.io.File f = translate.modelFile(rel.substring(5));
            if (f == null || !f.isFile()) return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
            return new WebResourceResponse("application/octet-stream", null, new java.io.FileInputStream(f));
        } catch (Exception e) { return null; }
    }

    private static String mime(String f) {
        if (f.endsWith(".wasm")) return "application/wasm";
        if (f.endsWith(".js") || f.endsWith(".mjs")) return "text/javascript";
        if (f.endsWith(".css")) return "text/css";
        if (f.endsWith(".svg")) return "image/svg+xml";
        if (f.endsWith(".json")) return "application/json";
        if (f.endsWith(".png")) return "image/png";
        return "text/html";
    }

    private WebResourceResponse asset(String name, String type) {
        try { return new WebResourceResponse(type, "utf-8", getAssets().open(name)); }
        catch (Exception e) { return null; }
    }

    private static byte[] readAll(InputStream in) throws java.io.IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] b = new byte[8192]; int n;
        while ((n = in.read(b)) > 0) buf.write(b, 0, n);
        in.close();
        return buf.toByteArray();
    }

    private WebResourceResponse indexHtml() {
        try {
            String html = new String(readAll(getAssets().open("site/index.html")), "UTF-8");
            int i = html.toLowerCase(Locale.ROOT).indexOf("<head>");
            html = i >= 0 ? html.substring(0, i + 6) + APP_TWEAKS + TTS_POLYFILL + html.substring(i + 6) : APP_TWEAKS + TTS_POLYFILL + html;
            return new WebResourceResponse("text/html", "utf-8", new ByteArrayInputStream(html.getBytes("UTF-8")));
        } catch (Exception e) { return null; }
    }

    /** js/config.js : version en ligne si possible (et mise en cache), sinon la dernière copie gardée. */
    private WebResourceResponse config() {
        java.io.File cache = new java.io.File(getFilesDir(), "config.js");
        try {
            for (String site : new String[] { SITE, SITE_OLD }) {          // Cloudflare Pages, puis GitHub Pages
                HttpURLConnection c = (HttpURLConnection) new URL(site + "js/config.js").openConnection();
                c.setConnectTimeout(5000); c.setReadTimeout(8000); c.setUseCaches(false);
                if (c.getResponseCode() != 200) continue;
                byte[] body = readAll(c.getInputStream());
                if (new String(body, "UTF-8").contains("SUPABASE_URL")) {
                    java.io.FileOutputStream out = new java.io.FileOutputStream(cache);
                    out.write(body); out.close();
                    return new WebResourceResponse("text/javascript", "utf-8", new ByteArrayInputStream(body));
                }
            }
        } catch (Exception ignored) { /* hors ligne */ }
        try {
            if (cache.exists()) return new WebResourceResponse("text/javascript", "utf-8", new java.io.FileInputStream(cache));
        } catch (Exception ignored) { }
        return null;
    }

    private static String offlinePage() {
        return "<html><head><meta name='viewport' content='width=device-width,initial-scale=1'></head>"
            + "<body style='background:#0b0c0e;color:#cfe;font-family:monospace;padding:2em;text-align:center'>"
            + "<h2 style='color:#ff2e93'>&gt; connexion impossible_</h2>"
            + "<p>Le site MyCertif n'est pas joignable. Vérifiez la connexion Internet.</p>"
            + "<p><a style='color:#ff2e93;font-size:1.2em' href='" + SITE + "'>Réessayer</a></p></body></html>";
    }

    // ------------------------------------------------------------------ fichiers importés (Books)
    /** Dossier privé de l'application où sont recopiés les cours PDF / EPUB importés. */
    private java.io.File importsDir() {
        java.io.File d = new java.io.File(getFilesDir(), "imports");
        if (!d.isDirectory()) d.mkdirs();
        return d;
    }

    private static String safeName(String n) {
        String s = n == null ? "" : n.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_").trim();
        if (s.isEmpty() || s.startsWith(".")) s = "fichier" + s;
        return s.length() > 120 ? s.substring(s.length() - 120) : s;
    }

    private String displayName(Uri u) {
        Cursor c = null;
        try {
            c = getContentResolver().query(u, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null);
            if (c != null && c.moveToFirst()) return c.getString(0);
        } catch (Exception ignored) {
        } finally { if (c != null) c.close(); }
        String p = u.getLastPathSegment();
        return p == null ? "fichier" : p;
    }

    /** Fichier importé, relu par le site à l'adresse __files/<nom> (pour redécouper un cours). */
    private WebResourceResponse importedFile(String name) {
        if (name == null || name.contains("/") || name.contains("..")) return null;
        java.io.File f = new java.io.File(importsDir(), name);
        try {
            if (!f.isFile()) return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
            String type = name.toLowerCase(Locale.ROOT).endsWith(".pdf") ? "application/pdf" : "application/epub+zip";
            return new WebResourceResponse(type, null, new java.io.FileInputStream(f));
        } catch (Exception e) { return null; }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        if (req != PICK_FILE) { super.onActivityResult(req, res, data); return; }
        final ValueCallback<Uri[]> cb = pickCallback;
        pickCallback = null;
        if (cb == null) return;
        final Uri u = res == RESULT_OK && data != null ? data.getData() : null;
        if (u == null) { cb.onReceiveValue(null); return; }
        lastImport = "";
        if (!pickKeep) { cb.onReceiveValue(new Uri[] { u }); return; }
        // Copie du cours dans le dossier privé de l'appli, puis remise du fichier à la page
        new Thread(new Runnable() { @Override public void run() {
            try {
                String name = new java.text.SimpleDateFormat("yyyyMMdd-HHmmss", Locale.ROOT).format(new java.util.Date())
                    + "_" + safeName(displayName(u));
                java.io.File out = new java.io.File(importsDir(), name);
                InputStream in = getContentResolver().openInputStream(u);
                java.io.FileOutputStream fo = new java.io.FileOutputStream(out);
                byte[] b = new byte[65536]; int n;
                while ((n = in.read(b)) > 0) fo.write(b, 0, n);
                in.close(); fo.close();
                lastImport = name;
            } catch (Exception e) { lastImport = ""; }
            runOnUiThread(new Runnable() { @Override public void run() { cb.onReceiveValue(new Uri[] { u }); } });
        } }).start();
    }

    class FilesBridge {
        /** Nom de la copie du dernier cours choisi (vide si la copie a échoué). */
        @JavascriptInterface
        public String lastImport() { return lastImport; }

        /** Supprime la copie d'un cours (livre supprimé). */
        @JavascriptInterface
        public void remove(String name) {
            if (name == null || name.contains("/") || name.contains("..")) return;
            new java.io.File(importsDir(), name).delete();
        }
    }

    // ------------------------------------------------------------------ synthèse vocale
    /** 1 : démarrage en cours ; 0 : prête ; autre : échec du démarrage (code Android). */
    private volatile int ttsInit = 1;
    private String pendText = null, lastText = null, lastStamp = "";
    private boolean pendFr = false, lastFr = false, retried = false, plainVoice = false;
    private final android.os.Handler th = new android.os.Handler(android.os.Looper.getMainLooper());

    private void initTts() {
        ttsInit = 1; ttsReady = false;
        tts = new TextToSpeech(this, new TextToSpeech.OnInitListener() { @Override public void onInit(final int status) {
            if (status != TextToSpeech.SUCCESS) {
                ttsInit = status == 1 ? -1 : status;
                ttsErr("La voix du téléphone n'a pas pu démarrer (moteur de synthèse vocale indisponible, code " + status + "). Vérifie dans les réglages Android : Accessibilité > Synthèse vocale.");
                return;
            }
            useLang(Locale.US);
            // flux « média » : la voix passe par le Bluetooth de la voiture comme de la musique
            tts.setAudioAttributes(new android.media.AudioAttributes.Builder()
                .setUsage(android.media.AudioAttributes.USAGE_MEDIA)
                .setContentType(android.media.AudioAttributes.CONTENT_TYPE_SPEECH).build());
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(String id) { if (id.equals(lastUtterance)) done(); }
                @Override public void onError(String id) { failed(id, -1); }
                @Override public void onError(String id, int code) { failed(id, code); }
                @Override public void onStop(String id, boolean interrupted) { }
            });
            ttsReady = true; ttsInit = 0; current = null;
            runOnUiThread(new Runnable() { @Override public void run() {
                if (pendText != null) { String t = pendText; pendText = null; speakNative(t, pendFr); }
            } });
        } });
    }

    private void ttsErr(String msg) {
        final String js = "window.__ttsErr && window.__ttsErr(" + org.json.JSONObject.quote(msg) + ")";
        runOnUiThread(new Runnable() { @Override public void run() { if (web != null) web.evaluateJavascript(js, null); } });
    }

    /**
     * Lecture avec la voix du téléphone. Moteur pas encore prêt : la phrase attend (et le moteur est relancé s'il a échoué).
     * Erreur du moteur : un nouvel essai avec la voix par défaut de la langue, puis un message au lieu d'un silence.
     */
    void speakNative(final String text, final boolean fr) {
        if (text == null) { done(); return; }
        if (!ttsReady || tts == null) {
            pendText = text; pendFr = fr;
            if (ttsInit != 1) { try { if (tts != null) tts.shutdown(); } catch (Exception ignored) { } initTts(); }
            th.postDelayed(new Runnable() { @Override public void run() {
                if (pendText != text) return;
                pendText = null;
                ttsErr("La voix du téléphone ne répond pas. Vérifie le moteur de synthèse vocale dans les réglages Android (Accessibilité > Synthèse vocale), puis réessaie.");
                done();
            } }, 8000);
            return;
        }
        retried = false;
        speakNow(text, fr);
    }

    private void speakNow(String text, boolean fr) {
        lastText = text; lastFr = fr;
        tts.stop();
        useLang(fr ? Locale.FRANCE : Locale.US);
        List<String> parts = chunks(text, Math.min(3900, TextToSpeech.getMaxSpeechInputLength() - 100));
        String stamp = "u" + System.currentTimeMillis();
        lastStamp = stamp;
        // pause entre deux phrases dite par le moteur : marche aussi écran verrouillé (les minuteries de la page y sont ralenties)
        int gap = nextGap; nextGap = 0;
        if (gap > 0) tts.playSilentUtterance(gap, TextToSpeech.QUEUE_FLUSH, stamp + "_g");
        for (int i = 0; i < parts.size(); i++) {
            String id = stamp + "_" + i;
            if (i == parts.size() - 1) lastUtterance = id;
            int r = tts.speak(parts.get(i), i == 0 && gap <= 0 ? TextToSpeech.QUEUE_FLUSH : TextToSpeech.QUEUE_ADD, null, id);
            if (r != TextToSpeech.SUCCESS && i == 0) { failed(id, r); return; }
        }
    }
    /** Pause (ms) avant la prochaine phrase, demandée par la page (réglage « Pause entre les phrases »). */
    private volatile int nextGap = 0;
    private volatile int gapSeq = 0;

    /** Une phrase n'a pas pu être dite. */
    private void failed(final String id, final int code) {
        runOnUiThread(new Runnable() { @Override public void run() {
            if (id == null || !id.startsWith(lastStamp + "_") || lastUtterance == null) return;   // ancienne phrase, ou arrêt
            if (!retried && lastText != null) {               // la voix choisie pose problème : voix par défaut de la langue
                retried = true; plainVoice = true; current = null;
                speakNow(lastText, lastFr);
                return;
            }
            lastUtterance = null;
            ttsErr("La voix du téléphone a renvoyé une erreur (code " + code + "). Essaie une autre voix dans Paramètres > Voix, ou vérifie la synthèse vocale dans les réglages Android.");
            done();
        } });
    }

    private Locale current = null;
    /** Voix choisie dans les réglages de lecture (onglet Books), par langue ; null = choix automatique. */
    private String voiceFr = null, voiceEn = null;
    /** Choisit la langue et la meilleure voix installée pour cette langue (anglais US ou français). */
    private void useLang(Locale loc) {
        if (loc.equals(current)) return;
        tts.setLanguage(loc);
        try {
            Voice best = null;
            for (Voice v : tts.getVoices()) {
                if (!loc.getLanguage().equals(v.getLocale().getLanguage())) continue;
                if (v.getFeatures() != null && v.getFeatures().contains("notInstalled")) continue;
                boolean sameCountry = loc.getCountry().equals(v.getLocale().getCountry());
                boolean bestSame = best != null && loc.getCountry().equals(best.getLocale().getCountry());
                if (best == null || (sameCountry && !bestSame) || (sameCountry == bestSame && v.getQuality() > best.getQuality())) best = v;
            }
            String want = "fr".equals(loc.getLanguage()) ? voiceFr : voiceEn;
            if (want != null) for (Voice v : tts.getVoices()) if (want.equals(v.getName())) { best = v; break; }
            if (best != null && !plainVoice) tts.setVoice(best);
        } catch (Exception ignored) { }
        current = loc;
    }

    private void done() {
        runOnUiThread(new Runnable() { @Override public void run() {
            web.evaluateJavascript("window.__ttsDone && window.__ttsDone()", null);
        } });
    }

    /** Découpe un texte long en morceaux acceptés par le moteur (limite d'environ 4000 caractères). */
    private static List<String> chunks(String text, int max) {
        List<String> out = new ArrayList<>();
        String rest = text.trim();
        while (rest.length() > max) {
            int cut = rest.lastIndexOf(". ", max);
            if (cut < max / 2) cut = rest.lastIndexOf(' ', max);
            if (cut <= 0) cut = max;
            out.add(rest.substring(0, cut + 1));
            rest = rest.substring(cut + 1).trim();
        }
        if (!rest.isEmpty()) out.add(rest);
        return out;
    }

    class TtsBridge {
        @JavascriptInterface
        public void speak(String text) { speakLang(text, "en-US"); }

        /** Lecture dans une langue donnée : "en-US" (par défaut) ou "fr-FR". */
        @JavascriptInterface
        public void speakLang(final String text, String lang) {
            final boolean fr = lang != null && lang.toLowerCase(Locale.ROOT).startsWith("fr");
            if (text != null && NeuralVoice.use(MainActivity.this, fr ? "fr" : "en")) {      // voix naturelle (Paramètres)
                if (tts != null) tts.stop();
                lastUtterance = null;
                final int gap = nextGap; nextGap = 0;
                if (gap > 0) {                       // pause entre les phrases, sans minuterie de la page
                    final int my = ++gapSeq;
                    th.postDelayed(new Runnable() { @Override public void run() { if (my == gapSeq) speakLang(text, fr ? "fr-FR" : "en-US"); } }, gap);
                    return;
                }
                NeuralVoice.speak(MainActivity.this, text, fr ? "fr" : "en", speechRate,
                    new Runnable() { @Override public void run() { done(); } },
                    new Runnable() { @Override public void run() { nativeSpeak(text, fr); } });   // moteur indisponible : voix du téléphone
                return;
            }
            NeuralVoice.stop();
            nativeSpeak(text, fr);
        }

        private void nativeSpeak(String text, boolean fr) { speakNative(text, fr); }

        @JavascriptInterface
        public void stop() { lastUtterance = null; pendText = null; nextGap = 0; gapSeq++; NeuralVoice.stop(); if (tts != null) tts.stop(); }

        /** La prochaine phrase commence après ce silence (ms) : la pause entre les phrases ne dépend plus des minuteries de la page. */
        @JavascriptInterface
        public boolean setGap(int ms) { nextGap = Math.max(0, Math.min(3000, ms)); return true; }

        /** Vitesse de lecture (onglet Books) : 1 = normale, de 0,5 à 2,5. */
        @JavascriptInterface
        public void setRate(float rate) { speechRate = Math.max(0.5f, Math.min(2.5f, rate)); if (tts != null) tts.setSpeechRate(speechRate); }

        /** Voix du téléphone en français et en anglais : [{name, lang, q (qualité), net (en ligne)}]. */
        @JavascriptInterface
        public String voices() {
            StringBuilder sb = new StringBuilder("[");
            try {
                if (ttsReady) for (Voice v : tts.getVoices()) {
                    String l = v.getLocale().getLanguage();
                    if (!"fr".equals(l) && !"en".equals(l)) continue;
                    if (v.getFeatures() != null && v.getFeatures().contains("notInstalled")) continue;
                    if (sb.length() > 1) sb.append(',');
                    sb.append("{\"name\":").append(org.json.JSONObject.quote(v.getName()))
                      .append(",\"lang\":").append(org.json.JSONObject.quote(v.getLocale().toLanguageTag()))
                      .append(",\"q\":").append(v.getQuality())
                      .append(",\"net\":").append(v.isNetworkConnectionRequired()).append('}');
                }
            } catch (Exception ignored) { }
            return sb.append(']').toString();
        }

        /** Voix choisie pour une langue ("fr" ou "en") ; nom vide = automatique. */
        @JavascriptInterface
        public void setVoice(String lang, String name) {
            String n = name == null || name.isEmpty() ? null : name;
            String old = "fr".equals(lang) ? voiceFr : voiceEn;
            if (n == null ? old == null : n.equals(old)) return;
            if ("fr".equals(lang)) voiceFr = n; else voiceEn = n;
            current = null;                       // la voix sera rechoisie à la prochaine lecture
        }
    }

    /** Paramètres > Voix : voix naturelles hors ligne (NeuralVoice). État rendu à la page par window.__voiceState(json). */
    class VoiceBridge {
        @JavascriptInterface public String status() { return NeuralVoice.status(MainActivity.this); }
        @JavascriptInterface public void download(String lang) {
            NeuralVoice.download(MainActivity.this, lang, new NeuralVoice.Progress() { @Override public void changed() { voiceState(); } });
        }
        @JavascriptInterface public void cancel() { NeuralVoice.cancel(); }
        @JavascriptInterface public void remove(String lang) { NeuralVoice.remove(MainActivity.this, "fr".equals(lang) ? "fr" : "en"); voiceState(); }
        /** Télécharge une voix (id du catalogue) pour une langue ; id vide = seulement le moteur. */
        @JavascriptInterface public void dlVoice(String id, String lang) {
            NeuralVoice.download(MainActivity.this, id == null ? "" : id, "fr".equals(lang) ? "fr" : "en", new NeuralVoice.Progress() { @Override public void changed() { voiceState(); } });
        }
        /** Voix naturelle choisie pour une langue (devient la voix utilisée si elle est installée). */
        @JavascriptInterface public void select(String lang, String id) { NeuralVoice.select(MainActivity.this, "fr".equals(lang) ? "fr" : "en", id); voiceState(); }
        /** Supprime un modèle téléchargé (toutes ses voix). */
        @JavascriptInterface public void removeModel(String name) { NeuralVoice.removeModel(MainActivity.this, name); voiceState(); }
        /** Fait entendre une voix installée, même si elle n'est pas choisie. */
        @JavascriptInterface public void tryVoice(String id, String lang, String text) {
            if (tts != null) tts.stop();
            NeuralVoice.trySpeak(MainActivity.this, id, "fr".equals(lang) ? "fr" : "en", text, speechRate);
        }
        @JavascriptInterface public void stopTry() { NeuralVoice.stop(); }
        /** Supertonic : 5, 8 ou 12 étapes par phrase. */
        @JavascriptInterface public void setSteps(int n) { NeuralVoice.setSteps(MainActivity.this, n); voiceState(); }
        /** engine : « native » (voix du téléphone) ou « neural » (voix naturelle téléchargée). */
        @JavascriptInterface public void setEngine(String lang, String engine) { NeuralVoice.setEngine(MainActivity.this, "fr".equals(lang) ? "fr" : "en", engine); voiceState(); }
    }
    private void voiceState() {
        final String js = "window.__voiceState && window.__voiceState(" + NeuralVoice.status(this) + ")";
        runOnUiThread(new Runnable() { @Override public void run() { if (web != null) web.evaluateJavascript(js, null); } });
    }

    // ------------------------------------------------------------------ écoute en arrière-plan (voiture, écran éteint)
    /** Commande venue de la notification, de l'écran verrouillé ou d'un bouton Bluetooth : transmise à la page. */
    /** Petit bout de JavaScript lancé dans la page (« Lire sur ma voiture » : phrase dite, erreur de voix). */
    static void carJs(final String js) {
        final MainActivity a = visible != null ? visible : last;
        if (a == null) return;
        a.runOnUiThread(new Runnable() { @Override public void run() { if (a.web != null) a.web.evaluateJavascript(js, null); } });
    }

    static void mediaCommand(final String c) {
        final MainActivity a = visible != null ? visible : last;
        if (a == null || c == null || !c.matches("[a-z]+")) return;
        a.runOnUiThread(new Runnable() { @Override public void run() {
            if (a.web != null) a.web.evaluateJavascript("window.__mediaCmd && window.__mediaCmd('" + c + "')", null);
        } });
    }

    class MediaBridge {
        /** Lecteur ouvert : état (lecture / pause) et titre affiché dans la notification et sur l'écran de la voiture. */
        @JavascriptInterface
        public void update(final boolean playing, final String title, final String sub) {
            listening = true; playingNow = playing;
            runOnUiThread(new Runnable() { @Override public void run() {
                AutoService auto = AutoService.running;
                if (playing && auto != null) auto.quiet();          // la voiture se tait quand on écoute sur le téléphone
                ListenService svc = ListenService.running;
                if (svc != null) { svc.apply(playing, title, sub); return; }
                if (!playing) return;
                askNotifications();
                Intent i = ListenService.update(MainActivity.this, true, title, sub);
                try {
                    if (android.os.Build.VERSION.SDK_INT >= 26) startForegroundService(i); else startService(i);
                } catch (Exception e) { /* lecture possible seulement appli ouverte */ }
            } });
        }

        /** Écran allumé tant que la voix lit (réglage « Garder l'écran allumé pendant l'écoute ») ; relâché à la pause / l'arrêt.
         *  Seulement appli au premier plan : le bouton marche/arrêt éteint toujours l'écran et la lecture continue. */
        @JavascriptInterface
        public void screen(final boolean on) { keepScreen(on); }

        /** Lecteur fermé : la notification disparaît. */
        @JavascriptInterface
        public void end() {
            listening = false; playingNow = false;
            keepScreen(false);
            runOnUiThread(new Runnable() { @Override public void run() {
                ListenService svc = ListenService.running;
                if (svc != null) svc.end();
            } });
        }
    }

    private void keepScreen(final boolean on) {
        runOnUiThread(new Runnable() { @Override public void run() {
            if (on) getWindow().addFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            else getWindow().clearFlags(android.view.WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        } });
    }

    /** Traduction anglais → français des livres (voir Translate) : réponse rendue à la page par window.__trDone(id, textes, erreur). */
    private Translate translate;
    class TranslateBridge {
        @JavascriptInterface public boolean ok() { return true; }
        @JavascriptInterface public String via() { return translate == null ? "" : translate.last; }
        @JavascriptInterface public String load(String key) { if (translate == null) translate = new Translate(MainActivity.this); return translate.load(key); }
        @JavascriptInterface public boolean save(String key, String json) { if (translate == null) translate = new Translate(MainActivity.this); return translate.save(key, json); }
        @JavascriptInterface public String modelState() { if (translate == null) translate = new Translate(MainActivity.this); return translate.modelState(); }
        @JavascriptInterface public void modelDownload() {
            if (translate == null) translate = new Translate(MainActivity.this);
            translate.downloadModel(new Translate.Progress() { @Override public void at(final int pct, final String err) {
                final String js = "window.__trModel && window.__trModel(" + pct + "," + (err == null ? "null" : org.json.JSONObject.quote(err)) + ")";
                runOnUiThread(new Runnable() { @Override public void run() { web.evaluateJavascript(js, null); } });
            } });
        }
        @JavascriptInterface public void clear(String prefix) { if (translate == null) translate = new Translate(MainActivity.this); translate.clear(prefix); }
        @JavascriptInterface public void translate(final String id, final String json) {
            if (translate == null) translate = new Translate(MainActivity.this);
            new Thread(new Runnable() { @Override public void run() {
                String res = null, err = null;
                try {
                    org.json.JSONArray a = new org.json.JSONArray(json);
                    java.util.List<String> in = new java.util.ArrayList<>();
                    for (int i = 0; i < a.length(); i++) in.add(a.optString(i, ""));
                    res = new org.json.JSONArray(translate.run(in)).toString();
                } catch (Exception e) { err = e.getMessage() == null ? e.toString() : e.getMessage(); }
                final String js = "window.__trDone && window.__trDone(" + org.json.JSONObject.quote(id) + "," + (res == null ? "null" : res)
                    + "," + (err == null ? "null" : org.json.JSONObject.quote(err)) + ")";
                runOnUiThread(new Runnable() { @Override public void run() { web.evaluateJavascript(js, null); } });
            } }).start();
        }
    }

    /** Réglages du téléphone utiles à l'écoute écran éteint : notification de lecture, batterie sans restriction. */
    class ListenBridge {
        @JavascriptInterface public boolean notifOk() {
            if (android.os.Build.VERSION.SDK_INT >= 33 && checkSelfPermission("android.permission.POST_NOTIFICATIONS")
                != android.content.pm.PackageManager.PERMISSION_GRANTED) return false;
            return ((android.app.NotificationManager) getSystemService(NOTIFICATION_SERVICE)).areNotificationsEnabled();
        }
        @JavascriptInterface public void openNotif() {
            runOnUiThread(new Runnable() { @Override public void run() {
                try {
                    if (android.os.Build.VERSION.SDK_INT >= 33 && !askedNotif) { askNotifications(); return; }
                    Intent i = new Intent("android.settings.APP_NOTIFICATION_SETTINGS")
                        .putExtra("android.provider.extra.APP_PACKAGE", getPackageName());
                    startActivity(i);
                } catch (Exception e) { openAppSettings(); }
            } });
        }
        @JavascriptInterface public boolean batteryOk() {
            android.os.PowerManager pm = (android.os.PowerManager) getSystemService(POWER_SERVICE);
            return pm == null || pm.isIgnoringBatteryOptimizations(getPackageName());
        }
        @JavascriptInterface public void openBattery() {
            runOnUiThread(new Runnable() { @Override public void run() {
                try {
                    startActivity(new Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS,
                        android.net.Uri.parse("package:" + getPackageName())));
                } catch (Exception e) { openAppSettings(); }
            } });
        }
    }

    private void openAppSettings() {
        try { startActivity(new Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS, android.net.Uri.parse("package:" + getPackageName()))); }
        catch (Exception ignored) { }
    }

    /** Livres pour Android Auto (voir CarStore et AutoService). */
    class CarBridge {
        @JavascriptInterface public boolean saveBook(String json) {
            boolean ok = CarStore.saveBook(MainActivity.this, json);
            if (ok) { try { AutoService.refresh(new org.json.JSONObject(json).optString("id")); } catch (Exception ignored) { } }
            return ok;
        }
        @JavascriptInterface public boolean saveChapter(String id, int n, String json) { return CarStore.saveChapter(MainActivity.this, id, n, json); }
        @JavascriptInterface public void removeBook(String id) { CarStore.removeBook(MainActivity.this, id); AutoService.refresh(null); }
        @JavascriptInterface public String bookVersion(String id) {
            if (!CarStore.validId(id)) return "";
            org.json.JSONObject b = CarStore.book(MainActivity.this, id);
            return b == null ? "" : b.optString("version", "?");
        }
        @JavascriptInterface public void settings(String json) { CarStore.saveSettings(MainActivity.this, json); AutoService.refreshNow(); }
        @JavascriptInterface public String takeProgress() { return CarStore.takeProgress(MainActivity.this); }
        /** Téléphone branché sur Android Auto. */
        @JavascriptInterface public boolean inCar() { return AutoService.inCar(MainActivity.this); }
        /** Confie à la voiture la lecture du chapitre ouvert, à la phrase i (le lecteur du téléphone serait coupé par Android Auto). */
        @JavascriptInterface public boolean playHere(String id, int n, int i) { return AutoService.playHere(MainActivity.this, id, n, i); }
        /** « Lire sur ma voiture » : la phrase est dite par le lecteur de la voiture ; window.__carSaid() quand elle est finie. */
        @JavascriptInterface public boolean say(String text, String lang, float rate, String title, String sub) {
            return AutoService.say(MainActivity.this, text, lang, rate, title, sub);
        }
        @JavascriptInterface public void sayStop() { AutoService.sayStop(); }
        /** Pause (ms) avant la prochaine phrase dite dans la voiture. */
        @JavascriptInterface public boolean sayGap(int ms) { AutoService.extGapNext = Math.max(0, Math.min(3000, ms)); return true; }
    }

    /** Android 13+ : autorisation d'afficher la notification de lecture (demandée une fois). */
    /** Vidéo à enregistrer après l'autorisation de stockage (Android 9 et moins). */
    static volatile String pendingSave = null;

    @Override public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == 31) {
            String id = pendingSave; pendingSave = null;
            if (id != null && grantResults.length > 0 && grantResults[0] == android.content.pm.PackageManager.PERMISSION_GRANTED) FullExport.INSTANCE.start(this, id);
            else if (id != null) android.widget.Toast.makeText(this, "Sans l'accès au stockage, la vidéo ne peut pas être enregistrée dans Téléchargements.", android.widget.Toast.LENGTH_LONG).show();
        }
    }

    private void askNotifications() {
        if (askedNotif || android.os.Build.VERSION.SDK_INT < 33) return;
        askedNotif = true;
        if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[] { "android.permission.POST_NOTIFICATIONS" }, 12);
    }

    // ------------------------------------------------------------------ module Google TV (voir Cast, CastService)
    /** Appli au premier plan (pour savoir s'il faut la rouvrir sur la télé). */
    private static volatile boolean shown = false;
    /** Télé : le lecteur plein écran d'un livre envoyé par le téléphone est ouvert. */
    private volatile boolean castOpen = false;

    static boolean isShown() { return shown; }

    /** Voix de synthèse installées (français et anglais), pour le choix de la voix de la télé depuis le téléphone. */
    static String voicesJson() {
        MainActivity a = visible;
        if (a == null) return "[]";
        try { return a.new TtsBridge().voices(); } catch (Exception e) { return "[]"; }
    }

    /** Lecteur vidéo : demande à la page d'envoyer l'avancement enregistré sur le compte (même en arrière-plan). */
    static void progressPing() {
        final MainActivity a = last != null ? last : visible;
        if (a == null || a.web == null) return;
        a.runOnUiThread(new Runnable() { @Override public void run() {
            try { a.web.evaluateJavascript("window.__vdProg && window.__vdProg(true)", null); } catch (Exception ignored) { }
        } });
    }

    static boolean isTvDevice(android.content.Context c) {
        android.app.UiModeManager ui = (android.app.UiModeManager) c.getSystemService(UI_MODE_SERVICE);
        return ui != null && ui.getCurrentModeType() == android.content.res.Configuration.UI_MODE_TYPE_TELEVISION;
    }

    /** Télé : événement pour la page (code d'association, livre reçu, commande) ; `front` remet l'appli à l'écran. */
    /** Vidéo envoyée par le téléphone (CastService /video) : en attente si Android refuse d'ouvrir l'appli depuis l'arrière-plan. */
    static volatile Intent pendingVideo = null;
    static boolean castVideo(android.content.Context c, org.json.JSONObject in) {
        org.json.JSONArray a = in.optJSONArray("ids"), b = in.optJSONArray("titles");
        ArrayList<String> ids = new ArrayList<>(), titles = new ArrayList<>();
        for (int k = 0; a != null && k < a.length() && ids.size() < 500; k++) {
            String id = a.optString(k);
            if (!VideoActivity.validId(id)) continue;
            ids.add(id); titles.add(b == null ? "" : b.optString(k, ""));
        }
        if (ids.isEmpty()) return false;
        int at = Math.max(0, Math.min(in.optInt("qi", 0), ids.size() - 1));
        Intent i = new Intent(c, PlayerActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            .putExtra("id", ids.get(at)).putExtra("start", 0).putExtra("title", titles.get(at));
        if (ids.size() > 1) i.putStringArrayListExtra("queue", ids).putStringArrayListExtra("qtitles", titles).putExtra("qi", at);
        boolean open = shown;
        // appli en arrière-plan : Android peut bloquer l'ouverture sans le dire ; la vidéo attend alors l'ouverture de MyCertif
        // (PlayerActivity efface l'attente dès qu'il s'ouvre)
        pendingVideo = open ? null : i;
        try { c.startActivity(i); } catch (Exception e) { if (!open) castEvent(c, "video", "null", true); }
        return open;
    }

    static void castEvent(android.content.Context c, final String type, final String json, boolean front) {
        final MainActivity a = visible;
        if (a != null) a.runOnUiThread(new Runnable() { @Override public void run() {
            if (a.web != null) a.web.evaluateJavascript("window.__castEvent && window.__castEvent('" + type + "'," + json + ")", null);
        } });
        if (front && !shown) {
            try {
                c.startActivity(new Intent(c, MainActivity.class)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_REORDER_TO_FRONT | Intent.FLAG_ACTIVITY_SINGLE_TOP));
            } catch (Exception ignored) { /* Android peut refuser : la page prendra le livre à l'ouverture de l'appli */ }
        }
    }

    private void castRes(final String id, final int status, final String body) {
        final String js = "window.__castRes && window.__castRes(" + org.json.JSONObject.quote(id) + "," + status + "," + org.json.JSONObject.quote(body == null ? "" : body) + ")";
        runOnUiThread(new Runnable() { @Override public void run() { if (web != null) web.evaluateJavascript(js, null); } });
    }

    private Cast.Finder finder;

    class CastBridge {
        // ---- les deux
        @JavascriptInterface public boolean isTv() { return isTvDevice(MainActivity.this); }

        // ---- téléphone
        /** Télé associée {id, name} (sans le jeton), ou "" si aucune. */
        @JavascriptInterface public String paired() {
            org.json.JSONObject t = Cast.tv(MainActivity.this);
            if (t == null) return "";
            try { return new org.json.JSONObject().put("id", t.optString("id")).put("name", t.optString("name")).toString(); }
            catch (Exception e) { return ""; }
        }

        /** Cherche les télés sur le Wi-Fi pendant `ms` : événements 'found' {id, name, host, port} puis 'scanEnd'. */
        @JavascriptInterface public void discover(final int ms) {
            runOnUiThread(new Runnable() { @Override public void run() {
                if (finder != null) finder.stop();
                final Cast.Finder f = new Cast.Finder(MainActivity.this, new Cast.Found() { @Override public void on(final org.json.JSONObject t) {
                    runOnUiThread(new Runnable() { @Override public void run() {
                        if (web != null) web.evaluateJavascript("window.__castEvent && window.__castEvent('found'," + t.toString() + ")", null);
                    } });
                } });
                finder = f;
                f.start();
                web.postDelayed(new Runnable() { @Override public void run() {
                    f.stop();
                    if (finder == f) finder = null;
                    if (web != null) web.evaluateJavascript("window.__castEvent && window.__castEvent('scanEnd',null)", null);
                } }, Math.max(2000, Math.min(30000, ms)));
            } });
        }

        /** Demande à la télé d'afficher un code d'association. */
        @JavascriptInterface public void pair(final String id, final String host, final int port) {
            new Thread(new Runnable() { @Override public void run() {
                String body = "{}";
                try { body = new org.json.JSONObject().put("phone", Cast.deviceName(MainActivity.this)).toString(); } catch (Exception ignored) { }
                Cast.Res r = Cast.http(host, port, "POST", "/pair/start", null, body, 6000);
                castRes(id, r.status, r.body);
            } }).start();
        }

        /** Code saisi sur le téléphone : si la télé l'accepte, l'association est gardée (jusqu'à « Dissocier »). */
        @JavascriptInterface public void confirm(final String id, final String host, final int port, final String code) {
            new Thread(new Runnable() { @Override public void run() {
                String body = "{}";
                try { body = new org.json.JSONObject().put("code", code).put("phone", Cast.deviceName(MainActivity.this)).toString(); } catch (Exception ignored) { }
                Cast.Res r = Cast.http(host, port, "POST", "/pair/finish", null, body, 6000);
                if (r.status == 200) {
                    org.json.JSONObject j = r.json();
                    try {
                        Cast.saveTv(MainActivity.this, new org.json.JSONObject().put("id", j.optString("id")).put("name", j.optString("name"))
                            .put("token", j.optString("token")).put("host", host).put("port", port));
                        castRes(id, 200, new org.json.JSONObject().put("id", j.optString("id")).put("name", j.optString("name")).toString());
                        return;
                    } catch (Exception e) { castRes(id, 0, ""); return; }
                }
                castRes(id, r.status, r.body);
            } }).start();
        }

        /** Requête vers la télé associée (adresse retrouvée si elle a changé). Statut 0 : télé injoignable. */
        @JavascriptInterface public void call(final String id, final String method, final String path, final String body) {
            new Thread(new Runnable() { @Override public void run() {
                org.json.JSONObject t = Cast.tv(MainActivity.this);
                if (t == null) { castRes(id, 401, "{\"error\":\"not paired\"}"); return; }
                org.json.JSONObject at = Cast.reach(MainActivity.this, t);
                if (at == null) { castRes(id, 0, "{\"error\":\"unreachable\"}"); return; }
                Cast.Res r = Cast.http(at.optString("host"), at.optInt("port"), "GET".equals(method) ? "GET" : "POST", path,
                    at.optString("token"), body, "/play".equals(path) ? 60000 : 8000);
                if (r.status == 401) Cast.saveTv(MainActivity.this, null);      // la télé a dissocié ce téléphone
                castRes(id, r.status, r.body);
            } }).start();
        }

        /** Dissocie la télé (prévenue si elle est joignable) ; l'association est oubliée sur le téléphone dans tous les cas. */
        @JavascriptInterface public void unpair(final String id) {
            new Thread(new Runnable() { @Override public void run() {
                org.json.JSONObject t = Cast.tv(MainActivity.this);
                if (t != null && !t.optString("host").isEmpty())
                    Cast.http(t.optString("host"), t.optInt("port", Cast.PORT), "POST", "/unpair", t.optString("token"), "{}", 3000);
                Cast.saveTv(MainActivity.this, null);
                castRes(id, 200, "{\"ok\":true}");
            } }).start();
        }

        // ---- télé
        /** {id, name, ip, port, phones:[{id, name, at}], code, phone} */
        @JavascriptInterface public String info() {
            try {
                CastService s = CastService.running;
                boolean live = !CastService.code.isEmpty() && System.currentTimeMillis() < CastService.codeUntil;
                return new org.json.JSONObject().put("id", Cast.tvId(MainActivity.this)).put("name", Cast.deviceName(MainActivity.this))
                    .put("ip", Cast.localIp()).put("port", s == null ? 0 : s.port).put("phones", Cast.phoneList(MainActivity.this))
                    .put("code", live ? CastService.code : "").put("phone", live ? CastService.codePhone : "").toString();
            } catch (Exception e) { return "{}"; }
        }
        @JavascriptInterface public void unpairPhone(String id) { if (id != null && !id.isEmpty()) Cast.removePhone(MainActivity.this, id); }
        @JavascriptInterface public void cancelCode() { CastService.code = ""; }
        @JavascriptInterface public void state(String json) { if (json != null && json.length() < 20000) CastService.state = json; }
        @JavascriptInterface public String takeChapter() { String c = CastService.chapters.poll(); return c == null ? "" : c; }
        @JavascriptInterface public String takePending() { String p = CastService.pending; CastService.pending = null; return p == null ? "" : p; }
        @JavascriptInterface public void overlay(boolean open) { castOpen = open; }
        @JavascriptInterface public void serve() { CastService.start(MainActivity.this); }
        @JavascriptInterface public String takeLogin() { String l = CastService.login; CastService.login = null; return l == null ? "" : l; }
        @JavascriptInterface public void signedIn(boolean on, String uid) { CastService.signed = on; CastService.signedUid = on && uid != null ? uid : ""; }
    }

    // ------------------------------------------------------------------ mise à jour de l'appli (voir Updater)
    private volatile boolean waitInstallPerm = false;

    /** Étape de la mise à jour, rendue à la page : download (pct), downloaded, permission, installing, cancel, error. */
    static void updState(final String step, final int pct, final String err) {
        final MainActivity a = visible;
        if (a == null) return;
        final String js = "window.__updState && window.__updState(" + org.json.JSONObject.quote(step) + "," + pct + ","
            + (err == null ? "null" : org.json.JSONObject.quote(err)) + ")";
        a.runOnUiThread(new Runnable() { @Override public void run() { if (a.web != null) a.web.evaluateJavascript(js, null); } });
    }

    private void installReady() {
        if (!Updater.allowed(this)) {
            waitInstallPerm = true;
            updState("permission", 100, null);
            try { Updater.askPermission(this); } catch (Exception e) { openAppSettings(); }
            return;
        }
        waitInstallPerm = false;
        updState("installing", 100, null);
        new Thread(new Runnable() { @Override public void run() {
            try { Updater.install(MainActivity.this); }
            catch (Exception e) { updState("error", 0, e.getMessage() == null ? e.toString() : e.getMessage()); }
        } }).start();
    }

    class UpdateBridge {
        @JavascriptInterface public boolean ok() { return true; }
        /** Télécharge la nouvelle version (adresses essayées dans l'ordre), puis ouvre l'installateur d'Android. */
        @JavascriptInterface public void install(String urlsJson, int minVc) {
            java.util.List<String> urls = new java.util.ArrayList<>();
            try { org.json.JSONArray a = new org.json.JSONArray(urlsJson); for (int i = 0; i < a.length(); i++) urls.add(a.optString(i)); }
            catch (Exception e) { urls.add(urlsJson); }
            Updater.start(MainActivity.this, urls.toArray(new String[0]), minVc, new Updater.Report() {
                @Override public void at(String step, int pct, String err) {
                    if ("downloaded".equals(step)) runOnUiThread(new Runnable() { @Override public void run() { installReady(); } });
                    else updState(step, pct, err);
                }
            });
        }
    }

    // ------------------------------------------------------------------ PDF imprimable des résumés (js/pdf.js)
    // Le document s'affiche dans un aperçu plein écran (WebView visible, attachée à la fenêtre : une WebView hors écran
    // ne donnait rien sur certains téléphones), puis le service d'impression d'Android s'ouvre (« Enregistrer en PDF »).
    // Le bouton « Enregistrer en PDF » de l'aperçu le relance. La page est servie par interception d'une adresse du site
    // (pas d'URL data:, limitée en taille). L'état est renvoyé au site : window.__pdfState(état, détail).
    static final String PDF_URL = SITE + "__print__.html";
    private WebView pdfView;
    private View pdfPane;
    private byte[] pdfHtml;
    private String pdfJob = "MyCertif";
    private boolean pdfLoaded = false;
    private final android.os.Handler pdfH = new android.os.Handler(android.os.Looper.getMainLooper());
    class PdfBridge {
        @JavascriptInterface public boolean ok() { return true; }
        /** Version du pont : 2 = aperçu plein écran + état renvoyé au site. */
        @JavascriptInterface public int v() { return 2; }
        /** Enregistre un texte (cours en .md) dans Téléchargements/MyCertif : « ok:chemin » ou « err:message ». */
        @JavascriptInterface public String saveText(String name, String mime, String text) {
            try { return "ok:" + FullExport.INSTANCE.saveText(MainActivity.this, name == null ? "MyCertif.md" : name, mime == null ? "text/markdown" : mime, text == null ? "" : text); }
            catch (Throwable e) { return "err:" + e.getMessage(); }
        }
        @JavascriptInterface public void print(final String html, final String title) {
            final byte[] bytes = html == null ? new byte[0] : html.getBytes(java.nio.charset.StandardCharsets.UTF_8);
            runOnUiThread(new Runnable() { @Override public void run() { printHtml(bytes, title); } });
        }
    }
    void pdfState(String st, String msg) {
        final String js = "window.__pdfState&&window.__pdfState(" + org.json.JSONObject.quote(st) + "," + org.json.JSONObject.quote(msg == null ? "" : msg) + ")";
        runOnUiThread(new Runnable() { @Override public void run() { if (web != null) web.evaluateJavascript(js, null); } });
    }
    int dp(int x) { return Math.round(x * getResources().getDisplayMetrics().density); }
    void closePdf() {
        pdfH.removeCallbacksAndMessages(null);
        if (pdfPane != null) { android.view.ViewParent pr = pdfPane.getParent(); if (pr instanceof android.view.ViewGroup) ((android.view.ViewGroup) pr).removeView(pdfPane); }
        if (pdfView != null) { try { pdfView.destroy(); } catch (Throwable ignored) { } }
        pdfPane = null; pdfView = null; pdfHtml = null; pdfLoaded = false;
        if (web != null) web.requestFocus();
    }
    android.widget.Button pdfBtn(String label, boolean main, View.OnClickListener on) {
        android.widget.Button b = new android.widget.Button(this);
        b.setText(label); b.setAllCaps(false); b.setTextSize(14);
        b.setTextColor(main ? Color.WHITE : Color.parseColor("#f4f5f7"));
        android.graphics.drawable.GradientDrawable bg = main
            ? new android.graphics.drawable.GradientDrawable(android.graphics.drawable.GradientDrawable.Orientation.LEFT_RIGHT, new int[]{ Color.parseColor("#ed0080"), Color.parseColor("#f99d1c") })
            : new android.graphics.drawable.GradientDrawable();
        if (!main) { bg.setColor(Color.parseColor("#262a31")); }
        bg.setCornerRadius(dp(20));
        b.setBackground(bg);
        b.setPadding(dp(16), 0, dp(16), 0);
        b.setMinHeight(dp(40)); b.setMinimumHeight(dp(40));
        b.setOnClickListener(on);
        return b;
    }
    void printHtml(byte[] html, String title) {
        closePdf();
        pdfJob = (title == null || title.trim().isEmpty()) ? "MyCertif" : title.trim();
        pdfHtml = html;
        try {
            android.widget.LinearLayout pane = new android.widget.LinearLayout(this);
            pane.setOrientation(android.widget.LinearLayout.VERTICAL);
            pane.setBackgroundColor(Color.parseColor("#0b0c0e"));
            pane.setClickable(true);
            android.widget.LinearLayout bar = new android.widget.LinearLayout(this);
            bar.setOrientation(android.widget.LinearLayout.HORIZONTAL);
            bar.setGravity(android.view.Gravity.CENTER_VERTICAL);
            bar.setPadding(dp(10), dp(8), dp(10), dp(8));
            android.widget.TextView tt = new android.widget.TextView(this);
            tt.setText("Aperçu du PDF");
            tt.setTextColor(Color.WHITE); tt.setTextSize(15);
            tt.setTypeface(android.graphics.Typeface.DEFAULT_BOLD);
            bar.addView(pdfBtn("✕", false, new View.OnClickListener() { @Override public void onClick(View x) { closePdf(); pdfState("closed", ""); } }),
                new android.widget.LinearLayout.LayoutParams(dp(48), dp(40)));
            android.widget.LinearLayout.LayoutParams tl = new android.widget.LinearLayout.LayoutParams(0, android.view.ViewGroup.LayoutParams.WRAP_CONTENT, 1f);
            tl.setMargins(dp(12), 0, dp(8), 0);
            bar.addView(tt, tl);
            bar.addView(pdfBtn("⬇ Enregistrer en PDF", true, new View.OnClickListener() { @Override public void onClick(View x) { startPrint(); } }),
                new android.widget.LinearLayout.LayoutParams(android.view.ViewGroup.LayoutParams.WRAP_CONTENT, dp(40)));
            pane.addView(bar, new android.widget.LinearLayout.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, android.view.ViewGroup.LayoutParams.WRAP_CONTENT));
            final WebView v = new WebView(this);
            WebSettings ps = v.getSettings();
            ps.setJavaScriptEnabled(false);
            ps.setUseWideViewPort(true); ps.setLoadWithOverviewMode(true);
            ps.setSupportZoom(true); ps.setBuiltInZoomControls(true); ps.setDisplayZoomControls(false);
            v.setBackgroundColor(Color.parseColor("#8b8f98"));
            v.setWebViewClient(new WebViewClient() {
                @Override public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest req) {
                    String u = req.getUrl().toString();
                    if (u.startsWith(PDF_URL) && pdfHtml != null) return new WebResourceResponse("text/html", "UTF-8", new ByteArrayInputStream(pdfHtml));
                    return u.startsWith("data:") ? null : new WebResourceResponse("text/plain", "UTF-8", new ByteArrayInputStream(new byte[0]));
                }
                @Override public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest req) { return !req.getUrl().toString().startsWith(PDF_URL); }
                @Override public void onPageFinished(WebView view, String url) {
                    if (pdfLoaded || url == null || !url.startsWith(PDF_URL) || view != pdfView) return;
                    pdfLoaded = true;
                    pdfState("ready", "");
                    pdfH.postDelayed(new Runnable() { @Override public void run() { startPrint(); } }, 700);
                }
                @Override public boolean onRenderProcessGone(WebView view, android.webkit.RenderProcessGoneDetail d) {
                    if (view == pdfView) { pdfView = null; closePdf(); pdfState("err", "mémoire insuffisante pour ce document"); }
                    return true;
                }
            });
            pane.addView(v, new android.widget.LinearLayout.LayoutParams(android.view.ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f));
            ((android.view.ViewGroup) findViewById(android.R.id.content)).addView(pane,
                new FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));
            pdfPane = pane; pdfView = v;
            v.loadUrl(PDF_URL);
            pdfState("loading", "");
            pdfH.postDelayed(new Runnable() { @Override public void run() {
                if (!pdfLoaded && pdfView != null) pdfState("err", "la page n'a pas fini de se charger");
            } }, 45000);
        } catch (Throwable e) {
            closePdf();
            pdfState("err", String.valueOf(e.getMessage()));
        }
    }
    void startPrint() {
        if (pdfView == null || !pdfLoaded) return;
        try {
            android.print.PrintManager pm = (android.print.PrintManager) getSystemService(PRINT_SERVICE);
            if (pm == null) { pdfState("err", "service d'impression absent du téléphone"); return; }
            android.print.PrintAttributes attrs = new android.print.PrintAttributes.Builder()
                .setMediaSize(android.print.PrintAttributes.MediaSize.ISO_A4)
                .setColorMode(android.print.PrintAttributes.COLOR_MODE_COLOR).build();
            final android.print.PrintJob job = pm.print(pdfJob, pdfView.createPrintDocumentAdapter(pdfJob), attrs);
            pdfState("open", "");
            pdfH.postDelayed(new Runnable() { @Override public void run() {
                try { if (job != null && job.isFailed()) pdfState("err", "le service d'impression a échoué"); } catch (Throwable ignored) { }
            } }, 3000);
        } catch (Throwable e) {
            pdfState("err", "impression : " + e.getMessage());
        }
    }

    // ------------------------------------------------------------------ vidéos référencées (js/videos.js)
    private View fullView;
    private WebChromeClient.CustomViewCallback fullCb;
    void exitFull() {
        if (fullView == null) return;
        ((FrameLayout) getWindow().getDecorView()).removeView(fullView);
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);
        WebChromeClient.CustomViewCallback cb = fullCb;
        fullView = null; fullCb = null;
        if (cb != null) cb.onCustomViewHidden();
    }
    void vdReport(String pkg, String how) {
        final String js = "window.__vdOpened&&window.__vdOpened(" + org.json.JSONObject.quote(pkg) + "," + org.json.JSONObject.quote(how) + ")";
        runOnUiThread(new Runnable() { @Override public void run() { if (web != null) web.evaluateJavascript(js, null); } });
    }
    static boolean ytUrl(Uri u) {
        if (u == null || !"https".equals(u.getScheme()) || u.getHost() == null) return false;
        String h = u.getHost().toLowerCase(Locale.ROOT);
        return h.equals("youtu.be") || h.equals("youtube.com") || h.endsWith(".youtube.com");
    }
    class VideoBridge {
        @JavascriptInterface public boolean ok() { return true; }
        /** Ouvre la vidéo dans une autre appli : Android propose les applis qui gèrent les liens YouTube (YouTube, LibreTube…). */
        @JavascriptInterface public void open(String url) {
            final Uri u = Uri.parse(url);
            if (!ytUrl(u)) return;
            runOnUiThread(new Runnable() { @Override public void run() {
                Intent view = new Intent(Intent.ACTION_VIEW, u);
                view.addCategory(Intent.CATEGORY_BROWSABLE);
                try { startActivity(Intent.createChooser(view, "Ouvrir la vidéo avec")); }
                catch (Exception e) { try { startActivity(view); } catch (Exception ignored) { } }
            } });
        }
        /**
         * Ouvre la vidéo dans l'appli choisie (Paramètres > Vidéos) : essaie chaque identifiant d'appli dans l'ordre
         * (ex. com.github.libretube, puis sa version .debug) ; si aucune n'est installée, Android propose les applis possibles.
         */
        @JavascriptInterface public void openWith(String url, String pkgs) {
            final Uri u = Uri.parse(url);
            if (!ytUrl(u)) return;
            final String[] list = pkgs == null ? new String[0] : pkgs.split(",");
            runOnUiThread(new Runnable() { @Override public void run() {
                android.content.pm.PackageManager pm = getPackageManager();
                for (String p : list) {
                    p = p.trim();
                    if (p.isEmpty()) continue;
                    // 1) lien ouvert par l'appli (ACTION_VIEW), composant explicite
                    Intent v = new Intent(Intent.ACTION_VIEW, u);
                    v.setPackage(p);
                    List<android.content.pm.ResolveInfo> r = pm.queryIntentActivities(v, 0);
                    if (!r.isEmpty()) {
                        v.setComponent(new android.content.ComponentName(r.get(0).activityInfo.packageName, r.get(0).activityInfo.name));
                        try { startActivity(v); vdReport(p, "view"); return; } catch (Exception ignored) { }
                    }
                    // 2) lien partagé vers l'appli (ACTION_SEND)
                    Intent sd = new Intent(Intent.ACTION_SEND);
                    sd.setType("text/plain");
                    sd.putExtra(Intent.EXTRA_TEXT, u.toString());
                    sd.setPackage(p);
                    r = pm.queryIntentActivities(sd, 0);
                    if (!r.isEmpty()) {
                        sd.setComponent(new android.content.ComponentName(r.get(0).activityInfo.packageName, r.get(0).activityInfo.name));
                        try { startActivity(sd); vdReport(p, "send"); return; } catch (Exception ignored) { }
                    }
                }
                vdReport(list.length > 0 ? list[0].trim() : "", "chooser");
                Intent view = new Intent(Intent.ACTION_VIEW, u);
                view.addCategory(Intent.CATEGORY_BROWSABLE);
                Intent ch = Intent.createChooser(view, "Ouvrir la vidéo avec");
                // une autre appli était demandée : YouTube n'est pas proposé à sa place
                boolean wantYt = false;
                for (String p : list) if (p.trim().equals("com.google.android.youtube")) wantYt = true;
                if (!wantYt && list.length > 0) {
                    Intent yt = new Intent(Intent.ACTION_VIEW, u); yt.setPackage("com.google.android.youtube");
                    List<android.content.pm.ResolveInfo> ytr = pm.queryIntentActivities(yt, 0);
                    android.content.ComponentName[] ex = new android.content.ComponentName[ytr.size()];
                    for (int k = 0; k < ex.length; k++) ex[k] = new android.content.ComponentName(ytr.get(k).activityInfo.packageName, ytr.get(k).activityInfo.name);
                    if (ex.length > 0) ch.putExtra(Intent.EXTRA_EXCLUDE_COMPONENTS, ex);
                }
                try { startActivity(ch); }
                catch (Exception e) { try { startActivity(view); } catch (Exception ignored) { } }
            } });
        }
        /** Applis de l'appareil qui ouvrent les liens YouTube ou reçoivent un lien partagé : JSON [{p, l}]. */
        @JavascriptInterface public String apps() {
            org.json.JSONArray out = new org.json.JSONArray();
            java.util.Set<String> seen = new java.util.HashSet<>();
            android.content.pm.PackageManager pm = getPackageManager();
            try {
                Intent v = new Intent(Intent.ACTION_VIEW, Uri.parse("https://www.youtube.com/watch?v=dQw4w9WgXcQ"));
                v.addCategory(Intent.CATEGORY_BROWSABLE);
                int flags = android.os.Build.VERSION.SDK_INT >= 23 ? android.content.pm.PackageManager.MATCH_ALL : 0;
                List<android.content.pm.ResolveInfo> all = new ArrayList<>(pm.queryIntentActivities(v, flags));
                Intent sd = new Intent(Intent.ACTION_SEND); sd.setType("text/plain");
                for (android.content.pm.ResolveInfo ri : pm.queryIntentActivities(sd, 0)) {
                    String l = String.valueOf(ri.loadLabel(pm)).toLowerCase(Locale.ROOT), pk = ri.activityInfo.packageName.toLowerCase(Locale.ROOT);
                    if (l.contains("tube") || l.contains("pipe") || pk.contains("tube") || pk.contains("pipe")) all.add(ri);
                }
                for (android.content.pm.ResolveInfo ri : all) {
                    String pk = ri.activityInfo.packageName;
                    if (pk.equals(getPackageName()) || !seen.add(pk)) continue;
                    String label = String.valueOf(ri.activityInfo.applicationInfo.loadLabel(pm));
                    org.json.JSONObject o = new org.json.JSONObject(); o.put("p", pk); o.put("l", label); out.put(o);
                }
            } catch (Exception ignored) { }
            return out.toString();
        }
        /** Avancement de lecture de cet appareil (VideoProgress) et celui du compte, pour reprendre partout au même endroit. */
        @JavascriptInterface public String progAll() { return VideoProgress.INSTANCE.all(MainActivity.this); }
        @JavascriptInterface public void progPut(String json) { VideoProgress.INSTANCE.merge(MainActivity.this, json); }
        /** Lecteur « LibreTube intégré » (PlayerActivity : NewPipeExtractor + ExoPlayer, sans pub). */
        @JavascriptInterface public void playNative(String id, int start, String title) {
            if (!VideoActivity.validId(id)) return;
            final Intent i = new Intent(MainActivity.this, PlayerActivity.class)
                .putExtra("id", id).putExtra("start", Math.max(0, start)).putExtra("title", title == null ? "" : title);
            runOnUiThread(new Runnable() { @Override public void run() { try { startActivity(i); } catch (Exception ignored) { } } });
        }
        /** Téléchargement pour la lecture hors ligne (vidéo ≤ 720p + audio + sous-titres), voir VideoDownloadService. */
        @JavascriptInterface public void dlStart(String id, String title) {
            if (!VideoActivity.validId(id)) return;
            askNotifications();
            VideoDownloadService.Companion.start(MainActivity.this, id, title == null ? "" : title);
        }
        /** Voix et sous-titres proposés pour le téléchargement (en arrière-plan) : réponse dans window.__vdDlOpt(id, json). */
        @JavascriptInterface public void dlOptions(final String id) {
            if (!VideoActivity.validId(id)) return;
            new Thread(new Runnable() { @Override public void run() {
                String out;
                try { PlayerActivity.Companion.initEngine(getApplicationContext()); out = VideoDownloadService.Companion.options(id); }
                catch (Throwable e) {
                    String m = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
                    try { out = new org.json.JSONObject().put("ok", false).put("m", m.length() > 200 ? m.substring(0, 200) : m).toString(); }
                    catch (Exception x) { out = "{\"ok\":false}"; }
                }
                final String js = "window.__vdDlOpt&&window.__vdDlOpt(" + org.json.JSONObject.quote(id) + "," + org.json.JSONObject.quote(out) + ")";
                runOnUiThread(new Runnable() { @Override public void run() { if (web != null) web.evaluateJavascript(js, null); } });
            } }, "dl-options").start();
        }
        /** Téléchargement avec la voix (clé de piste audio, "" = originale) et les sous-titres choisis (JSON des clés, null = tous). */
        @JavascriptInterface public void dlStart2(String id, String title, String audio, String subs) {
            if (!VideoActivity.validId(id)) return;
            askNotifications();
            VideoDownloadService.Companion.start(MainActivity.this, id, title == null ? "" : title, audio, subs);
        }
        /** Langue de l'appli (fr/en) : voix et sous-titres proposés par défaut au téléchargement depuis le lecteur. */
        @JavascriptInterface public void setLang(String l) {
            if (l != null && l.matches("[a-z]{2}")) getSharedPreferences("mycertif_player", MODE_PRIVATE).edit().putString("lang", l).apply();
        }
        // ---- sauvegarde des vidéos dans un dépôt GitHub privé (GhBackup)
        @JavascriptInterface public String ghConf() { return GhBackup.INSTANCE.conf(MainActivity.this); }
        /** Jeton vide = inchangé, « - » = effacé. */
        @JavascriptInterface public void ghSet(String repo, String token) { GhBackup.INSTANCE.set(MainActivity.this, repo == null ? "" : repo, token); }
        @JavascriptInterface public String ghToken() { return GhBackup.INSTANCE.tokenOf(MainActivity.this); }
        @JavascriptInterface public void ghTest() { ghAsync("__vdGhTest", 0); }
        @JavascriptInterface public void ghList() { ghAsync("__vdGhList", 1); }
        @JavascriptInterface public String ghState(String id) { return GhBackup.INSTANCE.state(id); }
        @JavascriptInterface public void ghUp(String id, String title, String audio) {
            askNotifications();
            VideoDownloadService.Companion.upload(MainActivity.this, id, title == null ? "" : title, audio);
        }
        @JavascriptInterface public void ghRuns() { ghAsync("__vdGhRuns", 2); }
        /** Envoi par GitHub (le workflow du dépôt télécharge la vidéo lui-même) : réponse dans window.__vdGhSrv(id, json). */
        @JavascriptInterface public void ghServer(final String id, final String title, final String langs) {
            if (!VideoActivity.validId(id)) return;
            new Thread(new Runnable() { @Override public void run() {
                final String out = GhBackup.INSTANCE.server(MainActivity.this, id, title == null ? "" : title, langs == null ? "fr,en" : langs);
                final String js = "window.__vdGhSrv&&window.__vdGhSrv(" + org.json.JSONObject.quote(id) + "," + org.json.JSONObject.quote(out) + ")";
                runOnUiThread(new Runnable() { @Override public void run() { if (web != null) web.evaluateJavascript(js, null); } });
            } }, "gh-server").start();
        }
        private void ghAsync(final String cb, final int what) {
            new Thread(new Runnable() { @Override public void run() {
                final String out = what == 0 ? GhBackup.INSTANCE.test(MainActivity.this) : what == 1 ? GhBackup.INSTANCE.list(MainActivity.this) : GhBackup.INSTANCE.runs(MainActivity.this);
                final String js = "window." + cb + "&&window." + cb + "(" + org.json.JSONObject.quote(out) + ")";
                runOnUiThread(new Runnable() { @Override public void run() { if (web != null) web.evaluateJavascript(js, null); } });
            } }, "gh").start();
        }
        @JavascriptInterface public void dlCancel(String id) { VideoDownloadService.Companion.cancel(MainActivity.this, id); }
        @JavascriptInterface public void dlDelete(String id) { OfflineVideos.INSTANCE.delete(MainActivity.this, id); }
        @JavascriptInterface public String dlState(String id) { return OfflineVideos.INSTANCE.state(MainActivity.this, id); }
        /** Ajoute aux vidéos déjà téléchargées les voix et sous-titres manquants dans ces langues (ex. « fr,en »). */
        @JavascriptInterface public void dlSyncVoices(String langs) {
            askNotifications();
            VideoDownloadService.Companion.syncVoices(MainActivity.this, langs == null ? "fr,en" : langs);
        }
        /** Idem pour certaines vidéos seulement (identifiants séparés par des virgules). */
        /** Synchro automatique : seulement les vidéos hors ligne jamais synchronisées dans ces langues. */
        @JavascriptInterface public void dlSyncAuto(String langs) {
            String l = langs == null ? "fr,en" : langs;
            if (!VideoDownloadService.Companion.needSync(MainActivity.this, l) && !GhBackup.INSTANCE.configured(MainActivity.this)) return;
            VideoDownloadService.Companion.syncVoices(MainActivity.this, l, "", true);
        }
        @JavascriptInterface public void dlSyncVoices2(String langs, String ids) {
            askNotifications();
            VideoDownloadService.Companion.syncVoices(MainActivity.this, langs == null ? "fr,en" : langs, ids == null ? "" : ids);
        }
        @JavascriptInterface public String dlList() { return OfflineVideos.INSTANCE.list(MainActivity.this); }
        /** Vidéo complète en un seul fichier (image + voix) + sous-titres .srt dans Téléchargements/MyCertif, pour VLC ou un autre lecteur. */
        @JavascriptInterface public void saveFull(String id) {
            if (!VideoActivity.validId(id)) return;
            if (android.os.Build.VERSION.SDK_INT < 29 && checkSelfPermission("android.permission.WRITE_EXTERNAL_STORAGE") != android.content.pm.PackageManager.PERMISSION_GRANTED) {
                pendingSave = id;
                runOnUiThread(new Runnable() { @Override public void run() { requestPermissions(new String[] { "android.permission.WRITE_EXTERNAL_STORAGE" }, 31); } });
                return;
            }
            FullExport.INSTANCE.start(MainActivity.this, id);
        }
        /** {"s":"none|run|ok|err","p":0-100,"f":nom,"m":message,"dir":"Download/MyCertif"} */
        @JavascriptInterface public String saveState(String id) { return FullExport.INSTANCE.state(id == null ? "" : id); }
        /** Vidéos d'une playlist YouTube (NewPipeExtractor, en arrière-plan) : réponse dans window.__vdPl(liste, json). */
        @JavascriptInterface public void playlist(final String list) {
            if (list == null || !PlaylistFetch.INSTANCE.getLIST().matches(list)) return;
            new Thread(new Runnable() { @Override public void run() {
                String out;
                try { out = PlaylistFetch.INSTANCE.fetch(MainActivity.this, list, 500); }
                catch (Throwable e) {
                    String m = e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage();
                    try { out = new org.json.JSONObject().put("ok", false).put("m", m.length() > 200 ? m.substring(0, 200) : m).toString(); }
                    catch (Exception x) { out = "{\"ok\":false}"; }
                }
                final String js = "window.__vdPl&&window.__vdPl(" + org.json.JSONObject.quote(list) + "," + org.json.JSONObject.quote(out) + ")";
                runOnUiThread(new Runnable() { @Override public void run() { if (web != null) web.evaluateJavascript(js, null); } });
            } }, "playlist").start();
        }
        /** Lecture d'une playlist dans le lecteur intégré, à partir de la vidéo n° index ; la suivante démarre toute seule. */
        @JavascriptInterface public void playQueue(String idsJson, String titlesJson, int index) {
            final ArrayList<String> ids = new ArrayList<>(), titles = new ArrayList<>();
            try {
                org.json.JSONArray a = new org.json.JSONArray(idsJson), b = new org.json.JSONArray(titlesJson == null ? "[]" : titlesJson);
                for (int k = 0; k < a.length() && ids.size() < 500; k++) {
                    String id = a.optString(k);
                    if (!VideoActivity.validId(id)) continue;
                    ids.add(id); titles.add(b.optString(k, ""));
                }
            } catch (Exception e) { return; }
            if (ids.isEmpty()) return;
            int at = Math.max(0, Math.min(index, ids.size() - 1));
            final Intent i = new Intent(MainActivity.this, PlayerActivity.class)
                .putExtra("id", ids.get(at)).putExtra("start", 0).putExtra("title", titles.get(at))
                .putStringArrayListExtra("queue", ids).putStringArrayListExtra("qtitles", titles).putExtra("qi", at);
            runOnUiThread(new Runnable() { @Override public void run() { try { startActivity(i); } catch (Exception ignored) { } } });
        }
        /** Dernière vidéo d'une playlist ouverte dans le lecteur intégré : JSON { y, at } ou "". */
        @JavascriptInterface public String queueLast() {
            return getSharedPreferences("mycertif_queue", MODE_PRIVATE).getString("last", "");
        }
        /** Vrai si l'appli est installée (déclarée dans <queries> du manifeste pour Android 11+). */
        @JavascriptInterface public boolean has(String pkg) {
            try { getPackageManager().getPackageInfo(pkg, 0); return true; } catch (Exception e) { return false; }
        }
        /** Partage du lien (ACTION_SEND) : marche avec les applis vidéo qui acceptent un lien partagé. */
        @JavascriptInterface public void share(String url, String title) {
            final Uri u = Uri.parse(url);
            if (!ytUrl(u)) return;
            final String t = title == null ? "" : title;
            runOnUiThread(new Runnable() { @Override public void run() {
                Intent send = new Intent(Intent.ACTION_SEND);
                send.setType("text/plain");
                send.putExtra(Intent.EXTRA_TEXT, u.toString());
                if (t.length() > 0) send.putExtra(Intent.EXTRA_SUBJECT, t);
                try { startActivity(Intent.createChooser(send, "Envoyer la vidéo vers")); } catch (Exception ignored) { }
            } });
        }
    }

    // ------------------------------------------------------------------ cycle de vie
    @Override
    public void onBackPressed() {
        if (fullView != null) { exitFull(); return; }
        if (pdfPane != null) { closePdf(); pdfState("closed", ""); return; }
        if (castOpen) { web.evaluateJavascript("window.__castBack && window.__castBack()", null); return; }
        if (playingNow) moveTaskToBack(true);        // « quitter » pendant l'écoute : l'appli passe derrière, la lecture continue
        else if (web.canGoBack()) web.goBack();
        else super.onBackPressed();
    }

    @Override
    protected void onSaveInstanceState(Bundle out) {
        super.onSaveInstanceState(out);
        web.saveState(out);
    }

    @Override
    protected void onResume() {
        super.onResume();
        shown = true;
        // retour du réglage « installer des applis inconnues » : l'installation reprend toute seule
        if (waitInstallPerm && Updater.ready != null) {
            if (Updater.allowed(this)) installReady();
            else { waitInstallPerm = false; updState("permission-denied", 0, null); }
        }
        if (web != null) web.evaluateJavascript("window.__castWake && window.__castWake()", null);
        if (pendingVideo != null) { Intent pv = pendingVideo; pendingVideo = null; try { startActivity(pv); } catch (Exception ignored) { } }
        // retour dans l'application : relit les quiz sauvegardés sur un autre appareil
        if (web != null) web.evaluateJavascript("window.__appResume && window.__appResume()", null);
        // retour du lecteur vidéo : l'avancement enregistré part sur le compte
        if (web != null) web.evaluateJavascript("window.__vdProg && window.__vdProg()", null);
    }

    @Override
    protected void onPause() {
        super.onPause();
        shown = false;
        // l'application passe en arrière-plan : on enregistre tout de suite la sauvegarde du quiz en cours
        web.evaluateJavascript("window.__flushSave && window.__flushSave()", null);
        // écoute d'un livre en cours : elle continue écran éteint (voiture, poche) ; sinon la voix s'arrête
        if (tts != null && !listening && !castOpen) tts.stop();
    }

    @Override
    protected void onDestroy() {
        if (visible == this) visible = null;
        if (last == this) last = null;
        if (finder != null) finder.stop();
        stopService(new Intent(this, ListenService.class));
        if (tts != null) tts.shutdown();
        web.destroy();
        super.onDestroy();
    }
}
