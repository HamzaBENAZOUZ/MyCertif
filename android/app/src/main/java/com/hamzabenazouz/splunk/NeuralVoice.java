package com.hamzabenazouz.splunk;

import android.content.Context;
import android.content.SharedPreferences;
import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;

import com.k2fsa.sherpa.onnx.OfflineTts;
import com.k2fsa.sherpa.onnx.OfflineTtsConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsModelConfig;
import com.k2fsa.sherpa.onnx.OfflineTtsVitsModelConfig;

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
import java.util.List;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipInputStream;

/**
 * Voix naturelles hors ligne (Piper, moteur sherpa-onnx) : téléchargées depuis la branche « voix » du dépôt
 * MyCertif dans le dossier privé de l'appli (files/voices), jamais dans l'APK.
 *  - engine/ : libsherpa-onnx-jni.so (selon le processeur), chargé par System.load ;
 *  - data/   : espeak-ng-data (prononciation) ;
 *  - fr/, en/ : model.onnx + tokens.txt.
 * Réglage par langue (SharedPreferences « voice ») : moteur « native » (voix du téléphone) ou « neural ».
 * Utilisé par MainActivity (lecture des livres, QCM, mode express) et par AutoService (Android Auto).
 */
final class NeuralVoice {
    static final String BASE = "https://github.com/HamzaBENAZOUZ/MyCertif/raw/voix/";
    private static final Handler MAIN = new Handler(Looper.getMainLooper());

    private NeuralVoice() { }

    // ------------------------------------------------------------------ fichiers et réglages
    static File dir(Context c) { return new File(c.getFilesDir(), "voices"); }
    private static SharedPreferences prefs(Context c) { return c.getSharedPreferences("voice", Context.MODE_PRIVATE); }

    static String abi() {
        for (String a : Build.SUPPORTED_ABIS) if ("arm64-v8a".equals(a) || "armeabi-v7a".equals(a)) return a;
        return null;
    }
    static boolean installed(Context c, String part) { return new File(dir(c), part + "/.ok").exists(); }
    static boolean ready(Context c, String lang) {
        return installed(c, "engine") && installed(c, "data") && installed(c, lang);
    }
    static String engine(Context c, String lang) { return prefs(c).getString("engine_" + lang, "native"); }
    static void setEngine(Context c, String lang, String eng) { prefs(c).edit().putString("engine_" + lang, "neural".equals(eng) ? "neural" : "native").apply(); }
    /** Voix naturelle à utiliser pour cette langue ? (choisie dans les Paramètres et installée) */
    static boolean use(Context c, String lang) { return "neural".equals(engine(c, lang)) && ready(c, lang) && loadError == null; }

    static volatile String loadError = null;
    static volatile String dlPart = null;   // téléchargement en cours : « fr », « en »…
    static volatile int dlPct = 0;
    static volatile String dlError = null;
    private static volatile boolean dlCancel = false;

    static String status(Context c) {
        try {
            JSONObject o = new JSONObject();
            o.put("abi", abi() == null ? "" : abi());
            o.put("engine", installed(c, "engine") && installed(c, "data"));
            for (String l : new String[]{"fr", "en"}) {
                JSONObject v = new JSONObject();
                v.put("installed", installed(c, l));
                v.put("use", engine(c, l));
                v.put("mb", sizeMb(new File(dir(c), l)));
                o.put(l, v);
            }
            o.put("busy", dlPart == null ? "" : dlPart);
            o.put("pct", dlPct);
            o.put("error", dlError == null ? (loadError == null ? "" : loadError) : dlError);
            return o.toString();
        } catch (Exception e) { return "{}"; }
    }
    private static long sizeMb(File f) {
        long n = 0; File[] k = f.listFiles();
        if (k != null) for (File x : k) n += x.isDirectory() ? sizeMb(x) * 1048576 : x.length();
        return Math.round(n / 1048576.0);
    }

    interface Progress { void changed(); }

