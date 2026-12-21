package com.hamzabenazouz.splunk

import android.content.ContentValues
import android.content.Context
import android.media.MediaCodec
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMuxer
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import org.json.JSONObject
import java.io.File
import java.nio.ByteBuffer
import java.util.concurrent.ConcurrentHashMap

/**
 * HB : « télécharger la vidéo complète sur la tablette pour être lue même avec un autre lecteur, avec les sous-titres ».
 * La copie hors ligne (video.* + une ou plusieurs voix audio*.m4a + sous_titres) est assemblée sur l'appareil, sans réseau :
 * un seul fichier vidéo (image + toutes les voix, MediaMuxer) et, à côté, un .srt par langue, au même nom :
 * Téléchargements/MyCertif/<titre> [<id>].mp4 et <titre> [<id>].<langue>.srt. VLC les associe tout seul.
 */
object FullExport {
    class Job { @Volatile var s = "run"; @Volatile var p = 0; @Volatile var msg = ""; @Volatile var name = "" }
    val jobs = ConcurrentHashMap<String, Job>()
    const val FOLDER = "MyCertif"

    /** {"s":"none|run|ok|err","p":0-100,"f":"nom du fichier","m":"message"} */
    fun state(id: String): String {
        val j = jobs[id] ?: return "{\"s\":\"none\"}"
        return JSONObject().put("s", j.s).put("p", j.p).put("f", j.name).put("m", j.msg).put("dir", "Download/$FOLDER").toString()
    }

    fun start(ctx: Context, id: String) {
        if (!VideoActivity.validId(id)) return
        if (jobs[id]?.s == "run") return
        val job = Job(); jobs[id] = job
        val app = ctx.applicationContext
        Thread({
            try { run(app, id, job); job.p = 100; job.s = "ok" }
            catch (e: Throwable) { android.util.Log.w("MyCertifExport", "export $id", e); job.msg = e.message ?: e.javaClass.simpleName; job.s = "err" }
        }, "export-$id").start()
    }

    fun safeName(title: String, id: String): String {
        val t = title.replace(Regex("""[\\/:*?"<>|\u0000-\u001f]"""), " ").replace(Regex("\\s+"), " ").trim().take(90).trim('.', ' ')
        return (if (t.isEmpty()) "Video" else t) + " [" + id + "]"
    }

