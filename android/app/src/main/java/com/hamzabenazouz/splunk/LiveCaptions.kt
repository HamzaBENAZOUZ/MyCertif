package com.hamzabenazouz.splunk

import android.content.Context
import android.content.Intent
import android.media.AudioFormat
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.ParcelFileDescriptor
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.util.Log
import androidx.media3.common.C
import androidx.media3.exoplayer.audio.TeeAudioProcessor
import java.io.OutputStream
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.TimeUnit

/**
 * Sous-titres générés pendant la lecture quand la vidéo n'en a aucun : le son joué par le lecteur (copié par un
 * TeeAudioProcessor) est ramené en PCM 16 kHz mono et donné à la reconnaissance vocale de l'appareil
 * (SpeechRecognizer « sur l'appareil », Android 13+, sans micro). Le texte reconnu s'affiche en direct.
 */
class LiveCaptions(private val ctx: Context, private val show: (String) -> Unit, private val fail: (String, Boolean) -> Unit) : TeeAudioProcessor.AudioBufferSink {

    companion object {
        private const val TAG = "MyCertifCaptions"
        private const val RATE = 16_000
        fun supported(ctx: Context) = Build.VERSION.SDK_INT >= 33 && SpeechRecognizer.isOnDeviceRecognitionAvailable(ctx)
    }

    @Volatile var active = false; private set
    private var lang = "fr"
    private val main = Handler(Looper.getMainLooper())
    private var rec: SpeechRecognizer? = null
    private var out: OutputStream? = null
    private var writer: Thread? = null
    private val q = ArrayBlockingQueue<ByteArray>(64)
    private var errors = 0
    private var shown = ""

    // format du son joué (fourni par le lecteur)
    @Volatile private var inRate = 0
    @Volatile private var inCh = 0
    @Volatile private var inEnc = C.ENCODING_INVALID
    private var pos = 0.0   // position fractionnaire pour le rééchantillonnage

    override fun flush(sampleRateHz: Int, channelCount: Int, encoding: Int) {
        inRate = sampleRateHz; inCh = channelCount; inEnc = encoding; pos = 0.0
    }

    /** Fil audio du lecteur : on convertit sans bloquer (morceau perdu si la file est pleine). */
    override fun handleBuffer(buffer: ByteBuffer) {
        if (!active || inRate <= 0 || inCh <= 0) return
        val b = buffer.duplicate().order(ByteOrder.LITTLE_ENDIAN)
        val bytesPerSample = when (inEnc) { C.ENCODING_PCM_16BIT -> 2; C.ENCODING_PCM_FLOAT -> 4; else -> return }
        val frames = b.remaining() / (bytesPerSample * inCh)
        if (frames <= 0) return
        val step = inRate.toDouble() / RATE
        val outFrames = ((frames - pos) / step).toInt().coerceAtLeast(0)
        val o = ByteArray(outFrames * 2)
        val base = b.position()
        var n = 0
        while (n < outFrames) {
            val f = (pos + n * step).toInt().coerceAtMost(frames - 1)
            var sum = 0f
            for (c in 0 until inCh) {
                val at = base + (f * inCh + c) * bytesPerSample
                sum += if (bytesPerSample == 2) b.getShort(at) / 32768f else b.getFloat(at)
            }
            val v = (sum / inCh * 32767f).toInt().coerceIn(-32768, 32767)
            o[n * 2] = (v and 0xff).toByte(); o[n * 2 + 1] = (v shr 8 and 0xff).toByte()
            n++
        }
        pos = pos + outFrames * step - frames
        if (pos < 0) pos = 0.0
        q.offer(o)
    }

    fun start(language: String) {
        if (active) return
        if (!supported(ctx)) { fail("La reconnaissance vocale sur l'appareil n'est pas disponible (Android 13 ou plus).", true); return }
        lang = language.substringBefore('-').lowercase().ifEmpty { "fr" }
        active = true; errors = 0
        if (Build.VERSION.SDK_INT >= 33) session()
    }

