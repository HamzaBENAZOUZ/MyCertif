package com.hamzabenazouz.splunk

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.util.concurrent.ConcurrentHashMap

/**
 * Vidéos téléchargées pour la lecture hors ligne (VideoDownloadService) : un dossier par vidéo dans le stockage
 * propre à l'appli (Android/data/<appli>/files/offline/<id>/, effacé à la désinstallation), avec
 * video.*, audio.*, sous-titres sub_<n>.*, miniature thumb.jpg et meta.json écrit en dernier (= téléchargement fini).
 */
object OfflineVideos {
    /** État d'un téléchargement en cours ou en attente (mémoire du processus). */
    class Job(@Volatile var status: String = "queued", @Volatile var pct: Int = 0, @Volatile var msg: String = "") {
        @Volatile var cancelled = false
    }

    val jobs = ConcurrentHashMap<String, Job>()

    fun root(ctx: Context): File = File(ctx.getExternalFilesDir(null) ?: ctx.filesDir, "offline")
    fun dir(ctx: Context, id: String): File = File(root(ctx), id)

    fun meta(ctx: Context, id: String): JSONObject? {
        if (!VideoActivity.validId(id)) return null
        val f = File(dir(ctx, id), "meta.json")
        if (!f.isFile) return null
        return try { JSONObject(f.readText()) } catch (e: Exception) { null }
    }

    fun isDone(ctx: Context, id: String) = meta(ctx, id) != null

    fun size(d: File): Long = d.listFiles()?.sumOf { if (it.isFile) it.length() else 0L } ?: 0L

    /** {"s":"none|queued|dl|done|err","p":0-100,"mb":12.3,"m":"message"} */
    fun state(ctx: Context, id: String): String {
        val o = JSONObject()
        val j = jobs[id]
        val m = meta(ctx, id)
        when {
            j != null && j.status != "err" -> { o.put("s", j.status); o.put("p", j.pct) }
            m != null -> { o.put("s", "done"); o.put("mb", Math.round(size(dir(ctx, id)) / 104857.6) / 10.0); o.put("subs", m.optJSONArray("subs")?.length() ?: 0) }
            j != null -> { o.put("s", "err"); o.put("m", j.msg) }
            else -> o.put("s", "none")
        }
        return o.toString()
    }

    /** Identifiants des vidéos complètement téléchargées. */
    fun ids(ctx: Context): List<String> = root(ctx).listFiles()?.map { it.name }?.filter { VideoActivity.validId(it) && meta(ctx, it) != null }?.sorted() ?: emptyList()

    /** Toutes les vidéos hors ligne : [{id, t, mb, subs, voices}] */
    fun list(ctx: Context): String {
        val out = JSONArray()
        root(ctx).listFiles()?.sortedBy { it.name }?.forEach { d ->
            val m = meta(ctx, d.name) ?: return@forEach
            out.put(JSONObject().put("id", d.name).put("t", m.optString("title"))
                .put("mb", Math.round(size(d) / 104857.6) / 10.0).put("subs", m.optJSONArray("subs")?.length() ?: 0)
                .put("voices", m.optJSONArray("audios")?.let { a -> JSONArray((0 until a.length()).map { a.getJSONObject(it).optString("l") }) } ?: JSONArray()))
        }
        return out.toString()
    }

    fun delete(ctx: Context, id: String) {
        if (!VideoActivity.validId(id)) return
        jobs[id]?.cancelled = true
        jobs.remove(id)
        dir(ctx, id).deleteRecursively()
    }

    /** Miniature enregistrée (servie à la place de i.ytimg.com quand elle existe). */
    fun thumb(ctx: Context, id: String): File? {
        if (!VideoActivity.validId(id)) return null
        val f = File(dir(ctx, id), "thumb.jpg")
        return if (f.isFile && f.length() > 0) f else null
    }
}
