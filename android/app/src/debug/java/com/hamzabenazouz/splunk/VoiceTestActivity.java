package com.hamzabenazouz.splunk;

import android.app.Activity;
import android.os.Bundle;
import android.util.Log;

import java.io.DataOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.FileWriter;

/** Test sur émulateur (APK de débogage seulement) : téléchargements réels, chargement du moteur, synthèse en WAV. */
public class VoiceTestActivity extends Activity {
    private File out;
    private void log(String s) {
        Log.i("VOICETEST", s);
        try (FileWriter w = new FileWriter(new File(out, "log.txt"), true)) { w.write(s + "\n"); } catch (Exception ignored) { }
    }
    private void dl(String id, String lang) throws Exception {
        long t0 = System.currentTimeMillis();
        NeuralVoice.download(this, id, lang, new NeuralVoice.Progress() { @Override public void changed() { } });
        Thread.sleep(300);
        while (NeuralVoice.dlPart != null) Thread.sleep(500);
        log("download " + (id.isEmpty() ? "engine" : id) + " " + (System.currentTimeMillis() - t0) / 1000 + " s error=" + NeuralVoice.dlError);
    }
    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        out = new File(getFilesDir(), "voicetest"); out.mkdirs();
        for (File f : out.listFiles()) f.delete();
        new Thread(new Runnable() { @Override public void run() {
            try {
                log("abi " + NeuralVoice.abi());
                for (int i = 0; i < 60; i++) { try { java.net.InetAddress.getByName("github.com"); break; } catch (Exception e) { Thread.sleep(2000); } }
                // téléphone qui avait Siwis avec le moteur 1.12 (appli 4.13)
                File old = new File(NeuralVoice.dir(VoiceTestActivity.this), "engine"); old.mkdirs(); new FileOutputStream(new File(old, ".ok")).close();
                log("status before " + NeuralVoice.status(VoiceTestActivity.this).replaceAll(",\"voices\".*", ""));
                dl("", "fr");
                log("old engine dir after engine2: " + old.exists());
                dl("fr-siwis", "fr");
                dl("en-kristin", "en");
                dl("fr-tom", "fr");
                dl("fr-jessica", "fr");
                dl("st-f1", "fr");
                NeuralVoice.select(VoiceTestActivity.this, "en", "st-f3");
                log("en after select st-f3: use=" + NeuralVoice.use(VoiceTestActivity.this, "en") + " voice=" + NeuralVoice.selected(VoiceTestActivity.this, "en").id);
                log("status " + NeuralVoice.status(VoiceTestActivity.this));
                String fr = "Bonjour ! Je suis la voix qui va lire tes livres et tes questions. Retiens bien ceci : un bucket S3 est privé par défaut.";
                String en = "Hello! I am the voice that will read your books and questions. Remember this: an S3 bucket is private by default.";
                String[][] runs = { {"fr-siwis", "fr", fr}, {"en-kristin", "en", en}, {"fr-tom", "fr", fr}, {"fr-jessica", "fr", fr}, {"fr-pierre", "fr", fr},
                    {"st-f1", "fr", fr}, {"st-m2", "fr", fr}, {"st-f3", "en", en}, {"st-f1", "fr", fr} };
                for (String[] r : runs) {
                    try {
                        int[] sr = {0}; long t0 = System.currentTimeMillis();
                        float[] x = NeuralVoice.render(VoiceTestActivity.this, r[0], r[1], r[2], sr);
                        long ms = System.currentTimeMillis() - t0;
                        double secs = x.length / (double) Math.max(1, sr[0]);
                        log("render " + r[0] + " " + r[1] + " sr=" + sr[0] + " audio=" + String.format("%.1f", secs) + " s compute=" + ms + " ms rtf=" + String.format("%.2f", ms / 1000.0 / Math.max(0.01, secs)));
                        wav(new File(out, r[0] + "-" + r[1] + ".wav"), x, sr[0]);
                    } catch (Throwable e) { log("render " + r[0] + " FAILED " + e); }
                }
                // lecture réelle (AudioTrack) : la fin doit être signalée
                final boolean[] fin = {false, false};
                long t0 = System.currentTimeMillis();
                NeuralVoice.speak(VoiceTestActivity.this, "Première phrase lue par la voix naturelle. Deuxième phrase, pour vérifier l'enchaînement.", "fr", 1f,
                    new Runnable() { @Override public void run() { fin[0] = true; } }, new Runnable() { @Override public void run() { fin[1] = true; } });
                while (!fin[0] && !fin[1] && System.currentTimeMillis() - t0 < 90000) Thread.sleep(200);
                log("speak st-f1 done=" + fin[0] + " failed=" + fin[1] + " after " + (System.currentTimeMillis() - t0) + " ms loadError=" + NeuralVoice.loadError);
                NeuralVoice.removeModel(VoiceTestActivity.this, "fr-tom");
                log("after remove tom: " + NeuralVoice.installed(VoiceTestActivity.this, "fr-tom"));
            } catch (Throwable e) { log("FAILED " + e); }
            log("DONE");
        } }).start();
    }
    private static void wav(File f, float[] x, int sr) throws Exception {
        DataOutputStream o = new DataOutputStream(new FileOutputStream(f));
        int n = x.length * 2;
        o.writeBytes("RIFF"); o.writeInt(Integer.reverseBytes(36 + n)); o.writeBytes("WAVEfmt ");
        o.writeInt(Integer.reverseBytes(16)); o.writeShort(Short.reverseBytes((short) 1)); o.writeShort(Short.reverseBytes((short) 1));
        o.writeInt(Integer.reverseBytes(sr)); o.writeInt(Integer.reverseBytes(sr * 2)); o.writeShort(Short.reverseBytes((short) 2)); o.writeShort(Short.reverseBytes((short) 16));
        o.writeBytes("data"); o.writeInt(Integer.reverseBytes(n));
        for (float v : x) { int s = Math.round(Math.max(-1f, Math.min(1f, v)) * 32767); o.writeShort(Short.reverseBytes((short) s)); }
        o.close();
    }
}
