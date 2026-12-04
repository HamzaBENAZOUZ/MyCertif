package com.hamzabenazouz.splunk;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaDescription;
import android.media.MediaMetadata;
import android.media.browse.MediaBrowser;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.PowerManager;
import android.service.media.MediaBrowserService;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;
import android.util.Base64;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/**
 * Android Auto : les livres « mis dans la voiture » (CarStore) apparaissent sur l'écran de la voiture,
 * livre par livre puis chapitre par chapitre, et sont lus par la voix du téléphone, phrase par phrase.
 *  - ⏭ / ⏮ : chapitre suivant / début du chapitre (ou chapitre précédent) ;
 *  - boutons « phrase précédente / suivante » ;
 *  - position gardée par chapitre, reprise au démarrage de la voiture (« reprendre »), chapitres enchaînés ;
 *  - chapitre écouté jusqu'au bout : marqué comme lu dans le site à la prochaine ouverture de l'appli.
 * Fonctionne sans réseau et sans que l'appli soit ouverte sur le téléphone.
 */
public class AutoService extends MediaBrowserService {
    static final String ROOT = "root", RECENT = "recent", CH = "auto", A_PREV_S = "prevS", A_NEXT_S = "nextS";
    /** Onglets du menu de la voiture : en cours, livres, certifications (quiz audio). */
    static final String T_NOW = "tab|now", T_BOOKS = "tab|books", T_CERTS = "tab|certs", T_REV = "tab|rev";
    static final String PAUSE = "@pause:";
    static final int NOTIF = 8;
    static AutoService running = null;

    private MediaSession session;
    private TextToSpeech tts;
    private boolean ttsReady = false;
    private final Handler h = new Handler(Looper.getMainLooper());
    private SharedPreferences pos;
    private PowerManager.WakeLock wake;
    private AudioManager am;
    private AudioFocusRequest focusReq;
    private boolean hasFocus = false, resumeOnGain = false, foreground = false;

    // lecture en cours
    private String bookId = null, lang = "en", title = "", bookTitle = "";
    private int chapN = -1, i = 0, token = 0;
    private List<String> segs = new ArrayList<>();
    private boolean playing = false;
    private Runnable pendingPlay = null;     // demandé avant que la voix soit prête
    private Bitmap art = null;
    // traduction en français dans la voiture (chapitre en anglais, réglage « fr ») : phrases traduites à la volée, gardées ensuite
    private List<String> src = null;        // phrases anglaises du chapitre (null : pas de traduction)
    private volatile String[] fr = null;    // traductions (null tant que pas prête)
    private volatile boolean trFail = false;
    private int trGen = 0, trWait = 0, trAt = -1;
    private String ttsLang = "";
    private Translate trx = null;
    // « Lire sur ma voiture » : le lecteur du téléphone garde la main et envoie chaque phrase ; on ne fait que la dire ici
    private boolean ext = false;
    private String extText = "", extLang = "en", extTitle = "", extSub = "";
    private float extRate = 1f;
    static volatile int extGapNext = 0;     // pause avant la prochaine phrase (réglage du téléphone), sans minuterie de la page
    private int extGap = 0;

    @Override
    public void onCreate() {
        super.onCreate();
        running = this;
        pos = getSharedPreferences("car", MODE_PRIVATE);
        am = (AudioManager) getSystemService(AUDIO_SERVICE);
        wake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "splunk:auto");
        wake.setReferenceCounted(false);
        session = new MediaSession(this, "SplunkTrainingAuto");
        session.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
        session.setCallback(new Cb());
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        session.setSessionActivity(PendingIntent.getActivity(this, 1, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        setSessionToken(session.getSessionToken());
        state();
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CH, getString(R.string.listen_channel), NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(ch);
        }
        initTts();
    }