    private fun run(ctx: Context, id: String, job: Job) {
        val m = OfflineVideos.meta(ctx, id) ?: throw IllegalStateException("vidéo pas téléchargée sur cet appareil")
        val dir = OfflineVideos.dir(ctx, id)
        val base = safeName(m.optString("title"), id)
        val inputs = mutableListOf<Pair<File, String>>()   // fichier, langue (voix)
        File(dir, m.optString("video")).takeIf { m.optString("video").isNotEmpty() && it.isFile }?.let { inputs += it to "" }
            ?: throw IllegalStateException("image de la vidéo absente")
        val a = m.optJSONArray("audios")
        if (a != null && a.length() > 0) for (i in 0 until a.length()) {
            val o = a.getJSONObject(i); val f = File(dir, o.optString("f"))
            if (o.optString("f").isNotEmpty() && f.isFile) inputs += f to o.optString("lang")
        } else File(dir, m.optString("audio")).takeIf { m.optString("audio").isNotEmpty() && it.isFile }?.let { inputs += it to (m.optString("spoken")) }

        // pistes : une vidéo + chaque voix (toutes en MP4 si possible, sinon toutes en WebM)
        val ex = inputs.map { (f, lang) -> MediaExtractor().apply { setDataSource(f.path) } to lang }
        try {
            val tracks = mutableListOf<Triple<MediaExtractor, Int, MediaFormat>>()
            for ((e, lang) in ex) {
                val want = if (tracks.isEmpty()) "video/" else "audio/"
                val ti = (0 until e.trackCount).firstOrNull { e.getTrackFormat(it).getString(MediaFormat.KEY_MIME)?.startsWith(want) == true } ?: continue
                val fmt = e.getTrackFormat(ti)
                if (lang.isNotEmpty()) fmt.setString(MediaFormat.KEY_LANGUAGE, try { java.util.Locale(lang.substringBefore('-')).isO3Language.ifEmpty { lang } } catch (_: Exception) { lang })
                e.selectTrack(ti); tracks += Triple(e, ti, fmt)
            }
            if (tracks.isEmpty()) throw IllegalStateException("aucune piste lisible")
            val mimes = tracks.map { it.third.getString(MediaFormat.KEY_MIME).orEmpty() }
            val mp4ok = setOf("video/avc", "video/hevc", "video/mp4v-es", "video/3gpp", "video/av01", "audio/mp4a-latm", "audio/3gpp", "audio/amr-wb")
            val webmok = setOf("video/x-vnd.on2.vp8", "video/x-vnd.on2.vp9", "audio/opus", "audio/vorbis")
            val (fmtOut, ext, mime) = when {
                mimes.all { it in mp4ok } -> Triple(MediaMuxer.OutputFormat.MUXER_OUTPUT_MPEG_4, "mp4", "video/mp4")
                mimes.all { it in webmok } -> Triple(MediaMuxer.OutputFormat.MUXER_OUTPUT_WEBM, "webm", "video/webm")
                else -> throw IllegalStateException("formats incompatibles dans un seul fichier (" + mimes.joinToString() + ")")
            }
            val durUs = tracks.maxOf { if (it.third.containsKey(MediaFormat.KEY_DURATION)) it.third.getLong(MediaFormat.KEY_DURATION) else 0L }
                .takeIf { it > 0 } ?: (m.optLong("duration") * 1_000_000L)

            // sous-titres .srt à côté (les auto « déroulants » en blocs de deux lignes)
            val subs = m.optJSONArray("subs")
            val srts = mutableListOf<Pair<String, String>>()
            val seen = HashSet<String>()
            for (i in 0 until (subs?.length() ?: 0)) {
                val s = subs!!.getJSONObject(i); val f = File(dir, s.optString("f"))
                if (!f.isFile) continue
                val txt = try { SubPager.srt(f.readText()) } catch (_: Throwable) { null } ?: continue
                var code = s.optString("code").ifEmpty { "und" }.replace(Regex("[^A-Za-z0-9-]"), "")
                if (s.optBoolean("auto") && !seen.add(code)) code += ".auto"
                seen += code
                if (s.optString("name").contains("tradu", true) || s.optString("name").contains("transl", true)) code += ".traduit"
                srts += code to txt
            }

            job.name = "$base.$ext"
            Out(ctx, job.name, mime).useOut { out ->
                val mux = MediaMuxer(out.fd, fmtOut)
                val idx = tracks.map { mux.addTrack(it.third) }
                mux.start()
                val cap = tracks.maxOf { if (it.third.containsKey(MediaFormat.KEY_MAX_INPUT_SIZE)) it.third.getInteger(MediaFormat.KEY_MAX_INPUT_SIZE) else 0 }.coerceAtLeast(4 shl 20)
                val buf = ByteBuffer.allocateDirect(cap)
                val info = MediaCodec.BufferInfo()
                val done = BooleanArray(tracks.size)
                // échantillons écrits dans l'ordre du temps, piste par piste entrelacées
                while (true) {
                    var k = -1; var best = Long.MAX_VALUE
                    for (n in tracks.indices) if (!done[n]) {
                        val t = tracks[n].first.sampleTime
                        if (t < 0) done[n] = true else if (t < best) { best = t; k = n }
                    }
                    if (k < 0) break
                    val e = tracks[k].first
                    buf.clear()
                    val size = e.readSampleData(buf, 0)
                    if (size < 0) { done[k] = true; continue }
                    info.set(0, size, e.sampleTime, if (e.sampleFlags and MediaExtractor.SAMPLE_FLAG_SYNC != 0) MediaCodec.BUFFER_FLAG_KEY_FRAME else 0)
                    mux.writeSampleData(idx[k], buf, info)
                    e.advance()
                    if (durUs > 0) job.p = (best * 97 / durUs).toInt().coerceIn(0, 97)
                }
                mux.stop(); mux.release()
            }
            for ((code, txt) in srts) Out(ctx, "$base.$code.srt", "application/x-subrip").useOut { it.write(txt.toByteArray()) }
        } finally { ex.forEach { it.first.release() } }
    }

