package com.hamzabenazouz.splunk;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import com.k2fsa.sherpa.onnx.GenerationConfig;
import com.k2fsa.sherpa.onnx.OfflineTts;
import com.k2fsa.sherpa.onnx.OfflineTtsConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsSupertonicModelConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsVitsModelConfig;

import org.apache.commons.compress.archivers.tar.TarArchiveEntry;
import org.apache.commons.compress.archivers.tar.TarArchiveInputStream;
import org.apache.commons.compress.compressors.bzip2.BZip2CompressorInputStream;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Map;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Voix naturelles hors ligne (moteur sherpa-onnx 1.13.8), téléchargées dans le dossier privé de l'appli
 * (files/voices), jamais dans l'APK :
 *  - engine2/ : libonnxruntime.so + libsherpa-onnx-jni.so (selon le processeur), extraits de l'archive Android
 *    officielle de sherpa-onnx (GitHub k2-fsa/sherpa-onnx, v1.13.8), chargés par System.load ;
 *  - data/    : espeak-ng-data (prononciation des voix Piper), branche « voix » du dépôt MyCertif ;
 *  - un dossier par modèle : « fr » (Siwis) et « en » (Kristin) depuis la branche « voix », les autres
 *    voix Piper et Supertonic 3 depuis les archives officielles « tts-models » de sherpa-onnx.
 * Réglages (SharedPreferences « voice ») : par langue, moteur « native » (voix du téléphone) ou « neural »,
 * et voix naturelle choisie (voice_fr, voice_en). Supertonic 3 : 10 voix dans un seul modèle, en français et en anglais.
 * Utilisé par MainActivity (lecture des livres, QCM, mode express) et par AutoService (Android Auto).
 */
final class NeuralVoice {
    static final String BASE = "https://github.com/HamzaBENAZOUZ/MyCertif/raw/voix/";
    static final String SHERPA = "https://github.com/k2-fsa/sherpa-onnx/releases/download/";
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    private NeuralVoice() { }

