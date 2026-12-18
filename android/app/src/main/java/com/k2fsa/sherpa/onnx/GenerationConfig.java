package com.k2fsa.sherpa.onnx;

import java.util.Map;

/** Mêmes champs que la classe Kotlin GenerationConfig de sherpa-onnx 1.13.8 (lus par leur nom, JNI). */
public final class GenerationConfig {
    float silenceScale = 0.2f;
    float speed = 1.0f;
    int sid = 0;
    float[] referenceAudio = null;
    int referenceSampleRate = 0;
    String referenceText = null;
    int numSteps = 5;
    Map<String, String> extra = null;
    public GenerationConfig(int sid, float speed, int numSteps, Map<String, String> extra) {
        this.sid = sid; this.speed = speed; this.numSteps = numSteps; this.extra = extra;
    }
}
