package com.k2fsa.sherpa.onnx;

public final class OfflineTtsMatchaModelConfig {
    String acousticModel = "", vocoder = "", lexicon = "", tokens = "", dataDir = "", dictDir = "";
    float noiseScale = 1.0f, lengthScale = 1.0f;
}