    /** Petit fichier texte (cours exporté en .md) dans Téléchargements/MyCertif ; renvoie son chemin affichable. */
    fun saveText(ctx: Context, name: String, mime: String, text: String): String {
        val safe = name.replace(Regex("[\\\\/:*?\"<>|]+"), " ").trim().ifEmpty { "MyCertif.md" }.take(180)
        Out(ctx, safe, mime).useOut { it.write(text.toByteArray(Charsets.UTF_8)) }
        return "Download/$FOLDER/$safe"
    }

    /** Fichier de Téléchargements/MyCertif : MediaStore (Android 10+), sinon le dossier public directement. Remplace un ancien du même nom. */
    private class Out(ctx: Context, name: String, mime: String) : AutoCloseable {
        private val resolver = ctx.contentResolver
        private var uri: android.net.Uri? = null
        private var pfd: android.os.ParcelFileDescriptor? = null
        val fd: java.io.FileDescriptor

        init {
            if (Build.VERSION.SDK_INT >= 29) {
                val col = MediaStore.Downloads.EXTERNAL_CONTENT_URI
                val rel = Environment.DIRECTORY_DOWNLOADS + "/" + FOLDER + "/"
                try {
                    resolver.query(col, arrayOf(MediaStore.MediaColumns._ID), MediaStore.MediaColumns.DISPLAY_NAME + "=? AND " + MediaStore.MediaColumns.RELATIVE_PATH + "=?", arrayOf(name, rel), null)?.use { c ->
                        while (c.moveToNext()) try { resolver.delete(android.content.ContentUris.withAppendedId(col, c.getLong(0)), null, null) } catch (_: Exception) { }
                    }
                } catch (_: Exception) { }
                val v = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, name); put(MediaStore.MediaColumns.MIME_TYPE, mime)
                    put(MediaStore.MediaColumns.RELATIVE_PATH, rel); put(MediaStore.MediaColumns.IS_PENDING, 1)
                }
                uri = resolver.insert(col, v) ?: throw IllegalStateException("Téléchargements inaccessible")
                pfd = resolver.openFileDescriptor(uri!!, "rw") ?: throw IllegalStateException("écriture impossible")
            } else {
                val d = File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS), FOLDER).apply { mkdirs() }
                val f = File(d, name).apply { delete() }
                pfd = android.os.ParcelFileDescriptor.open(f, android.os.ParcelFileDescriptor.MODE_CREATE or android.os.ParcelFileDescriptor.MODE_READ_WRITE or android.os.ParcelFileDescriptor.MODE_TRUNCATE)
            }
            fd = pfd!!.fileDescriptor
        }

        fun write(b: ByteArray) { java.io.FileOutputStream(fd).write(b) }
        override fun close() {
            try { pfd?.close() } catch (_: Exception) { }
            uri?.let { u -> resolver.update(u, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null) }
        }
        /** Échec : fichier à moitié écrit retiré. */
        fun abort() { try { pfd?.close() } catch (_: Exception) { }; uri?.let { try { resolver.delete(it, null, null) } catch (_: Exception) { } } }
    }

    private inline fun <T> Out.useOut(block: (Out) -> T): T {
        try { val r = block(this); close(); return r } catch (e: Throwable) { abort(); throw e }
    }
}
