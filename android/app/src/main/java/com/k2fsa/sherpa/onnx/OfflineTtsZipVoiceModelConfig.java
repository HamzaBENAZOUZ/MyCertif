package com.k2fsa.sherpa.onnx;

public final class OfflineTtsZipVoiceModelConfig {
    String tokens = "", encoder = "", decoder = "", vocoder = "", dataDir = "", lexicon = "";
    float featScale = 0.1f, tShift = 0.5f, targetRms = 0.1f, guidanceScale = 1.0f;
}