    // ------------------------------------------------------------------ catalogue
    /** Fichier à télécharger : modèle de voix ou moteur. kind : piper, supertonic, engine. */
    static final class Model {
        final String name, kind, url, sha256; final long size; final boolean legacy;
        Model(String name, String kind, String url, long size, String sha256, boolean legacy) {
            this.name = name; this.kind = kind; this.url = url; this.size = size; this.sha256 = sha256; this.legacy = legacy;
        }
    }
    /** Une voix : modèle, numéro du locuteur dans le modèle, langue (« * » = français et anglais), volume. */
    static final class Voice {
        final String id, lang, model, g, nameFr, nameEn, acc; final int sid; final float gain;
        Voice(String id, String lang, String model, int sid, String g, String nameFr, String nameEn, String acc, float gain) {
            this.id = id; this.lang = lang; this.model = model; this.sid = sid; this.g = g; this.nameFr = nameFr; this.nameEn = nameEn; this.acc = acc; this.gain = gain;
        }
        boolean speaks(String l) { return "*".equals(lang) || lang.equals(l); }
    }
    private static Model tarModel(String name, String kind, String file, long size, String sha) {
        return new Model(name, kind, SHERPA + "tts-models/" + file, size, sha, false);
    }
    static final Model ENGINE = new Model("engine2", "engine", SHERPA + "v1.13.8/sherpa-onnx-v1.13.8-android.tar.bz2", 46093321L,
        "2ff63469a71cb6009aa2e3ed5f4a670f8abdcbe4bb9ffd23776afc792a6b4f44", false);
    static final Model[] MODELS = {
        new Model("fr", "piper", null, 0, null, true),            // Siwis : branche « voix » (voices.json)
        new Model("en", "piper", null, 0, null, true),            // Kristin : branche « voix »
        tarModel("supertonic", "supertonic", "sherpa-onnx-supertonic-3-tts-int8-2026-05-11.tar.bz2", 128774318L, "82fa96f91c4ef8abaae3a14a3f4153facf88bed821d1f7331cec2700f432c427"),
        tarModel("fr-tom", "piper", "vits-piper-fr_FR-tom-medium.tar.bz2", 67202955L, "3d8258ef8466b5d5f2cc46c06e1415d3d01c9cbaeed8b6d5b3d152073672472c"),
        tarModel("fr-upmc", "piper", "vits-piper-fr_FR-upmc-medium.tar.bz2", 80422639L, "e9830a331a16f6cc5ef3116a287065e015d3495c3f56b974889a266da7f89a7f"),
        tarModel("en-john", "piper", "vits-piper-en_US-john-medium.tar.bz2", 67249181L, "d90362cfa48e429d3096f644785184446145b6e38216f2eaf4c0601b8aad5a36"),
        tarModel("en-joe", "piper", "vits-piper-en_US-joe-medium.tar.bz2", 67169394L, "261b903a1fb2ce621e2b5b14233cd41223c3b9f9590f896c11daee4df22d9bd3"),
        tarModel("en-cori", "piper", "vits-piper-en_GB-cori-medium.tar.bz2", 67257412L, "49c9a5361bbdd95d7ca9687c4de11e5908481f65e7c7c368960df79949fdac2b"),
        tarModel("en-north", "piper", "vits-piper-en_GB-northern_english_male-medium.tar.bz2", 67210490L, "2bb2c1e709f58c11f17c693b3b38f500e110e7f54f2651774ec48b8d41f12c55"),
    };
    static final Voice[] VOICES = {
        new Voice("st-f1", "*", "supertonic", 0, "f", "Camille", "Emma", "", 1f),
        new Voice("st-f2", "*", "supertonic", 1, "f", "Léa", "Olivia", "", 1f),
        new Voice("st-f3", "*", "supertonic", 2, "f", "Claire", "Grace", "", 1f),
        new Voice("st-f4", "*", "supertonic", 3, "f", "Manon", "Lily", "", 1f),
        new Voice("st-f5", "*", "supertonic", 4, "f", "Sophie", "Sarah", "", 1f),
        new Voice("st-m1", "*", "supertonic", 5, "m", "Hugo", "Jack", "", 1f),
        new Voice("st-m2", "*", "supertonic", 6, "m", "Louis", "Oliver", "", 1f),
        new Voice("st-m3", "*", "supertonic", 7, "m", "Paul", "Henry", "", 1f),
        new Voice("st-m4", "*", "supertonic", 8, "m", "Antoine", "James", "", 1f),
        new Voice("st-m5", "*", "supertonic", 9, "m", "Marc", "Daniel", "", 1f),
        new Voice("fr-siwis", "fr", "fr", 0, "f", "Siwis", "Siwis", "FR", 1f),
        new Voice("fr-tom", "fr", "fr-tom", 0, "m", "Tom", "Tom", "FR", 2.4f),
        new Voice("fr-jessica", "fr", "fr-upmc", 0, "f", "Jessica", "Jessica", "FR", 1f),
        new Voice("fr-pierre", "fr", "fr-upmc", 1, "m", "Pierre", "Pierre", "FR", 1f),
        new Voice("en-kristin", "en", "en", 0, "f", "Kristin", "Kristin", "US", 1f),
        new Voice("en-john", "en", "en-john", 0, "m", "John", "John", "US", 1.6f),
        new Voice("en-joe", "en", "en-joe", 0, "m", "Joe", "Joe", "US", 1.3f),
        new Voice("en-cori", "en", "en-cori", 0, "f", "Cori", "Cori", "GB", 1.3f),
        new Voice("en-north", "en", "en-north", 0, "m", "Northern", "Northern", "GB", 0.8f),
    };
    static Model model(String name) { for (Model m : MODELS) if (m.name.equals(name)) return m; return null; }
    static Voice voice(String id) { for (Voice v : VOICES) if (v.id.equals(id)) return v; return null; }