    /** Télécharge la voix d'une langue (et, la première fois, le moteur et les données de prononciation). */
    static void download(final Context c, final String lang, final Progress p) {
        if (dlPart != null || !("fr".equals(lang) || "en".equals(lang))) return;
        dlPart = lang; dlPct = 0; dlError = null; dlCancel = false;
        p.changed();
        new Thread(new Runnable() { @Override public void run() {
            try {
                String a = abi();
                if (a == null) throw new Exception("abi");
                JSONObject m = new JSONObject(new String(fetch(BASE + "voices.json"), "UTF-8"));
                List<String[]> todo = new ArrayList<>();          // { partie, entrée du manifeste }
                if (!installed(c, "engine")) todo.add(new String[]{"engine", m.getJSONObject("engine").getJSONObject(a).toString()});
                if (!installed(c, "data")) todo.add(new String[]{"data", m.getJSONObject("data").toString()});
                if (!installed(c, lang)) todo.add(new String[]{lang, m.getJSONObject(lang).toString()});
                long total = 0, done = 0;
                for (String[] t : todo) total += new JSONObject(t[1]).optLong("size", 1);
                for (String[] t : todo) {
                    JSONObject e = new JSONObject(t[1]);
                    File zip = new File(c.getCacheDir(), "voice-" + t[0] + ".zip");
                    get(BASE + e.getString("file"), zip, done, Math.max(1, total), p);
                    if (!e.getString("sha256").equalsIgnoreCase(sha256(zip))) { zip.delete(); throw new Exception("sha256"); }
                    File out = new File(dir(c), t[0]);
                    rm(out); out.mkdirs();
                    unzip(zip, out);
                    zip.delete();
                    new FileOutputStream(new File(out, ".ok")).close();
                    done += e.optLong("size", 0);
                }
                loadError = null;
                setEngine(c, lang, "neural");           // voix téléchargée = voix utilisée
            } catch (Exception e) {
                dlError = dlCancel ? "cancel" : (e.getMessage() == null ? e.toString() : e.getMessage());
            } finally {
                dlPart = null; dlPct = 0;
                p.changed();
            }
        } }).start();
    }
    static void cancel() { dlCancel = true; }

    static void remove(Context c, String lang) {
        stop();
        synchronized (NeuralVoice.class) { OfflineTts t = engines[idx(lang)]; if (t != null) { t.release(); engines[idx(lang)] = null; } }
        rm(new File(dir(c), lang));
        setEngine(c, lang, "native");
        if (!installed(c, "fr") && !installed(c, "en")) { rm(new File(dir(c), "data")); /* le moteur chargé reste en mémoire */ }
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
        for (int hop = 0; hop < 5; hop++) {               // github.com → raw.githubusercontent.com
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
    private static void rm(File f) {
        File[] k = f.listFiles();
        if (k != null) for (File x : k) rm(x);
        f.delete();
    }

    // ------------------------------------------------------------------ synthèse et lecture
    private static boolean libLoaded = false;
    private static final OfflineTts[] engines = new OfflineTts[2];
    private static int idx(String lang) { return "fr".equals(lang) ? 0 : 1; }

    private static synchronized OfflineTts tts(Context c, String lang) {
        OfflineTts t = engines[idx(lang)];
        if (t != null) return t;
        if (!libLoaded) {
            System.load(new File(dir(c), "engine/libsherpa-onnx-jni.so").getAbsolutePath());
            libLoaded = true;
        }
        File v = new File(dir(c), lang);
        int threads = Math.max(1, Math.min(4, Runtime.getRuntime().availableProcessors() / 2));
        t = new OfflineTts(new OfflineTtsConfig(new OfflineTtsModelConfig(new OfflineTtsVitsModelConfig(
            new File(v, "model.onnx").getAbsolutePath(), new File(v, "tokens.txt").getAbsolutePath(),
            new File(dir(c), "data/espeak-ng-data").getAbsolutePath()), threads)));
        engines[idx(lang)] = t;
        return t;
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
        final int my = ++token;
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
        } }, 15000);
        // préparation des phrases
        new Thread(new Runnable() { @Override public void run() {
            try {
                OfflineTts t = tts(c, lang);
                sr[0] = t.sampleRate();
                for (String s : parts) {
                    if (my != token) return;
                    float[] x = t.generate(s, 0, Math.max(0.5f, Math.min(2.5f, rate)));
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
