package com.hamzabenazouz.splunk;

import android.content.Context;
import android.os.Build;
import android.os.CancellationSignal;

import org.json.JSONArray;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executor;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

/**
 * Traduction anglais → français pour l'onglet Books (la WebView n'a pas la Translator API de Chrome).
 *  1. sur le téléphone, si Android le propose (Android 12+, service de traduction du système, ex. Pixel) ;
 *  2. sinon en ligne (service de traduction de Google, sans compte ni clé) : le texte du chapitre est envoyé à Google.
 * Rien n'est enregistré : la page garde la traduction en mémoire le temps de la session.
 */
final class Translate {
    private final Context ctx;
    private final Executor bg = Executors.newFixedThreadPool(2);
    private Object device = null;          // android.view.translation.Translator (API 31+), créé une fois
    private boolean deviceTried = false;
    /** Moteur utilisé pour la dernière traduction : "device" ou "online". */
    volatile String last = "";

    Translate(Context c) { ctx = c.getApplicationContext(); }

    /** Traduit une liste de textes ; rend la liste traduite (même ordre) ou lève une exception. */
    List<String> run(List<String> texts) throws Exception {
        if (Build.VERSION.SDK_INT >= 31) {
            try { List<String> r = onDevice(texts); if (r != null) { last = "device"; return r; } } catch (Exception ignored) { }
        }
        List<String> r = online(texts);
        last = "online";
        return r;
    }


    // ------------------------------------------------------------ sur l'appareil (Android 12+)
    @android.annotation.TargetApi(31)
    private synchronized android.view.translation.Translator deviceTranslator() throws Exception {
        if (deviceTried) return (android.view.translation.Translator) device;
        deviceTried = true;
        android.view.translation.TranslationManager tm = ctx.getSystemService(android.view.translation.TranslationManager.class);
        if (tm == null) return null;
        int F = android.view.translation.TranslationSpec.DATA_FORMAT_TEXT;
        boolean ok = false;
        for (android.view.translation.TranslationCapability c : tm.getOnDeviceTranslationCapabilities(F, F)) {
            if ("en".equals(c.getSourceSpec().getLocale().getLanguage()) && "fr".equals(c.getTargetSpec().getLocale().getLanguage())
                && c.getState() != android.view.translation.TranslationCapability.STATE_NOT_AVAILABLE) { ok = true; break; }
        }
        if (!ok) return null;
        android.view.translation.TranslationContext tc = new android.view.translation.TranslationContext.Builder(
            new android.view.translation.TranslationSpec(android.icu.util.ULocale.ENGLISH, F),
            new android.view.translation.TranslationSpec(android.icu.util.ULocale.FRENCH, F)).build();
        final android.view.translation.Translator[] out = { null };
        final CountDownLatch done = new CountDownLatch(1);
        tm.createOnDeviceTranslator(tc, bg, new java.util.function.Consumer<android.view.translation.Translator>() {
            @Override public void accept(android.view.translation.Translator t) { out[0] = t; done.countDown(); } });
        done.await(20, TimeUnit.SECONDS);
        device = out[0];
        return out[0];
    }

    @android.annotation.TargetApi(31)
    private List<String> onDevice(List<String> texts) throws Exception {
        android.view.translation.Translator t = deviceTranslator();
        if (t == null) return null;
        List<android.view.translation.TranslationRequestValue> vals = new ArrayList<>();
        for (String s : texts) vals.add(android.view.translation.TranslationRequestValue.forText(s));
        android.view.translation.TranslationRequest req = new android.view.translation.TranslationRequest.Builder()
            .setTranslationRequestValues(vals).build();
        final android.view.translation.TranslationResponse[] resp = { null };
        final CountDownLatch done = new CountDownLatch(1);
        t.translate(req, new CancellationSignal(), bg, new java.util.function.Consumer<android.view.translation.TranslationResponse>() {
            @Override public void accept(android.view.translation.TranslationResponse r) { resp[0] = r; if (r.isFinalResponse()) done.countDown(); } });
        done.await(120, TimeUnit.SECONDS);
        if (resp[0] == null
            || resp[0].getTranslationStatus() != android.view.translation.TranslationResponse.TRANSLATION_STATUS_SUCCESS) return null;
        android.util.SparseArray<android.view.translation.TranslationResponseValue> rv = resp[0].getTranslationResponseValues();
        List<String> out = new ArrayList<>();
        for (int i = 0; i < texts.size(); i++) {
            android.view.translation.TranslationResponseValue v = rv.get(i);
            CharSequence cs = v == null ? null : v.getText();
            if (cs == null) return null;
            out.add(cs.toString());
        }
        return out;
    }

    // ------------------------------------------------------------ en ligne
    /** Taille d'une requête : gros paquets (une ligne par texte) pour faire peu d'appels et ne pas être limité par Google. */
    private static final int CHUNK = 4500;

