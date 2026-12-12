package com.hamzabenazouz.splunk

import android.content.Context
import org.json.JSONObject

/**
 * Avancement de lecture des vidéos, partagé avec le compte (clé « p » de l'état « videos » du Suivi, js/videos.js).
 * Une entrée par vidéo : {"s": secondes, "d": durée en secondes, "at": date en ms, "f": 1 si vue jusqu'au bout}.
 * La page lit tout avec progAll() et envoie ce que le compte connaît avec progPut() : la date la plus récente gagne.
 */
object VideoProgress {
    private const val PREFS = "mycertif_progress"
    private const val MAX = 1500

    private fun prefs(c: Context) = c.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun get(c: Context, id: String): JSONObject? = try { prefs(c).getString(id, null)?.let { JSONObject(it) } } catch (e: Exception) { null }

    /** Position de reprise en ms (0 = début), la plus récente entre l'appareil et le compte. */
    fun resumeMs(c: Context, id: String): Long {
        val o = get(c, id)
        if (o != null) return o.optLong("s", 0L) * 1000L
        return c.getSharedPreferences("mycertif_resume", Context.MODE_PRIVATE).getLong(id, 0L)
    }

    /** posMs / durMs du lecteur ; ended = arrivée à la fin. */
    fun save(c: Context, id: String, posMs: Long, durMs: Long, ended: Boolean) {
        if (id.isEmpty()) return
        val prev = get(c, id)
        val d = if (durMs > 0) durMs / 1000 else prev?.optLong("d", 0L) ?: 0L
        val done = ended || (d > 0 && posMs / 1000 > d - 20)
        // tout début : rien à reprendre, mais on ne perd pas une vidéo déjà vue ; fin : on repart du début la prochaine fois
        val s = if (done || posMs < 10_000) 0L else posMs / 1000
        if (prev == null && s == 0L && !done) return
        val f = if (done || prev?.optInt("f", 0) == 1) 1 else 0
        if (prev != null && prev.optLong("s", -1) == s && prev.optInt("f", 0) == f && prev.optLong("d", 0) == d) return
        val o = JSONObject().put("s", s).put("d", d).put("at", System.currentTimeMillis()).put("f", f)
        prefs(c).edit().putString(id, o.toString()).apply()
        c.getSharedPreferences("mycertif_resume", Context.MODE_PRIVATE).edit().remove(id).apply()
        trim(c)
    }

    /** Tout l'avancement de cet appareil, en JSON {id: {...}}. */
    fun all(c: Context): String {
        val out = JSONObject()
        for ((k, v) in prefs(c).all) { if (v is String) try { out.put(k, JSONObject(v)) } catch (e: Exception) { } }
        return out.toString()
    }

    /** Avancement connu du compte : on garde l'entrée la plus récente. */
    fun merge(c: Context, json: String?) {
        if (json.isNullOrEmpty()) return
        try {
            val o = JSONObject(json)
            val ed = prefs(c).edit()
            var n = 0
            for (id in o.keys()) {
                if (!VideoActivity.validId(id)) continue
                val r = o.optJSONObject(id) ?: continue
                val at = r.optLong("at", 0L)
                if (at <= 0) continue
                val l = get(c, id)
                if (l != null && l.optLong("at", 0L) >= at) continue
                ed.putString(id, JSONObject().put("s", maxOf(0L, r.optLong("s", 0L))).put("d", maxOf(0L, r.optLong("d", 0L))).put("at", at).put("f", if (r.optInt("f", 0) == 1) 1 else 0).toString())
                n++
            }
            if (n > 0) { ed.apply(); trim(c) }
        } catch (e: Exception) { }
    }

    private fun trim(c: Context) {
        val all = prefs(c).all
        if (all.size <= MAX) return
        val ats = all.mapNotNull { (k, v) -> (v as? String)?.let { k to (try { JSONObject(it).optLong("at", 0L) } catch (e: Exception) { 0L }) } }.sortedBy { it.second }
        val ed = prefs(c).edit()
        ats.take(all.size - MAX).forEach { ed.remove(it.first) }
        ed.apply()
    }
}
