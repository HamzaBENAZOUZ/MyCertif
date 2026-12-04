package com.k2fsa.sherpa.onnx;

public final class OfflineTtsModelConfig {
    OfflineTtsVitsModelConfig vits = new OfflineTtsVitsModelConfig();
    OfflineTtsMatchaModelConfig matcha = new OfflineTtsMatchaModelConfig();
    OfflineTtsKokoroModelConfig kokoro = new OfflineTtsKokoroModelConfig();
    OfflineTtsKittenModelConfig kitten = new OfflineTtsKittenModelConfig();
    int numThreads = 2;
    boolean debug = false;
    String provider = "cpu";
    public OfflineTtsModelConfig(OfflineTtsVitsModelConfig vits, int numThreads) { this.vits = vits; this.numThreads = numThreads; }
}