    fun stop() {
        active = false
        main.removeCallbacksAndMessages(null)
        closeSession()
        q.clear()
        if (shown.isNotEmpty()) { shown = ""; show("") }
    }

    private fun closeSession() {
        try { rec?.cancel() } catch (_: Throwable) { }
        try { rec?.destroy() } catch (_: Throwable) { }
        rec = null
        writer?.interrupt(); writer = null
        try { out?.close() } catch (_: Throwable) { }
        out = null
    }

    @androidx.annotation.RequiresApi(33)
    private fun session() {
        if (!active || Build.VERSION.SDK_INT < 33) return
        closeSession()
        val pipe = ParcelFileDescriptor.createPipe()
        val os = ParcelFileDescriptor.AutoCloseOutputStream(pipe[1]); out = os
        q.clear()
        writer = Thread {
            try {
                while (!Thread.currentThread().isInterrupted) {
                    val chunk = q.poll(500, TimeUnit.MILLISECONDS) ?: continue
                    os.write(chunk)
                }
            } catch (_: Throwable) { }
        }.apply { isDaemon = true; name = "captions-pipe"; start() }
        val r = SpeechRecognizer.createOnDeviceSpeechRecognizer(ctx); rec = r
        r.setRecognitionListener(object : RecognitionListener {
            override fun onReadyForSpeech(params: Bundle?) { }
            override fun onBeginningOfSpeech() { }
            override fun onRmsChanged(rmsdB: Float) { }
            override fun onBufferReceived(buffer: ByteArray?) { }
            override fun onEndOfSpeech() { }
            override fun onEvent(eventType: Int, params: Bundle?) { }
            override fun onPartialResults(partial: Bundle?) { text(partial) }
            override fun onResults(results: Bundle?) { text(results); restart(300) }
            override fun onSegmentResults(segmentResults: Bundle) { text(segmentResults); errors = 0 }
            override fun onEndOfSegmentedSession() { restart(300) }
            override fun onError(error: Int) {
                Log.w(TAG, "error $error")
                when (error) {
                    SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED, SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE -> {
                        try { r.triggerModelDownload(intent(null)) } catch (_: Throwable) { }
                        active = false; closeSession()
                        fail("Langue « $lang » pas encore installée pour la reconnaissance vocale : Android la télécharge, réessaie dans quelques minutes.", false)
                    }
                    SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> { active = false; closeSession(); fail("perm", false) }
                    else -> if (++errors > 6) { active = false; closeSession(); fail("La transcription s'est arrêtée (erreur $error).", false) } else restart(1500)
                }
            }
        })
        r.startListening(intent(pipe[0]))
    }

    @androidx.annotation.RequiresApi(33)
    private fun intent(src: ParcelFileDescriptor?) = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
        putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
        putExtra(RecognizerIntent.EXTRA_LANGUAGE, lang)
        putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
        if (src != null) {
            putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE, src)
            putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_CHANNEL_COUNT, 1)
            putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_ENCODING, AudioFormat.ENCODING_PCM_16BIT)
            putExtra(RecognizerIntent.EXTRA_AUDIO_SOURCE_SAMPLING_RATE, RATE)
            putExtra(RecognizerIntent.EXTRA_SEGMENTED_SESSION, RecognizerIntent.EXTRA_AUDIO_SOURCE)
        }
    }

    private fun restart(delay: Long) {
        if (!active) return
        main.removeCallbacksAndMessages(null)
        main.postDelayed({ if (Build.VERSION.SDK_INT >= 33) session() }, delay)
    }

    private fun text(b: Bundle?) {
        val s = b?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()
        if (s.isEmpty()) return
        // deux lignes au plus : on garde la fin
        val t = if (s.length > 110) "…" + s.takeLast(108).substringAfter(' ') else s
        shown = t
        main.post { if (active) show(t) }
    }
}
