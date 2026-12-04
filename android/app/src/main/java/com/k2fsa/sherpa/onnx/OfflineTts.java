package com.k2fsa.sherpa.onnx;

/**
 * Synthèse vocale hors ligne de sherpa-onnx (voix Piper / VITS), réécrite en Java sans Kotlin.
 * Les méthodes natives ont les mêmes noms et signatures que l'API Kotlin 1.12.14 (libsherpa-onnx-jni.so),
 * chargée au préalable avec System.load depuis le dossier privé de l'appli.
 */
public final class OfflineTts {
    private long ptr;

    public OfflineTts(OfflineTtsConfig config) {
        ptr = newFromFile(config);
        if (ptr == 0) throw new IllegalStateException("sherpa-onnx: modèle illisible");
    }

    public int sampleRate() { return getSampleRate(ptr); }

    /** Échantillons (float, de -1 à 1) ; speed 1 = normal. */
    public float[] generate(String text, int sid, float speed) {
        Object[] r = generateImpl(ptr, text, sid, speed);
        return r == null || r.length == 0 ? new float[0] : (float[]) r[0];
    }

    public synchronized void release() { if (ptr != 0) { delete(ptr); ptr = 0; } }

    private native long newFromFile(OfflineTtsConfig config);
    private native void delete(long ptr);
    private native int getSampleRate(long ptr);
    private native Object[] generateImpl(long ptr, String text, int sid, float speed);
}
