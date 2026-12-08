package com.hamzabenazouz.splunk

import android.util.Log
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.IOException
import java.time.Duration

/**
 * Sous-titres YouTube récupérés et vérifiés avant usage (lecteur intégré et téléchargement hors ligne) :
 * une réponse vide ou sans texte daté est refusée, avec un nouvel essai au format WebVTT.
 */
object SubFetch {
    private const val UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:128.0) Gecko/20100101 Firefox/128.0"
    private val http: OkHttpClient by lazy {
        OkHttpClient.Builder().connectTimeout(Duration.ofSeconds(8)).readTimeout(Duration.ofSeconds(12))
            .retryOnConnectionFailure(true).build()
    }

    /** Texte du fichier de sous-titres et son type MIME, ou null s'il est vide ou illisible. */
    fun text(url: String, mime: String?): Pair<String, String>? {
        val tries = mutableListOf(url to mime)
        if (url.contains("fmt=")) tries += url.replace(Regex("fmt=[^&]*"), "fmt=vtt") to "text/vtt"
        for ((u, m) in tries) {
            try {
                http.newCall(Request.Builder().url(u).header("User-Agent", UA).header("Referer", "https://www.youtube.com/").build()).execute().use { r ->
                    if (r.code !in 200..299) throw IOException("HTTP ${r.code}")
                    val body = r.body.string()
                    if (body.length >= 60 && (body.contains("<p") || body.contains("-->") || body.contains("<text")))
                        return body to (m ?: if (body.startsWith("WEBVTT")) "text/vtt" else "application/ttml+xml")
                    Log.w("MyCertifSubs", "empty subtitle (${body.length} chars)")
                }
            } catch (e: IOException) { Log.w("MyCertifSubs", "subtitle: $e") }
        }
        return null
    }
}
