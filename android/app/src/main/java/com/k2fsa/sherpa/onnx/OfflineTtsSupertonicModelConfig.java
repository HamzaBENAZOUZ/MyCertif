package com.k2fsa.sherpa.onnx;

/** Supertonic (sherpa-onnx 1.13.8) : fichiers du dossier du modèle. */
public final class OfflineTtsSupertonicModelConfig {
    String durationPredictor = "", textEncoder = "", vectorEstimator = "", vocoder = "", ttsJson = "", unicodeIndexer = "", voiceStyle = "";
    public OfflineTtsSupertonicModelConfig() { }
    public OfflineTtsSupertonicModelConfig(String dir) {
        durationPredictor = dir + "/duration_predictor.int8.onnx"; textEncoder = dir + "/text_encoder.int8.onnx";
        vectorEstimator = dir + "/vector_estimator.int8.onnx"; vocoder = dir + "/vocoder.int8.onnx";
        ttsJson = dir + "/tts.json"; unicodeIndexer = dir + "/unicode_indexer.bin"; voiceStyle = dir + "/voice.bin";
    }
}