    private List<String> online(List<String> texts) throws Exception {
        List<String> out = new ArrayList<>();
        int i = 0;
        while (i < texts.size()) {
            List<String> pack = new ArrayList<>();
            int len = 0;
            while (i < texts.size() && (pack.isEmpty() || len + texts.get(i).length() + 1 < CHUNK)) {
                String s = texts.get(i++).replace('\n', ' ').replace('\r', ' ').trim();
                pack.add(s); len += s.length() + 1;
            }
            out.addAll(pack(pack));
            if (i < texts.size()) Thread.sleep(400);                 // petite pause entre deux appels
        }
        return out;
    }

    /** Un paquet : la réponse est réalignée ligne par ligne grâce au texte source renvoyé avec chaque morceau ;
     *  si l'alignement échoue malgré tout, le paquet est coupé en deux (jamais texte par texte). */
    private List<String> pack(List<String> pack) throws Exception {
        if (pack.size() == 1) {
            List<String> one = new ArrayList<>();
            String s = pack.get(0);
            if (s.isEmpty()) { one.add(""); return one; }
            String t = s.length() > CHUNK ? s : join(align(google(s), 1), " ");
            if (s.length() > CHUNK) {                            // texte très long : par phrases
                StringBuilder b = new StringBuilder();
                for (String part : s.split("(?<=[.!?])\\s+")) { if (b.length() > 0) b.append(' '); b.append(join(align(google(part), 1), " ")); }
                t = b.toString();
            }
            one.add(t.trim()); return one;
        }
        List<String> r = align(google(join(pack, "\n")), pack.size());
        if (r != null) return r;
        int h = pack.size() / 2;
        List<String> a = new ArrayList<>(pack(pack.subList(0, h)));
        a.addAll(pack(pack.subList(h, pack.size())));
        return a;
    }

    private static String join(List<String> l, String sep) {
        if (l == null) return "";
        StringBuilder b = new StringBuilder();
        for (int k = 0; k < l.size(); k++) { if (k > 0) b.append(sep); b.append(l.get(k)); }
        return b.toString();
    }

    /** Réponse : [[["traduction","source",…],…],…]. Chaque morceau est rangé dans la ligne de sa source
     *  (on compte les retours à la ligne de la source). null si le nombre de lignes ne correspond pas. */
    static List<String> align(String json, int n) throws Exception {
        JSONArray parts = new JSONArray(json).getJSONArray(0);
        StringBuilder[] lines = new StringBuilder[n];
        for (int k = 0; k < n; k++) lines[k] = new StringBuilder();
        int line = 0;
        for (int k = 0; k < parts.length(); k++) {
            JSONArray p = parts.optJSONArray(k);
            if (p == null || p.isNull(0)) continue;
            String tr = p.optString(0, ""), src = p.isNull(1) ? "" : p.optString(1, "");
            if (line < n) {
                String t = tr.replace('\n', ' ').trim();
                if (!t.isEmpty()) { if (lines[line].length() > 0) lines[line].append(' '); lines[line].append(t); }
            }
            for (int c = 0; c < src.length(); c++) if (src.charAt(c) == '\n') line++;
        }
        if (line != n - 1) return null;
        List<String> out = new ArrayList<>();
        for (StringBuilder b : lines) out.add(b.toString());
        return out;
    }

