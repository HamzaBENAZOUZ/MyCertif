package com.k2fsa.sherpa.onnx;

/** Mêmes champs que la classe Kotlin de sherpa-onnx 1.12.14 : la bibliothèque native les lit par leur nom (JNI). */
public final class OfflineTtsVitsModelConfig {
    String model = "", lexicon = "", tokens = "", dataDir = "", dictDir = "";
    float noiseScale = 0.667f, noiseScaleW = 0.8f, lengthScale = 1.0f;
    public OfflineTtsVitsModelConfig(String model, String tokens, String dataDir) { this.model = model; this.tokens = tokens; this.dataDir = dataDir; }
    public OfflineTtsVitsModelConfig() { }
}