    /** Voix du téléphone ; échec du démarrage : message dans la voiture et nouvel essai à la prochaine lecture. */
    private boolean ttsFailed = false, plainVoice = false;
    private int segErrors = 0;
    private void initTts() {
        ttsReady = false; ttsFailed = false;
        tts = new TextToSpeech(this, new TextToSpeech.OnInitListener() { @Override public void onInit(final int status) {
            if (status != TextToSpeech.SUCCESS) {
                h.post(new Runnable() { @Override public void run() {
                    ttsFailed = true;
                    if (pendingPlay != null) { pendingPlay = null; error("Synthèse vocale du téléphone indisponible (code " + status + ")"); }
                } });
                return;
            }
            tts.setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build());
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override public void onStart(String id) { }
                @Override public void onDone(final String id) { h.post(new Runnable() { @Override public void run() { segErrors = 0; done(id); } }); }
                @Override public void onError(final String id) { segFailed(id, -1); }
                @Override public void onError(final String id, final int code) { segFailed(id, code); }
            });
            ttsReady = true;
            if (pendingPlay != null) { Runnable r = pendingPlay; pendingPlay = null; r.run(); }
        } });
    }

    /** Une phrase n'a pas pu être dite : nouvel essai avec la voix par défaut, puis message d'erreur au lieu d'un silence. */
    private void segFailed(final String id, final int code) {
        h.post(new Runnable() { @Override public void run() {
            if (ext && id != null && id.equals("x" + token)) {
                if (segErrors++ < 2) { plainVoice = true; extSpeak(); return; }
                extStop();
                MainActivity.carJs("window.__carSayErr && window.__carSayErr(" + code + ")");
                return;
            }
            if (!playing || id == null || !id.startsWith("c" + token + "_")) return;
            if (segErrors++ < 2) { plainVoice = true; applyVoice(); speak(); return; }
            pause();
            error("La voix du téléphone ne répond pas (code " + code + "). Vérifie la synthèse vocale dans les réglages Android.");
        } });
    }

    private void error(String msg) {
        session.setPlaybackState(new PlaybackState.Builder()
            .setActions(PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PLAY_FROM_MEDIA_ID | PlaybackState.ACTION_PLAY_PAUSE)
            .setState(PlaybackState.STATE_ERROR, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 0f)
            .setErrorMessage(msg).build());
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        // l'appli du téléphone confie la lecture à la voiture (téléphone branché sur Android Auto)
        if (intent != null && A_SAY.equals(intent.getAction())) {
            float r = intent.getFloatExtra("r", 1f);
            extSay(intent.getStringExtra("t"), intent.getStringExtra("l"), r, intent.getStringExtra("ti"), intent.getStringExtra("su"));
            return START_NOT_STICKY;
        }
        if (intent != null && A_HERE.equals(intent.getAction())) {
            String id = intent.getStringExtra("book"); int n = intent.getIntExtra("n", -1), at = intent.getIntExtra("i", 0);
            if (id != null && load(id, n, false)) {
                ext = false;
                i = Math.max(0, Math.min(segs.size() - 1, at));
                pause(); metadata(); play();
            }
            return START_NOT_STICKY;
        }
        if (playing) notifyNow();
        return START_NOT_STICKY;
    }

    static final String A_HERE = "com.hamzabenazouz.splunk.CAR_PLAY", A_SAY = "com.hamzabenazouz.splunk.CAR_SAY";

    /** « Lire sur ma voiture » : dit une phrase envoyée par le lecteur du téléphone, avec le lecteur de la voiture. */
    static boolean say(android.content.Context c, String text, String lang, float rate, String title, String sub) {
        if (text == null) return false;
        try {
            c.startService(new Intent(c, AutoService.class).setAction(A_SAY).putExtra("t", text).putExtra("l", lang)
                .putExtra("r", rate).putExtra("ti", title).putExtra("su", sub));
            return true;
        } catch (Exception e) { return false; }
    }

    /** Le téléphone a mis en pause ou fermé son lecteur. */
    static void sayStop() {
        final AutoService s = running;
        if (s == null) return;
        s.h.post(new Runnable() { @Override public void run() { s.extStop(); } });
    }

    private void extSay(String text, String l, float rate, String ti, String su) {
        if (playing && !ext) pause();                     // un livre lu dans la voiture s'arrête
        ext = true;
        extText = text == null ? "" : text; extLang = "fr".equals(l) ? "fr" : "en";
        extRate = Math.max(0.5f, Math.min(2.5f, rate > 0 ? rate : 1f));
        extTitle = ti == null ? "" : ti; extSub = su == null ? "" : su;
        ListenService ls = ListenService.running; if (ls != null) ls.end();
        focus(true);
        playing = true;
        if (!wake.isHeld()) wake.acquire(4 * 60 * 60 * 1000L);
        session.setActive(true);
        Silence.hold(this, true);
        extMeta();
        state();
        startFg();
        segErrors = 0;
        extGap = extGapNext; extGapNext = 0;
        extSpeak();
    }

    private void extSpeak() {
        token++;
        final String id = "x" + token;
        if (!ttsReady && !NeuralVoice.use(this, extLang)) {
            pendingPlay = new Runnable() { @Override public void run() { if (ext && playing) extSpeak(); } };
            if (ttsFailed) { try { tts.shutdown(); } catch (Exception ignored) { } initTts(); }
            return;
        }
        final int gap = extGap; extGap = 0;
        if (NeuralVoice.use(this, extLang)) {
            if (tts != null) tts.stop();
            final int my = token;
            if (gap > 0) {
                h.postDelayed(new Runnable() { @Override public void run() { if (ext && playing && my == token) { token--; extSpeak(); } } }, gap);
                return;
            }
            NeuralVoice.speak(this, extText, extLang, extRate,
                new Runnable() { @Override public void run() { done(id); } },
                new Runnable() { @Override public void run() { if (ext && playing && my == token && ttsReady) { NeuralVoice.stop(); extTts(id); } } });
            return;
        }
        NeuralVoice.stop();
        extTts(id, gap);
    }

    private void extTts(String id) { extTts(id, 0); }
    private void extTts(String id, int gap) {
        voiceFor(extLang, CarStore.settings(this));
        tts.setSpeechRate(extRate);
        if (gap > 0) {
            tts.playSilentUtterance(gap, TextToSpeech.QUEUE_FLUSH, "xg" + token);
            tts.speak(extText, TextToSpeech.QUEUE_ADD, null, id);
        } else tts.speak(extText, TextToSpeech.QUEUE_FLUSH, null, id);
    }

    /** Phrase dite : le téléphone envoie la suivante. */
    private void extDone(String id) {
        if (!ext || !playing || !id.equals("x" + token)) return;
        segErrors = 0;
        MainActivity.carJs("window.__carSaid && window.__carSaid()");
    }

    private void extStop() {
        if (!ext) return;
        token++;
        NeuralVoice.stop();
        if (tts != null) tts.stop();
        if (!playing) return;
        playing = false;
        stopVoice();
    }

    private void extMeta() {
        session.setMetadata(new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_MEDIA_ID, "phone")
            .putString(MediaMetadata.METADATA_KEY_TITLE, extTitle)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, extSub)
            .putString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE, extTitle)
            .putString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE, extSub).build());
    }

    /** Téléphone en mode voiture (Android Auto branché) : le son doit passer par le lecteur de la voiture. */
    static boolean inCar(android.content.Context c) {
        android.app.UiModeManager ui = (android.app.UiModeManager) c.getSystemService(UI_MODE_SERVICE);
        return ui != null && ui.getCurrentModeType() == android.content.res.Configuration.UI_MODE_TYPE_CAR;
    }

    /** Lance dans la voiture le chapitre lu sur le téléphone, à la phrase i ; false si ce chapitre n'y est pas. */
    static boolean playHere(android.content.Context c, String id, int n, int at) {
        if (!CarStore.validId(id) || CarStore.chapter(c, id, n) == null) return false;
        try {
            c.startService(new Intent(c, AutoService.class).setAction(A_HERE).putExtra("book", id).putExtra("n", n).putExtra("i", at));
            return true;
        } catch (Exception e) { return false; }
    }

    // ------------------------------------------------------------------ bibliothèque affichée dans la voiture
    @Override
    public BrowserRoot onGetRoot(String pkg, int uid, Bundle hints) {
        Bundle extras = new Bundle();
        extras.putBoolean("android.media.browse.CONTENT_STYLE_SUPPORTED", true);
        extras.putInt("android.media.browse.CONTENT_STYLE_BROWSABLE_HINT", 1);   // liste
        extras.putInt("android.media.browse.CONTENT_STYLE_PLAYABLE_HINT", 1);
        if (hints != null && hints.getBoolean(BrowserRoot.EXTRA_RECENT)) {
            extras.putBoolean(BrowserRoot.EXTRA_RECENT, true);
            return new BrowserRoot(RECENT, extras);
        }
        return new BrowserRoot(ROOT, extras);
    }

    @Override
    public void onLoadChildren(String parent, Result<List<MediaBrowser.MediaItem>> result) {
        List<MediaBrowser.MediaItem> out = new ArrayList<>();
        if (ROOT.equals(parent)) {
            // menu principal : chaque entrée est un onglet en haut de l'écran de la voiture
            out.add(folder(T_NOW, "En cours", "Reprendre là où tu t'es arrêté"));
            out.add(folder(T_REV, "Révision", count("sum") + " résumé(s) de cours à écouter"));
            out.add(folder(T_BOOKS, "Livres", count("book") + " livre(s)"));
            out.add(folder(T_CERTS, "Certifications", count("cert") + " cours en quiz audio"));
        } else if (T_NOW.equals(parent)) {
            List<Now> now = nowList();
            for (int k = 0; k < now.size(); k++) {
                Now x = now.get(k);
                JSONObject b = CarStore.book(this, x.id);
                MediaBrowser.MediaItem it = chapterItem(b, x.n, true);
                if (x.phone) {          // livre ouvert sur le téléphone : il passe en tête, avec l'endroit où tu en es
                    MediaDescription d = it.getDescription();
                    String sub = (x.i > 0 ? "📱 Écouté sur le téléphone" : "📱 Lu sur le téléphone") + (x.f >= 0.01 ? " · " + Math.round(x.f * 100) + " % du chapitre" : "")
                        + (chTr(b, x.n) ? " · traduit" : "") + " · " + b.optString("title");
                    MediaDescription.Builder nd = new MediaDescription.Builder().setMediaId(d.getMediaId()).setTitle(d.getTitle()).setSubtitle(sub);
                    if (d.getIconBitmap() != null) nd.setIconBitmap(d.getIconBitmap());
                    it = new MediaBrowser.MediaItem(nd.build(), MediaBrowser.MediaItem.FLAG_PLAYABLE);
                }
                out.add(it);
            }
            if (out.isEmpty()) out.add(help("Rien en cours", "Choisis un livre ou une certification dans les autres onglets"));
        } else if (T_BOOKS.equals(parent) || T_CERTS.equals(parent) || T_REV.equals(parent)) {
            String want = T_CERTS.equals(parent) ? "cert" : T_REV.equals(parent) ? "sum" : "book";
            boolean certs = "cert".equals(want), rev = "sum".equals(want);
            JSONArray a = CarStore.books(this);
            List<JSONObject> list = new ArrayList<>();
            for (int k = 0; k < a.length(); k++) { JSONObject b = a.optJSONObject(k); if (b != null && kindOf(b).equals(want)) list.add(b); }
            if (rev) java.util.Collections.sort(list, new java.util.Comparator<JSONObject>() {     // regroupés par certification
                @Override public int compare(JSONObject x, JSONObject y) { return Integer.compare(x.optInt("gpos", 99), y.optInt("gpos", 99)); } });
            for (JSONObject b : list) {
                JSONArray chs = b.optJSONArray("chapters");
                int n = chs == null ? 0 : chs.length();
                String grp = b.optString("group");
                String sub = n == 0 ? "En préparation… garde MyCertif ouvert sur le téléphone"
                    : certs ? n + " chapitres en quiz audio" + bookEta(b)
                    : rev ? (grp.isEmpty() ? "" : grp + " · ") + n + " résumés" + bookEta(b)
                    : n + " chapitres" + bookEta(b) + (b.optString("author").isEmpty() ? "" : " · " + b.optString("author"));
                MediaDescription.Builder d = new MediaDescription.Builder().setMediaId("book|" + b.optString("id"))
                    .setTitle(b.optString("title")).setSubtitle(sub);
                Bitmap c = cover(b); if (c != null) d.setIconBitmap(c);
                out.add(new MediaBrowser.MediaItem(d.build(), MediaBrowser.MediaItem.FLAG_BROWSABLE));
            }
            if (out.isEmpty()) out.add(rev
                ? help("Aucun résumé dans la voiture", "Ouvre MyCertif sur le téléphone : les résumés de révision sont préparés automatiquement")
                : certs
                ? help("Aucun cours dans la voiture", "Ouvre MyCertif sur le téléphone : les certifications sont préparées automatiquement")
                : help("Aucun livre dans la voiture", "Ouvre MyCertif sur le téléphone : les livres sont préparés automatiquement"));
        } else if (RECENT.equals(parent)) {
            List<Now> now = nowList();
            if (!now.isEmpty()) out.add(chapterItem(CarStore.book(this, now.get(0).id), now.get(0).n, true));
        } else if (parent.startsWith("book|")) {
            JSONObject b = CarStore.book(this, parent.substring(5));
            JSONArray chs = b == null ? null : b.optJSONArray("chapters");
            if (chs != null) for (int k = 0; k < chs.length(); k++) out.add(chapterItem(b, chs.optJSONObject(k).optInt("n"), false));
            if (out.isEmpty()) out.add(help("Livre en préparation", "Garde MyCertif ouvert sur le téléphone quelques minutes"));
        }
        result.sendResult(out);
    }

    /** Livre « en cours » : écouté dans la voiture ou lu sur le téléphone (le plus récent des deux). */
    static final class Now { String id; int n, i; long at; boolean phone; double f; }

    private boolean hasChapter(JSONObject b, int n) { return b != null && chInfo(b, n) != null; }

    /** Lecture du téléphone envoyée par l'appli (settings.json → reading). */
    private Now phoneOf(String id) {
        JSONArray r = CarStore.settings(this).optJSONArray("reading");
        if (r != null) for (int k = 0; k < r.length(); k++) {
            JSONObject x = r.optJSONObject(k);
            if (x == null || !id.equals(x.optString("book"))) continue;
            Now w = new Now(); w.id = id; w.n = x.optInt("n", -1); w.at = x.optLong("at", 0); w.f = x.optDouble("f", 0); w.i = x.optInt("i", 0); w.phone = true;
            return w;
        }
        return null;
    }

    private List<Now> nowList() {
        java.util.LinkedHashMap<String, Now> m = new java.util.LinkedHashMap<>();
        JSONArray a = CarStore.books(this);
        for (int k = 0; k < a.length(); k++) {
            JSONObject b = a.optJSONObject(k); if (b == null) continue;
            String id = b.optString("id");
            long t = pos.getLong("at|" + id, 0); int n = pos.getInt("lastOf|" + id, -1);
            if (t > 0 && hasChapter(b, n)) { Now w = new Now(); w.id = id; w.n = n; w.at = t; m.put(id, w); }
            Now p = phoneOf(id);
            if (p != null && hasChapter(b, p.n) && (!m.containsKey(id) || p.at > m.get(id).at)) m.put(id, p);
        }
        if (m.isEmpty()) {     // ancienne version : seul le dernier chapitre écouté est connu
            String[] p = pos.getString("last", "").split("\\|");
            if (p.length == 2) try {
                Now w = new Now(); w.id = p[0]; w.n = Integer.parseInt(p[1]);
                if (hasChapter(CarStore.book(this, w.id), w.n)) m.put(w.id, w);
            } catch (NumberFormatException ignored) { }
        }
        List<Now> out = new ArrayList<>(m.values());
        java.util.Collections.sort(out, new java.util.Comparator<Now>() { @Override public int compare(Now x, Now y) { return Long.compare(y.at, x.at); } });
        return out.size() > 10 ? out.subList(0, 10) : out;
    }

    private boolean chTr(JSONObject b, int n) { JSONObject x = chInfo(b, n); return x != null && x.optBoolean("tr"); }

    static boolean isCert(JSONObject b) { return b != null && "cert".equals(b.optString("kind")); }

    /** Onglet d'un livre : "cert" (quiz audio), "sum" (résumés de révision) ou "book" (livres). */
    static String kindOf(JSONObject b) {
        String k = b == null ? "" : b.optString("kind");
        return "cert".equals(k) || "sum".equals(k) ? k : "book";
    }

    private int count(String kind) {
        JSONArray a = CarStore.books(this); int n = 0;
        for (int k = 0; k < a.length(); k++) if (a.optJSONObject(k) != null && kindOf(a.optJSONObject(k)).equals(kind)) n++;
        return n;
    }

    private MediaBrowser.MediaItem folder(String id, String title, String sub) {
        return new MediaBrowser.MediaItem(new MediaDescription.Builder().setMediaId(id).setTitle(title).setSubtitle(sub).build(),
            MediaBrowser.MediaItem.FLAG_BROWSABLE);
    }

    private MediaBrowser.MediaItem help(String title, String sub) {
        return new MediaBrowser.MediaItem(new MediaDescription.Builder().setMediaId("help").setTitle(title).setSubtitle(sub).build(),
            MediaBrowser.MediaItem.FLAG_PLAYABLE);
    }

    private JSONObject chInfo(JSONObject b, int n) {
        JSONArray chs = b == null ? null : b.optJSONArray("chapters");
        if (chs != null) for (int k = 0; k < chs.length(); k++) { JSONObject x = chs.optJSONObject(k); if (x != null && x.optInt("n") == n) return x; }
        return null;
    }

    /** « Chapitre 3 » pour un livre ; nom donné par l'appli pour un cours (« Module 7 », « Examen blanc »…). */
    private String chLabel(JSONObject b, int n) {
        JSONObject x = chInfo(b, n);
        return x != null && !x.optString("label").isEmpty() ? x.optString("label") : "Chapitre " + n;
    }

    private MediaBrowser.MediaItem chapterItem(JSONObject b, int n, boolean withBook) {
        String id = b.optString("id"), t = chLabel(b, n);
        JSONObject x = chInfo(b, n);
        if (x != null) t = x.optString("title", t);
        String sub = (x != null && !x.optString("sub").isEmpty() ? x.optString("sub") : chLabel(b, n)) + eta(words(b, n));
        if (withBook) sub = b.optString("title") + " · " + sub;
        if (x != null && x.optBoolean("tr")) sub += " · traduit en français";
        if (pos.getBoolean("done|" + id + "|" + n, false)) sub += " · écouté ✓";
        else if (pos.getInt("pos|" + id + "|" + n, 0) > 0) sub += " · en cours";
        MediaDescription.Builder d = new MediaDescription.Builder().setMediaId("ch|" + id + "|" + n).setTitle(t).setSubtitle(sub);
        if (withBook) { Bitmap c = cover(b); if (c != null) d.setIconBitmap(c); }
        return new MediaBrowser.MediaItem(d.build(), MediaBrowser.MediaItem.FLAG_PLAYABLE);
    }

    /* ---- temps d'écoute estimé (mots du chapitre / 155 mots par minute à 1×, divisé par la vitesse choisie) ---- */
    private final java.util.HashMap<String, Integer> wordCache = new java.util.HashMap<>();
    private int words(JSONObject b, int n) {
        String id = b.optString("id"), key = id + "|" + n + "|" + b.optString("version");
        Integer w = wordCache.get(key);
        if (w != null) return w;
        int c = -1;
        JSONArray chs = b.optJSONArray("chapters");
        if (chs != null) for (int k = 0; k < chs.length(); k++) {
            JSONObject x = chs.optJSONObject(k);
            if (x != null && x.optInt("n") == n && x.has("words")) c = x.optInt("words");
        }
        if (c < 0) {     // livre envoyé par une ancienne version de l'appli : on compte les mots du texte gardé
            c = 0;
            JSONObject ch = CarStore.chapter(this, id, n);
            JSONArray segs = ch == null ? null : ch.optJSONArray("segs");
            if (segs != null) for (int k = 0; k < segs.length(); k++) {
                if (segs.optString(k).startsWith(PAUSE)) continue;
                for (String t : segs.optString(k).trim().split("\\s+")) if (!t.isEmpty()) c++;
            }
        }
        wordCache.put(key, c);
        return c;
    }
    private int listenMin(int w) {
        double rate = Math.max(0.5, Math.min(2.5, CarStore.settings(this).optDouble("rate", 1)));
        return w <= 0 ? 0 : (int) Math.max(1, Math.round(w / (155.0 * rate)));
    }
    private static String fmtMin(int m) {
        return m < 60 ? m + " min" : (m / 60) + " h " + String.format(java.util.Locale.ROOT, "%02d", m % 60);
    }
    private String eta(int w) { int m = listenMin(w); return m == 0 ? "" : " · " + fmtMin(m) + " d'écoute"; }
    private String bookEta(JSONObject b) {
        JSONArray chs = b.optJSONArray("chapters");
        if (chs == null) return "";
        int w = 0;
        for (int k = 0; k < chs.length(); k++) { JSONObject x = chs.optJSONObject(k); if (x != null) w += words(b, x.optInt("n")); }
        int m = listenMin(w);
        return m == 0 ? "" : " · " + fmtMin(m);
    }

    private Bitmap cover(JSONObject b) {
        String c = b.optString("cover");
        int k = c.indexOf("base64,");
        if (k < 0) return null;
        try {
            byte[] raw = Base64.decode(c.substring(k + 7), Base64.DEFAULT);
            Bitmap bm = BitmapFactory.decodeByteArray(raw, 0, raw.length);
            if (bm == null) return null;
            int w = bm.getWidth(), hh = bm.getHeight(), m = Math.max(w, hh);
            return m > 320 ? Bitmap.createScaledBitmap(bm, w * 320 / m, hh * 320 / m, true) : bm;
        } catch (Exception e) { return null; }
    }

    // ------------------------------------------------------------------ lecture
    /** Charge un chapitre ; rend false s'il n'est pas dans la voiture. */
    private boolean load(String id, int n, boolean fromStart) {
        JSONObject ch = CarStore.chapter(this, id, n), b = CarStore.book(this, id);
        if (ch == null || b == null) return false;
        JSONArray a = ch.optJSONArray("segs");
        List<String> s = new ArrayList<>();
        if (a != null) for (int k = 0; k < a.length(); k++) { String x = a.optString(k).trim(); if (!x.isEmpty()) s.add(x); }
        if (s.isEmpty()) return false;
        bookId = id; chapN = n; segs = s;
        lang = ch.optString("lang", "en");
        title = ch.optString("title", chLabel(b, n));
        bookTitle = b.optString("title");
        art = cover(b);
        src = null; fr = null; trFail = false; trGen++; trWait = 0; trAt = -1;
        if (!"fr".equals(lang) && CarStore.settings(this).optBoolean("fr", false)) {     // lu en français dans la voiture
            src = s; lang = "fr";
            String[] c = readFr(id, n, s);
            fr = c != null ? c : new String[s.size()];
        }
        int p = fromStart ? 0 : pos.getInt("pos|" + id + "|" + n, 0);
        if (!fromStart) {                       // lu plus récemment sur le téléphone : on reprend à cet endroit
            Now ph = phoneOf(id);
            if (ph != null && ph.n == n && ph.at > pos.getLong("at|" + id, 0)) {
                if (ph.i > 0) p = Math.min(s.size() - 1, ph.i);                  // phrase écoutée sur le téléphone (titre en tête des deux côtés)
                else if (ph.f > 0) p = (int) Math.floor(ph.f * s.size());       // sinon : part du chapitre lue à l'écran
            }
        }
        i = p >= 0 && p < segs.size() ? p : 0;
        if (src != null) startTr(id, n, trGen, i);
        pos.edit().putString("last", id + "|" + n).putInt("lastOf|" + id, n).putLong("at|" + id, System.currentTimeMillis()).apply();
        queue(b);
        return true;
    }

    /* ---------------- traduction à la volée ---------------- */
    private static String hashOf(List<String> s) { long h = 1125899906842597L; for (String x : s) { for (int k = 0; k < x.length(); k++) h = 31 * h + x.charAt(k); h = 31 * h + 10; } return Long.toString(h, 36); }
    private java.io.File frFile(String id, int n) { return new java.io.File(new java.io.File(CarStore.dir(this), id), n + ".fr"); }

    /** Traduction déjà faite pour ce chapitre (même texte anglais), sinon null. */
    private String[] readFr(String id, int n, List<String> s) {
        try {
            String raw = CarStore.read(frFile(id, n)); if (raw == null) return null;
            JSONObject o = new JSONObject(raw);
            JSONArray t = o.optJSONArray("t");
            if (!hashOf(s).equals(o.optString("h")) || t == null || t.length() != s.size()) return null;
            String[] out = new String[s.size()];
            for (int k = 0; k < out.length; k++) out[k] = t.isNull(k) ? null : t.optString(k);
            return out;
        } catch (Exception e) { return null; }
    }

    /** Traduit en arrière-plan, par paquets, à partir de la phrase en cours ; le chapitre traduit est gardé pour la suite. */
    private void startTr(final String id, final int n, final int gen, final int from) {
        final List<String> s = src; final String[] t = fr;
        if (s == null || t == null) return;
        boolean need = false;
        for (int k = 0; k < t.length; k++) { if (s.get(k).startsWith(PAUSE)) t[k] = s.get(k); else if (t[k] == null) need = true; }
        if (!need) return;
        if (trx == null) trx = new Translate(this);
        new Thread(new Runnable() { @Override public void run() {
            List<Integer> order = new ArrayList<>();
            for (int k = from; k < t.length; k++) order.add(k);
            for (int k = 0; k < from && k < t.length; k++) order.add(k);
            int at = 0, fails = 0;
            while (at < order.size() && gen == trGen) {
                List<Integer> idx = new ArrayList<>(); List<String> txt = new ArrayList<>(); int len = 0;
                while (at < order.size() && idx.size() < 30 && len < 3500) {
                    int k = order.get(at++);
                    if (t[k] != null) continue;
                    idx.add(k); txt.add(s.get(k)); len += s.get(k).length();
                }
                if (idx.isEmpty()) continue;
                try {
                    List<String> r = trx.run(txt);
                    for (int x = 0; x < idx.size() && x < r.size(); x++) if (r.get(x) != null && !r.get(x).trim().isEmpty()) t[idx.get(x)] = r.get(x).trim();
                    fails = 0;
                } catch (Exception e) {
                    if (++fails >= 3) { if (gen == trGen) trFail = true; return; }
                    at = 0;                                            // on reprend (les phrases déjà traduites sont sautées)
                    try { Thread.sleep(3000L * fails); } catch (InterruptedException ie) { return; }
                }
            }
            if (gen != trGen) return;
            try {                                                  // gardé : la prochaine écoute est immédiate, même sans réseau
                JSONArray a = new JSONArray(); for (String x : t) a.put(x == null ? JSONObject.NULL : x);
                synchronized (CarStore.LOCK) { CarStore.write(frFile(id, n), new JSONObject().put("h", hashOf(s)).put("t", a).toString()); }
            } catch (Exception ignored) { }
        } }, "car-tr").start();
    }

    private void queue(JSONObject b) {
        List<MediaSession.QueueItem> q = new ArrayList<>();
        JSONArray chs = b.optJSONArray("chapters");
        if (chs != null) for (int k = 0; k < chs.length(); k++) {
            JSONObject c = chs.optJSONObject(k);
            q.add(new MediaSession.QueueItem(new MediaDescription.Builder().setMediaId("ch|" + b.optString("id") + "|" + c.optInt("n"))
                .setTitle(c.optString("title")).setSubtitle(chLabel(b, c.optInt("n"))).build(), c.optInt("n")));
        }
        session.setQueue(q);
        session.setQueueTitle(b.optString("title"));
    }

    private int nextChapter(int dir) {
        JSONObject b = bookId == null ? null : CarStore.book(this, bookId);
        JSONArray chs = b == null ? null : b.optJSONArray("chapters");
        if (chs == null) return -1;
        for (int k = 0; k < chs.length(); k++) if (chs.optJSONObject(k).optInt("n") == chapN) {
            int j = k + dir;
            return j >= 0 && j < chs.length() ? chs.optJSONObject(j).optInt("n") : -1;
        }
        return -1;
    }

    private void applyVoice() {
        JSONObject st = CarStore.settings(this);
        float rate = (float) st.optDouble("rate", 1);
        tts.setSpeechRate(Math.max(0.5f, Math.min(2.5f, rate)));
        voiceFor(lang, st);
    }

    private void voiceFor(String lang, JSONObject st) {
        Locale loc = "fr".equals(lang) ? Locale.FRANCE : Locale.US;
        tts.setLanguage(loc);
        ttsLang = "fr".equals(lang) ? "fr" : "en";
        JSONObject v = st.optJSONObject("voice");
        String want = v == null ? "" : v.optString(lang, "");
        try {
            Voice best = null;
            for (Voice x : tts.getVoices()) {
                if (x.getFeatures() != null && x.getFeatures().contains("notInstalled")) continue;
                if (!want.isEmpty() && want.equals(x.getName())) { best = x; break; }
                if (!loc.getLanguage().equals(x.getLocale().getLanguage())) continue;
                boolean same = loc.getCountry().equals(x.getLocale().getCountry());
                boolean bestSame = best != null && loc.getCountry().equals(best.getLocale().getCountry());
                if (best == null || (same && !bestSame) || (same == bestSame && x.getQuality() > best.getQuality())) best = x;
            }
            if (best != null && !plainVoice) tts.setVoice(best);
        } catch (Exception ignored) { }
    }

    private void play() {
        if (ext) { ext = false; token++; if (tts != null) tts.stop(); NeuralVoice.stop(); }
        if (bookId == null || segs.isEmpty()) {
            boolean ok = false;
            List<Now> now = nowList();                         // le plus récent : voiture ou téléphone
            if (!now.isEmpty()) ok = load(now.get(0).id, now.get(0).n, false);
            if (!ok) {                                       // rien d'écouté : premier livre, premier chapitre
                JSONArray a = CarStore.books(this);
                for (int k = 0; k < a.length() && !ok; k++) {        // premier livre déjà prêt (pas « en préparation »)
                    JSONObject b = a.optJSONObject(k);
                    JSONArray chs = b == null ? null : b.optJSONArray("chapters");
                    if (chs != null && chs.length() > 0) ok = load(b.optString("id"), chs.optJSONObject(0).optInt("n"), false);
                }
            }
            if (!ok) { speakHelp(); return; }
        }
        if (!ttsReady) {
            pendingPlay = new Runnable() { @Override public void run() { play(); } };
            if (ttsFailed) { try { tts.shutdown(); } catch (Exception ignored) { } initTts(); }
            return;
        }
        MainActivity.mediaCommand("pause");                 // le lecteur du téléphone se tait
        ListenService ls = ListenService.running; if (ls != null) ls.end();
        if (!focus(true)) return;
        playing = true;
        resumeOnGain = false;
        applyVoice();
        if (!wake.isHeld()) wake.acquire(4 * 60 * 60 * 1000L);
        speak();
        session.setActive(true);
        Silence.hold(this, true);
        metadata();
        state();
        startFg();
    }

    private void speak() {
        token++;
        final String id = "c" + token + "_" + i;
        if (segs.get(i).startsWith(PAUSE)) {           // quiz : temps pour réfléchir avant la réponse
            int ms = 4000;
            try { ms = Math.max(500, Math.min(20000, Integer.parseInt(segs.get(i).substring(PAUSE.length()).trim()))); } catch (NumberFormatException ignored) { }
            NeuralVoice.stop();
            if (tts != null) tts.stop();
            final int my = token;
            h.postDelayed(new Runnable() { @Override public void run() { if (playing && my == token) done(id); } }, ms);
            pos.edit().putInt("pos|" + bookId + "|" + chapN, i).putLong("at|" + bookId, System.currentTimeMillis()).apply();
            state();
            return;
        }
        // chapitre traduit à la volée : on attend la phrase traduite (jusqu'à 12 s), sinon on la lit en anglais
        String say = segs.get(i), sl = "fr".equals(lang) ? "fr" : "en";
        if (src != null) {
            String[] t = fr;
            if (trAt != i) { trAt = i; trWait = 0; }
            String x = t != null && i < t.length ? t[i] : null;
            if (x != null) say = x;
            else if (!trFail && trWait++ < 24) {          // jusqu'à 6 s ; ensuite plus d'attente : l'anglais en attendant la traduction
                final int my = token;
                h.postDelayed(new Runnable() { @Override public void run() { if (playing && my == token) speak(); } }, 250);
                return;
            } else { sl = "en"; trFail = true; }
        }
        final String text = say, sLang = sl;
        if (NeuralVoice.use(this, sLang)) {     // voix naturelle choisie dans les Paramètres
            if (tts != null) tts.stop();
            final int my = token, at = i;
            final int gap = i > 0 ? Math.min(3000, CarStore.settings(this).optInt("gap", 600)) : 0;
            final float rate = (float) Math.max(0.5, Math.min(2.5, CarStore.settings(this).optDouble("rate", 1)));
            h.postDelayed(new Runnable() { @Override public void run() {
                if (!playing || my != token || at != i) return;
                NeuralVoice.speak(AutoService.this, text, sLang, rate,
                    new Runnable() { @Override public void run() { done(id); } },
                    new Runnable() { @Override public void run() { if (playing && my == token) speak(); } });   // repli : voix du téléphone
            } }, gap);
            pos.edit().putInt("pos|" + bookId + "|" + chapN, i).putLong("at|" + bookId, System.currentTimeMillis()).apply();
            state();
            return;
        }
        NeuralVoice.stop();
        if (!sLang.equals(ttsLang)) { if (sLang.equals("fr".equals(lang) ? "fr" : "en")) applyVoice(); else { tts.setLanguage(Locale.US); ttsLang = sLang; } }
        // Petite pause avant chaque phrase (réglage « Pause entre les phrases », en ms) : silence puis phrase dans la file.
        int gap = CarStore.settings(this).optInt("gap", 600);
        if (i > 0 && gap > 0) {
            tts.playSilentUtterance(Math.min(3000, gap), TextToSpeech.QUEUE_FLUSH, "g" + token + "_" + i);
            tts.speak(text, TextToSpeech.QUEUE_ADD, null, id);
        } else tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id);
        pos.edit().putInt("pos|" + bookId + "|" + chapN, i).putLong("at|" + bookId, System.currentTimeMillis()).apply();
        state();
    }

    private void done(String id) {
        if (id != null && id.startsWith("x")) { extDone(id); return; }
        if (!playing || id == null || !id.startsWith("c" + token + "_")) return;
        if (i + 1 < segs.size()) { i++; speak(); return; }
        // fin du chapitre
        pos.edit().putBoolean("done|" + bookId + "|" + chapN, true).putInt("pos|" + bookId + "|" + chapN, 0).apply();
        CarStore.addProgress(this, bookId, chapN);
        int nx = CarStore.settings(this).optBoolean("chain", true) ? nextChapter(1) : -1;
        if (nx >= 0 && load(bookId, nx, true)) { speak(); metadata(); notifyChildren(); return; }
        playing = false; i = 0;
        stopVoice();
        notifyChildren();
    }

    /** Un livre vient d'être ajouté, mis à jour ou retiré par l'appli : la voiture recharge ses listes. */
    static void refresh(final String id) {
        final AutoService s = running;
        if (s == null) return;
        s.h.post(new Runnable() { @Override public void run() {
            s.wordCache.clear();
            s.notifyChildren();
            if (id != null) s.notifyChildrenChanged("book|" + id);
        } });
    }

    /** La lecture du téléphone a changé : l'onglet « En cours » se recharge. */
    static void refreshNow() {
        final AutoService s = running;
        if (s == null) return;
        s.h.post(new Runnable() { @Override public void run() { s.notifyChildrenChanged(T_NOW); s.notifyChildrenChanged(RECENT); } });
    }

    private void notifyChildren() {
        notifyChildrenChanged(ROOT);
        notifyChildrenChanged(T_NOW);
        notifyChildrenChanged(T_BOOKS);
        notifyChildrenChanged(T_CERTS);
        notifyChildrenChanged(T_REV);
        if (bookId != null) notifyChildrenChanged("book|" + bookId);
    }

    /** Le téléphone lit lui-même : la voiture se tait et laisse les boutons du casque au lecteur du téléphone. */
    void quiet() {
        pause();
        if (!playing) { session.setActive(false); focus(false); }
    }

    void pause() {
        if (ext) { if (playing) MainActivity.mediaCommand("pause"); extStop(); return; }
        if (!playing) return;
        playing = false; token++;
        NeuralVoice.stop();
        if (tts != null) tts.stop();
        if (bookId != null) pos.edit().putInt("pos|" + bookId + "|" + chapN, i).putLong("at|" + bookId, System.currentTimeMillis()).apply();
        stopVoice();
    }

    private void stopVoice() {
        Silence.hold(this, false);
        if (wake.isHeld()) wake.release();
        state();
        if (foreground) { stopForeground(false); foreground = false; notifyNow(); }
    }

    private void step(int d) {
        if (bookId == null) return;
        i = Math.max(0, Math.min(segs.size() - 1, i + d));
        if (playing) speak(); else { pos.edit().putInt("pos|" + bookId + "|" + chapN, i).putLong("at|" + bookId, System.currentTimeMillis()).apply(); state(); }
    }

    private void chapter(int dir) {
        if (bookId == null) return;
        if (dir < 0 && i > 2) { i = 0; if (playing) speak(); else state(); return; }    // ⏮ : d'abord le début du chapitre
        int n = nextChapter(dir);
        if (n < 0 || !load(bookId, n, true)) return;
        metadata();
        if (playing) speak(); else state();
    }

    private void speakHelp() {
        if (!ttsReady) return;
        tts.setLanguage(Locale.FRANCE);
        tts.speak("Rien à écouter pour l'instant. Ouvre MyCertif sur le téléphone : tes livres et tes certifications seront préparés pour la voiture.",
            TextToSpeech.QUEUE_FLUSH, null, "help");
    }

    // ------------------------------------------------------------------ état affiché dans la voiture
    private String curLabel() { return bookId == null ? "" : chLabel(CarStore.book(this, bookId), chapN); }

    private void metadata() {
        MediaMetadata.Builder m = new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_MEDIA_ID, "ch|" + bookId + "|" + chapN)
            .putString(MediaMetadata.METADATA_KEY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, bookTitle)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, curLabel())
            .putString(MediaMetadata.METADATA_KEY_DISPLAY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_DISPLAY_SUBTITLE, bookTitle + " · " + curLabel());
        if (art != null) m.putBitmap(MediaMetadata.METADATA_KEY_ALBUM_ART, art);
        session.setMetadata(m.build());
    }

    private void state() {
        long acts = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE | PlaybackState.ACTION_STOP
            | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_PLAY_FROM_MEDIA_ID
            | PlaybackState.ACTION_PLAY_FROM_SEARCH | PlaybackState.ACTION_SKIP_TO_QUEUE_ITEM;
        PlaybackState.Builder s = new PlaybackState.Builder().setActions(acts)
            .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f)
            .addCustomAction(new PlaybackState.CustomAction.Builder(A_PREV_S, getString(R.string.listen_prev), android.R.drawable.ic_media_rew).build())
            .addCustomAction(new PlaybackState.CustomAction.Builder(A_NEXT_S, getString(R.string.listen_next), android.R.drawable.ic_media_ff).build());
        if (chapN >= 0) s.setActiveQueueItemId(chapN);
        session.setPlaybackState(s.build());
    }

    private Notification notification() {
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
        return b.setSmallIcon(R.drawable.ic_stat_listen)
            .setContentTitle(ext ? extTitle : title.isEmpty() ? getString(R.string.app_name) : title)
            .setContentText(ext ? extSub : bookTitle + (chapN >= 0 ? " · " + curLabel() : ""))
            .setContentIntent(session.getController().getSessionActivity())
            .setOngoing(playing).setShowWhen(false).setVisibility(Notification.VISIBILITY_PUBLIC)
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()))
            .build();
    }

    private void notifyNow() {
        if (bookId == null) return;
        ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(NOTIF, notification());
    }

    /** Service au premier plan pendant la lecture : la voiture peut couper l'écran du téléphone. */
    private void startFg() {
        try {
            Intent self = new Intent(this, AutoService.class);
            if (Build.VERSION.SDK_INT >= 26) startForegroundService(self); else startService(self);
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIF, notification(), android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NOTIF, notification());
            foreground = true;
        } catch (Exception e) {
            // démarrage au premier plan refusé : la lecture continue tant qu'Android Auto est relié au service
            notifyNow();
        }
    }

    // ------------------------------------------------------------------ focus audio (appel, GPS)
    private final AudioManager.OnAudioFocusChangeListener onFocus = new AudioManager.OnAudioFocusChangeListener() {
        @Override public void onAudioFocusChange(int c) {
            if (c == AudioManager.AUDIOFOCUS_LOSS) { hasFocus = false; resumeOnGain = false; pause(); }
            // alerte (GPS, message, appel) : pause au lieu de baisser le son, reprise de la phrase quand elle est finie
            else if (c == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT || c == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) { if (playing) { pause(); resumeOnGain = true; } }
            else if (c == AudioManager.AUDIOFOCUS_GAIN) { hasFocus = true; if (resumeOnGain) { resumeOnGain = false; if (ext) MainActivity.mediaCommand("play"); else play(); } }
        }
    };

    private boolean focus(boolean want) {
        if (am == null) return true;
        if (want && !hasFocus) {
            int r;
            if (Build.VERSION.SDK_INT >= 26) {
                if (focusReq == null) focusReq = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                    .setAcceptsDelayedFocusGain(true)
                    .setWillPauseWhenDucked(true)          // Android ne baisse pas le son tout seul : l'appli met en pause
                    .setOnAudioFocusChangeListener(onFocus).build();
                r = am.requestAudioFocus(focusReq);
            } else r = am.requestAudioFocus(onFocus, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
            hasFocus = r == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
            // refusé ou différé (appel, GPS…) : on lit quand même plutôt que de rester muet sans rien dire
            return true;
        }
        if (!want && hasFocus) {
            if (Build.VERSION.SDK_INT >= 26 && focusReq != null) am.abandonAudioFocusRequest(focusReq);
            else am.abandonAudioFocus(onFocus);
            hasFocus = false;
        }
        return true;
    }

    // ------------------------------------------------------------------ commandes de la voiture
    class Cb extends MediaSession.Callback {
        // « Lire sur ma voiture » : les boutons de la voiture pilotent le lecteur du téléphone
        @Override public void onPlay() { if (ext) MainActivity.mediaCommand("play"); else play(); }
        @Override public void onPause() { pause(); }
        @Override public void onStop() { pause(); }
        @Override public void onSkipToNext() { if (ext) MainActivity.mediaCommand("next"); else chapter(1); }
        @Override public void onSkipToPrevious() { if (ext) MainActivity.mediaCommand("prev"); else chapter(-1); }
        @Override public void onSkipToQueueItem(long n) { if (bookId != null && load(bookId, (int) n, false)) { metadata(); if (playing) speak(); else play(); } }
        @Override public void onCustomAction(String a, Bundle extras) {
            if (ext) { MainActivity.mediaCommand(A_PREV_S.equals(a) ? "prev" : "next"); return; }
            if (A_PREV_S.equals(a)) step(-1); else if (A_NEXT_S.equals(a)) step(1);
        }
        @Override public void onPlayFromMediaId(String id, Bundle extras) {
            if ("help".equals(id)) { speakHelp(); return; }
            if (id == null || !id.startsWith("ch|")) return;
            String[] p = id.split("\\|");
            if (p.length != 3) return;
            try {
                if (load(p[1], Integer.parseInt(p[2]), false)) { pause(); play(); }
            } catch (NumberFormatException ignored) { }
        }
        /** « Lis <titre> sur MyCertif » : livre ou chapitre dont le titre contient les mots dits. */
        @Override public void onPlayFromSearch(String q, Bundle extras) {
            String want = q == null ? "" : q.toLowerCase(Locale.ROOT).trim();
            if (!want.isEmpty()) {
                JSONArray a = CarStore.books(AutoService.this);
                for (int k = 0; k < a.length(); k++) {
                    JSONObject b = a.optJSONObject(k);
                    JSONArray chs = b.optJSONArray("chapters");
                    if (chs == null || chs.length() == 0) continue;
                    if (b.optString("title").toLowerCase(Locale.ROOT).contains(want)) {
                        String last = pos.getString("last", "");
                        int n = last.startsWith(b.optString("id") + "|") ? Integer.parseInt(last.substring(last.indexOf('|') + 1)) : chs.optJSONObject(0).optInt("n");
                        if (load(b.optString("id"), n, false)) { pause(); play(); return; }
                    }
                    for (int j = 0; j < chs.length(); j++) if (chs.optJSONObject(j).optString("title").toLowerCase(Locale.ROOT).contains(want)) {
                        if (load(b.optString("id"), chs.optJSONObject(j).optInt("n"), false)) { pause(); play(); return; }
                    }
                }
            }
            play();
        }
    }

    @Override
    public void onDestroy() {
        if (running == this) running = null;
        playing = false;
        focus(false);
        Silence.hold(this, false);
        if (wake.isHeld()) wake.release();
        if (tts != null) tts.shutdown();
        session.setActive(false);
        session.release();
        stopForeground(true);
        super.onDestroy();
    }
}
