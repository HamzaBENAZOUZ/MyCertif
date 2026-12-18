package com.k2fsa.sherpa.onnx;

public final class OfflineTtsPocketModelConfig {
    String lmFlow = "", lmMain = "", encoder = "", decoder = "", textConditioner = "", vocabJson = "", tokenScoresJson = "";
    int voiceEmbeddingCacheCapacity = 50;
}
