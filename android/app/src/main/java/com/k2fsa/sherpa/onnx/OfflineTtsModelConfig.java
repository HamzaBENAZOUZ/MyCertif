package com.k2fsa.sherpa.onnx;

/** Mêmes champs que la classe Kotlin de sherpa-onnx 1.13.8 : la bibliothèque native les lit par leur nom (JNI). */
public final class OfflineTtsModelConfig {
    OfflineTtsVitsModelConfig vits = new OfflineTtsVitsModelConfig();
    OfflineTtsMatchaModelConfig matcha = new OfflineTtsMatchaModelConfig();
    OfflineTtsKokoroModelConfig kokoro = new OfflineTtsKokoroModelConfig();
    OfflineTtsZipVoiceModelConfig zipvoice = new OfflineTtsZipVoiceModelConfig();
    OfflineTtsKittenModelConfig kitten = new OfflineTtsKittenModelConfig();
    OfflineTtsPocketModelConfig pocket = new OfflineTtsPocketModelConfig();
    OfflineTtsSupertonicModelConfig supertonic = new OfflineTtsSupertonicModelConfig();
    int numThreads = 2;
    boolean debug = false;
    String provider = "cpu";
    public OfflineTtsModelConfig(OfflineTtsVitsModelConfig vits, int numThreads) { this.vits = vits; this.numThreads = numThreads; }
    public OfflineTtsModelConfig(OfflineTtsSupertonicModelConfig supertonic, int numThreads) { this.supertonic = supertonic; this.numThreads = numThreads; }
}
