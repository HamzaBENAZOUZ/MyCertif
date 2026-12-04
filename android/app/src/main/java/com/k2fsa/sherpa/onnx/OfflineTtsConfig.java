package com.k2fsa.sherpa.onnx;

public final class OfflineTtsConfig {
    OfflineTtsModelConfig model;
    String ruleFsts = "", ruleFars = "";
    int maxNumSentences = 1;
    float silenceScale = 0.2f;
    public OfflineTtsConfig(OfflineTtsModelConfig model) { this.model = model; }
}
