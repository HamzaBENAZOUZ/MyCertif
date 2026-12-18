package com.k2fsa.sherpa.onnx;

/**
 * Synthèse vocale hors ligne de sherpa-onnx (voix Piper / VITS et Supertonic), réécrite en Java sans Kotlin.
 * Les méthodes natives ont les mêmes noms et signatures que l'API Kotlin 1.13.8 (libsherpa-onnx-jni.so),
 * chargée au préalable avec System.load (après libonnxruntime.so) depuis le dossier privé de l'appli.
 */
public final class OfflineTts {
    private long ptr;

    public OfflineTts(OfflineTtsConfig config) {
        ptr = newFromFile(config);
        if (ptr == 0) throw new IllegalStateException("sherpa-onnx: modèle illisible");
    }

    public int sampleRate() { return getSampleRate(ptr); }
    public int numSpeakers() { return getNumSpeakers(ptr); }

    /** Échantillons (float, de -1 à 1) ; speed 1 = normal. */
    public float[] generate(String text, int sid, float speed) {
        GeneratedAudio a = generateImpl(ptr, text, sid, speed);
        return a == null || a.samples == null ? new float[0] : a.samples;
    }

    /** Génération avec réglages (Supertonic : langue dans extra « lang », nombre d'étapes). */
    public float[] generate(String text, GenerationConfig config) {
        GeneratedAudio a = generateWithConfigImpl(ptr, text, config, null);
        return a == null || a.samples == null ? new float[0] : a.samples;
    }

    public synchronized void release() { if (ptr != 0) { delete(ptr); ptr = 0; } }

    private native long newFromFile(OfflineTtsConfig config);
    private native void delete(long ptr);
    private native int getSampleRate(long ptr);
    private native int getNumSpeakers(long ptr);
    private native GeneratedAudio generateImpl(long ptr, String text, int sid, float speed);
    private native GeneratedAudio generateWithConfigImpl(long ptr, String text, GenerationConfig config, Object callback);
}