    /** Appel au service de traduction. Limite de débit (429) : nouvelle tentative après une attente de plus en plus longue. */
    private static String google(String text) throws Exception {
        long[] waits = { 3000, 8000, 20000, 45000 };
        Exception last = null;
        for (int attempt = 0; attempt <= waits.length; attempt++) {
            HttpURLConnection c = (HttpURLConnection) new URL("https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=fr&dt=t").openConnection();
            try {
                c.setConnectTimeout(15000); c.setReadTimeout(30000);
                c.setRequestMethod("POST"); c.setDoOutput(true);
                c.setRequestProperty("Content-Type", "application/x-www-form-urlencoded;charset=UTF-8");
                byte[] body = ("q=" + URLEncoder.encode(text, "UTF-8")).getBytes("UTF-8");
                OutputStream os = c.getOutputStream(); os.write(body); os.close();
                int code = c.getResponseCode();
                if (code == 429 || code >= 500) {
                    last = new Exception("HTTP " + code);
                    if (attempt < waits.length) Thread.sleep(waits[attempt]);
                    continue;
                }
                if (code != 200) throw new Exception("HTTP " + code);
                InputStream in = c.getInputStream();
                ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] buf = new byte[8192]; int n;
                while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
                in.close();
                return b.toString("UTF-8");
            } catch (java.io.IOException e) {
                last = e; if (attempt < waits.length) Thread.sleep(waits[Math.min(attempt, 1)]);
            } finally { c.disconnect(); }
        }
        throw last != null ? last : new Exception("traduction indisponible");
    }

    // ------------------------------------------------------------ chapitres traduits gardés dans l'appli
    /** files/translations/<clé>.json : textes déjà traduits d'un chapitre (repris même après une coupure). */
    private java.io.File file(String key) {
        if (key == null || !key.matches("[A-Za-z0-9._|-]{1,160}")) return null;
        java.io.File d = new java.io.File(ctx.getFilesDir(), "translations");
        if (!d.isDirectory()) d.mkdirs();
        return new java.io.File(d, key.replace('|', '_') + ".json");
    }
    String load(String key) { java.io.File f = file(key); return f == null ? null : CarStore.read(f); }
    boolean save(String key, String json) { java.io.File f = file(key); return f != null && CarStore.write(f, json); }
    void clear(String prefix) {
        java.io.File d = new java.io.File(ctx.getFilesDir(), "translations");
        java.io.File[] fs = d.listFiles(); if (fs == null || prefix == null || prefix.isEmpty()) return;
        String p = prefix.replace('|', '_');
        for (java.io.File f : fs) if (f.getName().startsWith(p)) f.delete();
    }

    // ------------------------------------------------------------ traducteur hors ligne (modèle Bergamot EN→FR)
    /** Modèle de traduction de Mozilla (Firefox Translations), téléchargé une fois puis gardé dans files/models/enfr.
     *  Le moteur (WebAssembly, vendor/bergamot) tourne dans la page ; l'appli lui sert les fichiers du modèle. */
    static final String MODEL_URL = "https://storage.googleapis.com/bergamot-models-sandbox/0.3.3/enfr/";
    static final String[][] MODEL = {
        { "model", "model.enfr.intgemm.alphas.bin", "17140961", "0678019c4d74c8c81d2de17e3e58d3aba5f5eb48f5595d9240c17f69d30461de" },
        { "lex", "lex.50.50.enfr.s2t.bin", "7886500", "38fb44bad1fd5f1e6bfdcf15cc8baa09d61aad2a4f9c587914e24e7b5c25c32c" },
        { "vocab", "vocab.fren.spm", "831382", "4c84b95b62c930f0791466d73eb996841eef474c96d0c2f0e6c6d80640f2005a" },
    };
    private volatile boolean downloading = false;

    java.io.File modelDir() { java.io.File d = new java.io.File(ctx.getFilesDir(), "models/enfr"); if (!d.isDirectory()) d.mkdirs(); return d; }

    String modelState() {
        if (downloading) return "downloading";
        for (String[] m : MODEL) { java.io.File f = new java.io.File(modelDir(), m[1]); if (!f.isFile() || f.length() != Long.parseLong(m[2])) return "missing"; }
        return "ready";
    }

    /** registry.json au format attendu par bergamot-translator (fichiers servis par l'appli sous __models/). */
    String registry() {
        try {
            org.json.JSONObject files = new org.json.JSONObject();
            for (String[] m : MODEL) files.put(m[0], new org.json.JSONObject().put("name", "__models/enfr/" + m[1]).put("size", Long.parseLong(m[2])).put("expectedSha256Hash", m[3]));
            return new org.json.JSONObject().put("enfr", files).toString();
        } catch (Exception e) { return "{}"; }
    }

    java.io.File modelFile(String name) {
        for (String[] m : MODEL) if (m[1].equals(name)) return new java.io.File(modelDir(), m[1]);
        return null;
    }

    interface Progress { void at(int pct, String err); }

    /** Télécharge le modèle (≈ 26 Mo, une seule fois), vérifie l'empreinte SHA-256 de chaque fichier. */
    void downloadModel(final Progress cb) {
        if (downloading) return;
        downloading = true;
        new Thread(new Runnable() { @Override public void run() {
            try {
                long total = 0, done = 0;
                for (String[] m : MODEL) total += Long.parseLong(m[2]);
                for (String[] m : MODEL) {
                    java.io.File f = new java.io.File(modelDir(), m[1]);
                    long size = Long.parseLong(m[2]);
                    if (f.isFile() && f.length() == size) { done += size; continue; }
                    java.io.File tmp = new java.io.File(f.getPath() + ".part");
                    HttpURLConnection c = (HttpURLConnection) new URL(MODEL_URL + m[1]).openConnection();
                    c.setConnectTimeout(20000); c.setReadTimeout(60000);
                    if (c.getResponseCode() != 200) throw new Exception("HTTP " + c.getResponseCode());
                    java.security.MessageDigest sha = java.security.MessageDigest.getInstance("SHA-256");
                    InputStream in = c.getInputStream();
                    java.io.FileOutputStream o = new java.io.FileOutputStream(tmp);
                    byte[] buf = new byte[65536]; int n; long got = 0; int lastPct = -1;
                    while ((n = in.read(buf)) > 0) {
                        o.write(buf, 0, n); sha.update(buf, 0, n); got += n;
                        int pct = (int) ((done + got) * 100 / total);
                        if (pct != lastPct && pct < 100) { lastPct = pct; cb.at(pct, null); }
                    }
                    o.close(); in.close(); c.disconnect();
                    StringBuilder hex = new StringBuilder();
                    for (byte x : sha.digest()) hex.append(String.format("%02x", x));
                    if (!hex.toString().equals(m[3])) { tmp.delete(); throw new Exception("fichier du modèle abîmé (" + m[1] + ")"); }
                    if (!tmp.renameTo(f)) throw new Exception("écriture impossible");
                    done += size;
                }
                downloading = false;
                cb.at(100, null);
            } catch (Exception e) {
                downloading = false;
                cb.at(-1, e.getMessage() == null ? e.toString() : e.getMessage());
            }
        } }).start();
    }
}