    // ------------------------------------------------------------------ fichiers et réglages
    static File dir(Context c) { return new File(c.getFilesDir(), "voices"); }
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("voice", Context.MODE_PRIVATE); }

    static String abi() {
        for (String a : Build.SUPPORTED_ABIS)
            if ("arm64-v8a".equals(a) || "armeabi-v7a".equals(a) || "x86_64".equals(a) || "x86".equals(a)) return a;
        return null;
    }
    static boolean installed(Context c, String part) { return new File(dir(c), part + "/.ok").exists(); }
    /** Voix naturelle choisie pour une langue (Siwis / Kristin par défaut). */
    static Voice selected(Context c, String lang) {
        Voice v = voice(prefs(c).getString("voice_" + lang, ""));
        if (v == null || !v.speaks(lang)) v = voice("fr".equals(lang) ? "fr-siwis" : "en-kristin");
        return v;
    }
    static boolean voiceReady(Context c, Voice v) {
        Model m = model(v.model);
        return installed(c, ENGINE.name) && installed(c, v.model) && (m == null || !"piper".equals(m.kind) || installed(c, "data"));
    }
    static boolean ready(Context c, String lang) { return voiceReady(c, selected(c, lang)); }
    static String engine(Context c, String lang) { return prefs(c).getString("engine_" + lang, "native"); }
    static void setEngine(Context c, String lang, String eng) { prefs(c).edit().putString("engine_" + lang, "neural".equals(eng) ? "neural" : "native").apply(); }
    /** Choisit la voix naturelle d'une langue ; si elle est installée, elle devient la voix utilisée. */
    static void select(Context c, String lang, String id) {
        Voice v = voice(id);
        if (v == null || !v.speaks(lang)) return;
        prefs(c).edit().putString("voice_" + lang, id).apply();
        loadError = null;
        if (voiceReady(c, v)) setEngine(c, lang, "neural");
    }
    /** Supertonic : étapes de calcul par phrase (5 rapide, 8 équilibré, 12 meilleure qualité). */
    static int steps(Context c) { int n = prefs(c).getInt("st_steps", 8); return n == 5 || n == 12 ? n : 8; }
    static void setSteps(Context c, int n) { prefs(c).edit().putInt("st_steps", n == 5 || n == 12 ? n : 8).apply(); }
    /** Voix naturelle à utiliser pour cette langue ? (choisie dans les Paramètres et installée) */
    static boolean use(Context c, String lang) { return "neural".equals(engine(c, lang)) && ready(c, lang) && loadError == null; }

    static volatile String loadError = null;
    static volatile String dlPart = null;   // modèle en cours de téléchargement : « supertonic », « fr-tom »…
    static volatile String dlVoice = null;
    static volatile String dlStep = null;   // partie en cours : engine2, data ou le modèle
    static volatile int dlPct = 0;
    static volatile String dlError = null;
    private static volatile boolean dlCancel = false;

    static String status(Context c) {
        try {
            JSONObject o = new JSONObject();
            o.put("v", 2);
            o.put("abi", abi() == null ? "" : abi());
            o.put("engine", installed(c, ENGINE.name));
            o.put("oldEngine", !installed(c, ENGINE.name) && installed(c, "engine"));
            o.put("engineMb", Math.round(ENGINE.size / 1048576.0));
            o.put("data", installed(c, "data"));
            o.put("steps", steps(c));
            for (String l : new String[]{"fr", "en"}) {
                Voice s = selected(c, l);
                JSONObject v = new JSONObject();
                v.put("installed", voiceReady(c, s));
                v.put("use", engine(c, l));
                v.put("voice", s.id);
                v.put("mb", sizeMb(new File(dir(c), s.model)));
                o.put(l, v);
            }
            JSONObject ms = new JSONObject();
            for (Model m : MODELS) {
                JSONObject x = new JSONObject();
                x.put("installed", installed(c, m.name));
                x.put("kind", m.kind);
                x.put("mb", installed(c, m.name) ? sizeMb(new File(dir(c), m.name)) : (m.legacy ? 56 : Math.round(m.size / 1048576.0)));
                ms.put(m.name, x);
            }
            o.put("models", ms);
            org.json.JSONArray vs = new org.json.JSONArray();
            for (Voice v : VOICES) {
                JSONObject x = new JSONObject();
                x.put("id", v.id); x.put("lang", v.lang); x.put("model", v.model); x.put("g", v.g);
                x.put("fr", v.nameFr); x.put("en", v.nameEn); x.put("acc", v.acc);
                vs.put(x);
            }
            o.put("voices", vs);
            o.put("busy", dlPart == null ? "" : dlPart);
            o.put("busyVoice", dlVoice == null ? "" : dlVoice);
            o.put("step", dlStep == null ? "" : dlStep);
            o.put("pct", dlPct);
            o.put("error", dlError == null ? (loadError == null ? "" : loadError) : dlError);
            return o.toString();
        } catch (Exception e) { return "{}"; }
    }
    private static long sizeMb(File f) { return Math.round(sizeB(f) / 1048576.0); }
    private static long sizeB(File f) {
        long n = 0; File[] k = f.listFiles();
        if (k != null) for (File x : k) n += x.isDirectory() ? sizeB(x) : x.length();
        return n;
    }

    interface Progress { void changed(); }

    /** Ancien appel (une voix par langue) : télécharge la voix choisie pour la langue. */
    static void download(final Context c, final String lang, final Progress p) {
        if (!("fr".equals(lang) || "en".equals(lang))) return;
        download(c, selected(c, lang).id, lang, p);
    }

    /**
     * Télécharge une voix pour une langue : le moteur (la première fois ou s'il date d'avant 4.14), les données
     * de prononciation pour une voix Piper, puis le modèle. À la fin, la voix devient celle de la langue.
     * voiceId vide : seulement le moteur.
     */
    static void download(final Context c, final String voiceId, final String lang, final Progress p) {
        final Voice v = voiceId == null || voiceId.isEmpty() ? null : voice(voiceId);
        if (dlPart != null || (v == null && voiceId != null && !voiceId.isEmpty())) return;
        dlPart = v == null ? ENGINE.name : v.model; dlVoice = v == null ? "" : v.id; dlStep = null;
        dlPct = 0; dlError = null; dlCancel = false;
        p.changed();
        new Thread(new Runnable() { @Override public void run() {
            try {
                String a = abi();
                if (a == null) throw new Exception("abi");
                Model m = v == null ? null : model(v.model);
                List<Model> todo = new ArrayList<>();
                List<JSONObject> legacy = new ArrayList<>();          // entrées de voices.json (branche « voix »)
                if (!installed(c, ENGINE.name)) todo.add(ENGINE);
                boolean needData = m != null && "piper".equals(m.kind) && !installed(c, "data");
                boolean needLegacy = m != null && m.legacy && !installed(c, m.name);
                JSONObject man = null;
                if (needData || needLegacy) man = new JSONObject(new String(fetch(BASE + "voices.json"), "UTF-8"));
                if (needData) { todo.add(new Model("data", "zip", BASE + man.getJSONObject("data").getString("file"), man.getJSONObject("data").optLong("size", 1), man.getJSONObject("data").getString("sha256"), true)); }
                if (needLegacy) { JSONObject e = man.getJSONObject(m.name); todo.add(new Model(m.name, "zip", BASE + e.getString("file"), e.optLong("size", 1), e.getString("sha256"), true)); }
                else if (m != null && !installed(c, m.name)) todo.add(m);
                long total = 0, done = 0;
                for (Model t : todo) total += Math.max(1, t.size);
                for (Model t : todo) {
                    dlStep = t.name; p.changed();
                    boolean tar = t.url.endsWith(".tar.bz2");
                    File arc = new File(c.getCacheDir(), "voice-" + t.name + (tar ? ".tar.bz2" : ".zip"));
                    get(t.url, arc, done, Math.max(1, total), p);
                    if (!t.sha256.equalsIgnoreCase(sha256(arc))) { arc.delete(); throw new Exception("sha256"); }
                    File out = new File(dir(c), t.name);
                    rm(out); out.mkdirs();
                    if (!tar) unzip(arc, out);
                    else if ("engine".equals(t.kind)) untarEngine(arc, out, a);
                    else untarModel(arc, out, t.kind);
                    arc.delete();
                    new FileOutputStream(new File(out, ".ok")).close();
                    done += t.size;
                    if ("engine".equals(t.kind)) rm(new File(dir(c), "engine"));    // moteur 1.12 d'avant la 4.14
                }
                loadError = null;
                if (v != null) {                                   // voix téléchargée = voix utilisée
                    String l = v.speaks(lang) ? lang : v.lang;
                    prefs(c).edit().putString("voice_" + l, v.id).apply();
                    setEngine(c, l, "neural");
                }
            } catch (Exception e) {
                dlError = dlCancel ? "cancel" : (e.getMessage() == null ? e.toString() : e.getMessage());
            } finally {
                dlPart = null; dlVoice = null; dlStep = null; dlPct = 0;
                p.changed();
            }
        } }).start();
    }
    static void cancel() { dlCancel = true; }

    /** Ancien appel : supprime le modèle de la voix choisie pour la langue. */
    static void remove(Context c, String lang) { removeModel(c, selected(c, lang).model); }

    /** Supprime un modèle (toutes ses voix) ; les langues qui l'utilisaient repassent à la voix du téléphone. */
    static void removeModel(Context c, String name) {
        if (model(name) == null) return;
        stop();
        synchronized (GEN) { OfflineTts t = engines.remove(name); if (t != null) t.release(); }
        rm(new File(dir(c), name));
        for (String l : new String[]{"fr", "en"}) if (selected(c, l).model.equals(name)) setEngine(c, l, "native");
        boolean piper = false;
        for (Model m : MODELS) if ("piper".equals(m.kind) && installed(c, m.name)) piper = true;
        if (!piper) rm(new File(dir(c), "data"));           // le moteur chargé reste en mémoire
    }

    private static byte[] fetch(String u) throws Exception {
        HttpURLConnection h = open(u);
        InputStream in = h.getInputStream();
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        byte[] buf = new byte[16384]; int n;
        while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
        in.close(); h.disconnect();
        return b.toByteArray();
    }
    private static void get(String u, File f, long before, long total, Progress p) throws Exception {
        HttpURLConnection h = open(u);
        InputStream in = new BufferedInputStream(h.getInputStream());
        OutputStream out = new FileOutputStream(f);
        byte[] buf = new byte[65536]; int n; long got = 0; int last = -1;
        try {
            while ((n = in.read(buf)) > 0) {
                if (dlCancel) throw new Exception("cancel");
                out.write(buf, 0, n); got += n;
                int pct = (int) ((before + got) * 100 / total);
                if (pct != last) { last = pct; dlPct = Math.min(99, pct); p.changed(); }
            }
        } finally { out.close(); in.close(); h.disconnect(); }
    }
    private static HttpURLConnection open(String u) throws Exception {
        for (int hop = 0; hop < 5; hop++) {               // github.com → objects/raw.githubusercontent.com
            HttpURLConnection h = (HttpURLConnection) new URL(u).openConnection();
            h.setConnectTimeout(15000); h.setReadTimeout(30000);
            h.setInstanceFollowRedirects(false); h.setUseCaches(false);
            int code = h.getResponseCode();
            if (code / 100 == 3) {
                String loc = h.getHeaderField("Location"); h.disconnect();
                if (loc == null) break;
                u = new URL(new URL(u), loc).toString();
                if (!u.startsWith("https://")) break;
                continue;
            }
            if (code != 200) { h.disconnect(); throw new Exception("HTTP " + code); }
            return h;
        }
        throw new Exception("redirect");
    }
    private static String sha256(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        InputStream in = new FileInputStream(f);
        byte[] buf = new byte[65536]; int n;
        while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        in.close();
        StringBuilder sb = new StringBuilder();
        for (byte x : md.digest()) sb.append(String.format("%02x", x));
        return sb.toString();
    }
    private static void unzip(File zip, File out) throws Exception {
        String root = out.getCanonicalPath() + File.separator;
        ZipInputStream z = new ZipInputStream(new BufferedInputStream(new FileInputStream(zip)));
        ZipEntry e; byte[] buf = new byte[65536];
        while ((e = z.getNextEntry()) != null) {
            File f = new File(out, e.getName());
            if (!f.getCanonicalPath().startsWith(root)) throw new Exception("zip");
            if (e.isDirectory()) { f.mkdirs(); continue; }
            f.getParentFile().mkdirs();
            OutputStream o = new FileOutputStream(f); int n;
            while ((n = z.read(buf)) > 0) o.write(buf, 0, n);
            o.close();
        }
        z.close();
    }
    private interface TarPick { String name(String path); }    // nom du fichier à garder, ou null
    private static void untar(File arc, File out, TarPick pick) throws Exception {
        TarArchiveInputStream t = new TarArchiveInputStream(new BZip2CompressorInputStream(new BufferedInputStream(new FileInputStream(arc), 1 << 16)));
        TarArchiveEntry e; byte[] buf = new byte[65536];
        try {
            while ((e = t.getNextEntry()) != null) {
                if (dlCancel) throw new Exception("cancel");
                if (!e.isFile()) continue;
                String n = pick.name(e.getName());
                if (n == null || n.contains("/") || n.contains("..")) continue;
                OutputStream o = new FileOutputStream(new File(out, n)); int k;
                while ((k = t.read(buf)) > 0) o.write(buf, 0, k);
                o.close();
            }
        } finally { t.close(); }
    }
    /** Archive Android de sherpa-onnx : garde les deux bibliothèques du processeur du téléphone. */
    private static void untarEngine(File arc, File out, final String abi) throws Exception {
        untar(arc, out, new TarPick() { @Override public String name(String p) {
            String q = p.startsWith("./") ? p.substring(2) : p;
            if (q.equals("jniLibs/" + abi + "/libonnxruntime.so")) return "libonnxruntime.so";
            if (q.equals("jniLibs/" + abi + "/libsherpa-onnx-jni.so")) return "libsherpa-onnx-jni.so";
            return null;
        } });
        if (!new File(out, "libsherpa-onnx-jni.so").exists() || !new File(out, "libonnxruntime.so").exists()) throw new Exception("abi " + abi);
    }
    /** Archive d'un modèle : fichiers du premier dossier (Piper : le .onnx devient model.onnx ; pas d'espeak-ng-data). */
    private static void untarModel(File arc, File out, final String kind) throws Exception {
        untar(arc, out, new TarPick() { @Override public String name(String p) {
            String[] s = p.split("/");
            if (s.length != 2) return null;                   // dossier/fichier seulement
            String f = s[1];
            if ("piper".equals(kind)) {
                if (f.endsWith(".onnx")) return "model.onnx";
                return "tokens.txt".equals(f) || "MODEL_CARD".equals(f) ? f : null;
            }
            return f.endsWith(".onnx") || f.endsWith(".json") || f.endsWith(".bin") || "LICENSE".equals(f) ? f : null;
        } });
        if ("piper".equals(kind) && !new File(out, "model.onnx").exists()) throw new Exception("model.onnx");
        if ("supertonic".equals(kind) && !new File(out, "voice.bin").exists()) throw new Exception("voice.bin");
    }
    private static void rm(File f) {
        File[] k = f.listFiles();
        if (k != null) for (File x : k) rm(x);
        f.delete();
    }

    // ------------------------------------------------------------------ synthèse et lecture
    private static boolean libLoaded = false;
    private static final Map<String, OfflineTts> engines = new java.util.concurrent.ConcurrentHashMap<>();   // modèle chargé → moteur
    /** Un seul calcul à la fois : un moteur n'est jamais libéré pendant qu'une phrase se prépare. */
    private static final Object GEN = new Object();

    /** Moteur de la voix (chargé une fois ; les modèles plus choisis par aucune langue sont libérés). */
    private static OfflineTts tts(Context c, Voice v) { synchronized (GEN) {
        OfflineTts t = engines.get(v.model);
        if (t != null) return t;
        if (!libLoaded) {
            File e = new File(dir(c), ENGINE.name);
            System.load(new File(e, "libonnxruntime.so").getAbsolutePath());
            System.load(new File(e, "libsherpa-onnx-jni.so").getAbsolutePath());
            libLoaded = true;
        }
        String keepFr = selected(c, "fr").model, keepEn = selected(c, "en").model;
        for (Iterator<Map.Entry<String, OfflineTts>> it = engines.entrySet().iterator(); it.hasNext(); ) {
            Map.Entry<String, OfflineTts> x = it.next();
            if (!x.getKey().equals(keepFr) && !x.getKey().equals(keepEn)) { x.getValue().release(); it.remove(); }
        }
        File d = new File(dir(c), v.model);
        int threads = Math.max(1, Math.min(4, Runtime.getRuntime().availableProcessors() / 2));
        Model m = model(v.model);
        if (m != null && "supertonic".equals(m.kind))
            t = new OfflineTts(new OfflineTtsConfig(new OfflineTtsModelConfig(new OfflineTtsSupertonicModelConfig(d.getAbsolutePath()), threads)));
        else
            t = new OfflineTts(new OfflineTtsConfig(new OfflineTtsModelConfig(new OfflineTtsVitsModelConfig(
                new File(d, "model.onnx").getAbsolutePath(), new File(d, "tokens.txt").getAbsolutePath(),
                new File(dir(c), "data/espeak-ng-data").getAbsolutePath()), threads)));
        engines.put(v.model, t);
        return t;
    } }

    /** Une phrase en échantillons, au volume de la voix (Supertonic : langue du texte). */
    private static float[] synth(OfflineTts t, Voice v, String lang, String s, float rate, int steps) {
        float sp = Math.max(0.5f, Math.min(2.5f, rate));
        float[] x;
        if ("supertonic".equals(v.model)) {
            Map<String, String> ex = new HashMap<>();
            ex.put("lang", "fr".equals(lang) ? "fr" : "en");
            x = t.generate(s, new GenerationConfig(v.sid, sp, steps, ex));
        } else x = t.generate(s, v.sid, sp);
        if (v.gain != 1f) for (int i = 0; i < x.length; i++) { float y = x[i] * v.gain; x[i] = y > 1f ? 1f : y < -1f ? -1f : y; }
        return x;
    }

    /** Texte entier en échantillons, sans le lire (tests) ; out[0] reçoit la fréquence d'échantillonnage. */
    static float[] render(Context c, String voiceId, String lang, String text, int[] out) {
        Voice v = voice(voiceId);
        synchronized (GEN) { OfflineTts t = tts(c, v); out[0] = t.sampleRate(); return synth(t, v, lang, text, 1f, steps(c)); }
    }

    /** Petite phrase lue tout de suite (bouton « Essayer » d'une voix installée, même non choisie). */
    static void trySpeak(final Context c, final String voiceId, final String lang, final String text, final float rate) {
        final Voice v = voice(voiceId);
        if (v == null || !voiceReady(c, v)) return;
        speakWith(c, v, text, lang, rate, new Runnable() { @Override public void run() { } }, new Runnable() { @Override public void run() { } });
    }

    private static volatile int token = 0;
    private static AudioTrack track = null;
    private static int trackRate = 0;
    private static final Object TRACK = new Object();

    /** Arrête la lecture en cours (la phrase en préparation est abandonnée). */
    static void stop() {
        token++;
        synchronized (TRACK) { if (track != null) { try { track.pause(); track.flush(); } catch (Exception ignored) { } } }
    }

    /**
     * Lit un texte avec la voix naturelle : découpé en phrases, la suivante est préparée pendant que la
     * précédente est lue. done est appelé sur le fil principal à la fin (pas si stop() l'a interrompue) ;
     * failed si le moteur ne peut pas se charger (on repasse alors à la voix du téléphone).
     */
    static void speak(final Context c, final String text, final String lang, final float rate, final Runnable done, final Runnable failed) {
        speakWith(c, selected(c, lang), text, lang, rate, done, failed);
    }

    private static void speakWith(final Context c, final Voice v, final String text, final String lang, final float rate, final Runnable done, final Runnable failed) {
        final int my = ++token;
        final boolean cold = !engines.containsKey(v.model);
        final int steps = steps(c);
        synchronized (TRACK) { if (track != null) { try { track.pause(); track.flush(); } catch (Exception ignored) { } } }
        final List<String> parts = sentences(text);
        final LinkedBlockingQueue<float[]> q = new LinkedBlockingQueue<>(3);
        final float[] END = new float[0];
        final int[] sr = {0};
        final boolean[] sounded = {false};
        // garde-fou : moteur bloqué (chargement ou synthèse qui ne rend jamais la main) → voix du téléphone, plus de silence
        MAIN.postDelayed(new Runnable() { @Override public void run() {
            if (my != token || sounded[0]) return;
            loadError = "la voix naturelle ne répond pas";
            token++;
            failed.run();
        } }, cold ? ("supertonic".equals(v.model) ? 45000 : 25000) : 15000);   // premier chargement du modèle : plus long
        // préparation des phrases
        new Thread(new Runnable() { @Override public void run() {
            try {
                synchronized (GEN) { sr[0] = tts(c, v).sampleRate(); }
                for (String s : parts) {
                    if (my != token) return;
                    float[] x;
                    synchronized (GEN) { if (my != token) return; x = synth(tts(c, v), v, lang, s, rate, steps); }   // toujours le moteur en place
                    if (my != token) return;
                    q.put(x);
                }
                q.put(END);
            } catch (Throwable e) {
                loadError = e.getMessage() == null ? e.toString() : e.getMessage();
                if (my == token) MAIN.post(failed);
                try { q.put(END); } catch (InterruptedException ignored) { }
            }
        } }, "voice-gen").start();
        // lecture
        new Thread(new Runnable() { @Override public void run() {
            long frames = 0, base = 0; AudioTrack at = null;
            try {
                while (my == token) {
                    float[] x = q.poll(200, java.util.concurrent.TimeUnit.MILLISECONDS);
                    if (x == null) continue;
                    if (x == END) break;
                    if (x.length == 0) continue;
                    at = track(sr[0]);
                    if (frames == 0) { sounded[0] = true; at.pause(); at.flush(); at.play(); base = at.getPlaybackHeadPosition() & 0xffffffffL; }
                    int off = 0;
                    while (off < x.length && my == token) {
                        int n = at.write(x, off, Math.min(4096, x.length - off), AudioTrack.WRITE_BLOCKING);
                        if (n <= 0) break;
                        off += n;
                    }
                    frames += x.length;
                }
                if (at != null && my == token) {
                    // attendre la fin réelle du son
                    long t0 = System.currentTimeMillis(), max = frames * 1000L / Math.max(1, sr[0]) + 3000;
                    while (my == token && (at.getPlaybackHeadPosition() & 0xffffffffL) - base < frames && System.currentTimeMillis() - t0 < max) Thread.sleep(40);
                }
            } catch (Throwable ignored) { }
            if (my == token && loadError == null) MAIN.post(done);
        } }, "voice-play").start();
    }

    private static AudioTrack track(int rate) {
        synchronized (TRACK) {
            if (track != null && trackRate == rate) return track;
            if (track != null) { try { track.release(); } catch (Exception ignored) { } }
            int min = AudioTrack.getMinBufferSize(rate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_FLOAT);
            track = new AudioTrack.Builder()
                .setAudioAttributes(new AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)                 // comme la voix du téléphone : passe par le Bluetooth de la voiture
                    .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                .setAudioFormat(new AudioFormat.Builder().setSampleRate(rate)
                    .setEncoding(AudioFormat.ENCODING_PCM_FLOAT).setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                .setBufferSizeInBytes(Math.max(min * 2, rate * 4 / 2))       // environ une demi-seconde
                .setTransferMode(AudioTrack.MODE_STREAM).build();
            trackRate = rate;
            // la tête de lecture repart de zéro à chaque nouveau texte
            return track;
        }
    }

    private static final Pattern SENT = Pattern.compile("[^.!?…;:]+(?:[.!?…;:]+[\"»”)\\]]*\\s*|$)");
    /** Découpe en phrases (au plus ~300 caractères chacune) pour que la voix démarre vite. */
    static List<String> sentences(String text) {
        List<String> out = new ArrayList<>();
        Matcher m = SENT.matcher(text == null ? "" : text);
        StringBuilder cur = new StringBuilder();
        while (m.find()) {
            String s = m.group();
            if (s.trim().isEmpty()) continue;
            if (cur.length() > 0 && cur.length() + s.length() > 300) { out.add(cur.toString().trim()); cur.setLength(0); }
            cur.append(s);
            if (cur.length() > 60) { out.add(cur.toString().trim()); cur.setLength(0); }
        }
        if (cur.toString().trim().length() > 0) out.add(cur.toString().trim());
        return out;
    }
}
