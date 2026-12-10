package com.hamzabenazouz.splunk

import android.content.Context
import android.util.Log
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import okio.BufferedSink
import okio.source
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.time.Duration
import java.util.concurrent.ConcurrentHashMap

/**
 * Sauvegarde des vidéos hors ligne dans un dépôt GitHub privé de l'utilisateur : une Release par vidéo
 * (tag « v-<id YouTube> »), avec en pièces jointes les fichiers du dossier hors ligne (vidéo, audio, sous-titres,
 * miniature, meta.json en dernier = sauvegarde complète). Le jeton (fine-grained, limité à ce dépôt, Contents : lecture
 * et écriture) est saisi dans Paramètres et gardé seulement sur l'appareil (SharedPreferences privées).
 * Le lecteur intégré lit ensuite la vidéo directement depuis GitHub (voir PlayerActivity.playGitHub).
 */
object GhBackup {
    private const val TAG = "MyCertifGh"
    private const val API = "https://api.github.com"
    private val REPO = Regex("[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+")

    class Job(@Volatile var status: String = "queued", @Volatile var pct: Int = 0, @Volatile var msg: String = "")
    val jobs = ConcurrentHashMap<String, Job>()

    /** Vidéos présentes sur GitHub (id -> id de la Release), rempli par list() et upload(). */
    val known = ConcurrentHashMap<String, Long>()

    val http: OkHttpClient by lazy {
        OkHttpClient.Builder().connectTimeout(Duration.ofSeconds(20)).readTimeout(Duration.ofSeconds(60))
            .writeTimeout(Duration.ofSeconds(120)).retryOnConnectionFailure(true)
            // le jeton ne part que vers api.github.com et uploads.github.com (OkHttp le retire aussi lors d'une redirection vers un autre hôte)
            .addInterceptor { ch ->
                val r = ch.request()
                val t = token
                if (t.isNotEmpty() && (r.url.host == "api.github.com" || r.url.host == "uploads.github.com") && r.header("Authorization") == null)
                    ch.proceed(r.newBuilder().header("Authorization", "Bearer $t").header("X-GitHub-Api-Version", "2022-11-28").build())
                else ch.proceed(r)
            }.build()
    }

    @Volatile private var token = ""
    @Volatile var repo = ""; private set

    fun load(ctx: Context) {
        val p = ctx.getSharedPreferences("mycertif_gh", Context.MODE_PRIVATE)
        repo = p.getString("repo", "").orEmpty(); token = p.getString("token", "").orEmpty()
    }

    fun configured(ctx: Context): Boolean { load(ctx); return repo.isNotEmpty() && token.isNotEmpty() }

    /** Jeton vide = on garde l'ancien ; « - » = on l'efface. */
    fun set(ctx: Context, r: String, t: String?) {
        val ed = ctx.getSharedPreferences("mycertif_gh", Context.MODE_PRIVATE).edit()
        val rr = r.trim().removePrefix("https://github.com/").removeSuffix("/").removeSuffix(".git")
        ed.putString("repo", if (REPO.matches(rr)) rr else "")
        if (t != null && t.isNotBlank()) ed.putString("token", if (t.trim() == "-") "" else t.trim())
        ed.apply()
        known.clear()
        load(ctx)
    }

    /** Jeton (pour l'enregistrer aussi dans le compte de l'utilisateur, depuis la page de l'appli seulement). */
    fun tokenOf(ctx: Context): String { load(ctx); return token }
    fun conf(ctx: Context): String { load(ctx); return JSONObject().put("repo", repo).put("token", token.isNotEmpty()).toString() }

    private fun call(req: Request): JSONObject? {
        http.newCall(req).execute().use { r ->
            val body = r.body.string()
            if (r.code == 404) return null
            if (r.code !in 200..299) throw IOException("GitHub ${r.code} : " + (try { JSONObject(body).optString("message") } catch (_: Exception) { body.take(120) }))
            return if (body.isBlank()) JSONObject() else if (body.trimStart().startsWith("[")) JSONObject().put("a", JSONArray(body)) else JSONObject(body)
        }
    }
    private fun get(path: String) = Request.Builder().url("$API$path").header("Accept", "application/vnd.github+json").build()
    private fun json(path: String, method: String, o: JSONObject) = Request.Builder().url("$API$path").header("Accept", "application/vnd.github+json")
        .method(method, o.toString().toRequestBody("application/json".toMediaType())).build()

    /** Vérifie le dépôt et le jeton : {"ok":true,"private":true} ou {"ok":false,"m":…}. */
    fun test(ctx: Context): String = try {
        if (!configured(ctx)) throw IOException("dépôt ou jeton manquant")
        val r = call(get("/repos/$repo")) ?: throw IOException("dépôt introuvable (nom, ou jeton sans accès à ce dépôt)")
        if (r.optJSONObject("permissions")?.optBoolean("push") == false) throw IOException("le jeton ne peut pas écrire dans ce dépôt (Contents : Read and write)")
        JSONObject().put("ok", true).put("private", r.optBoolean("private")).toString()
    } catch (e: Exception) { JSONObject().put("ok", false).put("m", e.message ?: e.javaClass.simpleName).toString() }

    /** Release de la vidéo, ou null. */
    fun release(id: String): JSONObject? = call(get("/repos/$repo/releases/tags/v-$id"))

    /** Vidéos sauvegardées : {"ok":true,"ids":[…]} (seulement les Releases complètes, avec meta.json). */
    fun list(ctx: Context): String = try {
        if (!configured(ctx)) throw IOException("non configuré")
        val ids = JSONArray()
        var page = 1
        while (page < 30) {
            val a = call(get("/repos/$repo/releases?per_page=100&page=$page"))?.optJSONArray("a") ?: break
            for (i in 0 until a.length()) {
                val r = a.getJSONObject(i)
                val id = r.optString("tag_name").removePrefix("v-")
                val assets = r.optJSONArray("assets") ?: JSONArray()
                if (VideoActivity.validId(id) && (0 until assets.length()).any { assets.getJSONObject(it).optString("name") == "meta.json" }) {
                    ids.put(id); known[id] = r.optLong("id")
                }
            }
            if (a.length() < 100) break
            page++
        }
        JSONObject().put("ok", true).put("ids", ids).toString()
    } catch (e: Exception) { JSONObject().put("ok", false).put("m", e.message ?: e.javaClass.simpleName).toString() }

    /** {"s":"none|queued|up|done|err","p":…,"m":…} */
    fun state(id: String): String {
        val o = JSONObject(); val j = jobs[id]
        when {
            j != null && j.status != "err" -> o.put("s", j.status).put("p", j.pct)
            known.containsKey(id) -> o.put("s", "done")
            j != null -> o.put("s", "err").put("m", j.msg)
            else -> o.put("s", "none")
        }
        return o.toString()
    }

    /** Fichier envoyé par morceaux avec la progression. */
    private class FileBody(val f: File, val type: String, val onBytes: (Long) -> Unit) : RequestBody() {
        override fun contentType() = type.toMediaType()
        override fun contentLength() = f.length()
        override fun writeTo(sink: BufferedSink) {
            f.source().use { src ->
                var total = 0L
                while (true) {
                    val n = src.read(sink.buffer, 256 * 1024)
                    if (n < 0) break
                    total += n; sink.flush(); onBytes(total)
                }
            }
        }
    }

    private fun mime(name: String) = when {
        name.endsWith(".mp4") -> "video/mp4"
        name.endsWith(".webm") -> "video/webm"
        name.endsWith(".m4a") -> "audio/mp4"
        name.endsWith(".vtt") -> "text/vtt"
        name.endsWith(".json") -> "application/json"
        name.endsWith(".jpg") -> "image/jpeg"
        else -> "application/octet-stream"
    }

    /** Envoie la copie hors ligne de la vidéo (déjà téléchargée) ; progress(étape, %). */
    fun upload(ctx: Context, id: String, progress: (String, Int) -> Unit) {
        if (!configured(ctx)) throw IOException("sauvegarde GitHub non configurée (Paramètres > Vidéos)")
        val meta = OfflineVideos.meta(ctx, id) ?: throw IOException("vidéo pas encore téléchargée sur l'appareil")
        val dir = OfflineVideos.dir(ctx, id)
        val title = meta.optString("title").ifEmpty { id }
        var rel = release(id)
        if (rel == null) {
            val body = JSONObject().put("tag_name", "v-$id").put("name", title.take(120))
                .put("body", "https://www.youtube.com/watch?v=$id\n\nSauvegarde hors ligne MyCertif (usage personnel).").put("draft", false)
            rel = try { call(json("/repos/$repo/releases", "POST", body)) } catch (e: IOException) {
                // dépôt vide : une Release a besoin d'un premier commit
                if (e.message?.contains("empty", true) == true || e.message?.contains("422") == true) {
                    try { call(json("/repos/$repo/contents/README.md", "PUT", JSONObject().put("message", "MyCertif : dépôt des vidéos hors ligne")
                        .put("content", android.util.Base64.encodeToString("# Vidéos hors ligne MyCertif\n\nDépôt privé, usage personnel.\n".toByteArray(), android.util.Base64.NO_WRAP)))) } catch (x: IOException) { Log.w(TAG, "readme", x) }
                    call(json("/repos/$repo/releases", "POST", body))
                } else throw e
            } ?: throw IOException("Release impossible à créer")
        }
        val rid = rel.optLong("id")
        val have = HashMap<String, JSONObject>()
        rel.optJSONArray("assets")?.let { a -> for (i in 0 until a.length()) a.getJSONObject(i).let { have[it.optString("name")] = it } }
        // meta.json en dernier : sa présence veut dire « sauvegarde complète »
        val files = (dir.listFiles()?.filter { it.isFile && it.name != "meta.json" }?.sortedByDescending { it.length() } ?: emptyList()) + File(dir, "meta.json")
        val total = files.sumOf { it.length() }.coerceAtLeast(1)
        var sent = 0L
        for (f in files) {
            val old = have[f.name]
            if (old != null && old.optLong("size") == f.length() && f.name != "meta.json") { sent += f.length(); continue }
            if (old != null) call(Request.Builder().url("$API/repos/$repo/releases/assets/${old.optLong("id")}").delete().build())
            val step = if (f.name.startsWith("video")) "Vidéo" else if (f.name.startsWith("audio")) "Audio" else "Fichiers"
            val base = sent
            val req = Request.Builder().url("https://uploads.github.com/repos/$repo/releases/$rid/assets?name=${f.name}")
                .header("Accept", "application/vnd.github+json")
                .post(FileBody(f, mime(f.name)) { b -> progress(step, ((base + b) * 99 / total).toInt()) }).build()
            call(req)
            sent += f.length()
        }
        known[id] = rid
    }

    /** Ajoute des fichiers à une sauvegarde existante, puis remplace son meta.json ; progress(%). */
    fun addAssets(ctx: Context, id: String, files: List<Pair<File, String>>, meta: JSONObject, progress: (Int) -> Unit) {
        if (!configured(ctx)) throw IOException("sauvegarde GitHub non configurée")
        val rel = release(id) ?: throw IOException("sauvegarde introuvable")
        val rid = rel.optLong("id")
        val have = HashMap<String, JSONObject>()
        rel.optJSONArray("assets")?.let { a -> for (i in 0 until a.length()) a.getJSONObject(i).let { have[it.optString("name")] = it } }
        val mf = File(ctx.cacheDir, "ghmeta-$id.json").apply { writeText(meta.toString()) }
        val all = files + (mf to "meta.json")
        val total = all.sumOf { it.first.length() }.coerceAtLeast(1)
        var sent = 0L
        for ((f, name) in all) {
            have[name]?.let { call(Request.Builder().url("$API/repos/$repo/releases/assets/${it.optLong("id")}").delete().build()) }
            val base = sent
            call(Request.Builder().url("https://uploads.github.com/repos/$repo/releases/$rid/assets?name=$name")
                .header("Accept", "application/vnd.github+json")
                .post(FileBody(f, mime(name)) { b -> progress(((base + b) * 100 / total).toInt()) }).build())
            sent += f.length()
        }
        mf.delete()
    }

    // ------------------------------------------------------------------ envoi par GitHub (sans passer par l'appareil)
    private const val WF = ".github/workflows/mycertif-video.yml"

    /** Installe (ou met à jour) le workflow assets/gh/mycertif-video.yml du site (même fichier que la version web) dans le dépôt privé. */
    private fun ensureWorkflow(ctx: Context): String {
        val repoInfo = call(get("/repos/$repo")) ?: throw IOException("dépôt introuvable")
        val branch = repoInfo.optString("default_branch").ifEmpty { "main" }
        val text = ctx.assets.open("site/assets/gh/mycertif-video.yml").bufferedReader().readText()
        val cur = try { call(get("/repos/$repo/contents/$WF?ref=$branch")) } catch (e: IOException) { null }
        val curText = cur?.optString("content")?.let { String(android.util.Base64.decode(it, android.util.Base64.DEFAULT)) }
        if (curText != text) {
            val body = JSONObject().put("message", "MyCertif : workflow de sauvegarde des vidéos").put("branch", branch)
                .put("content", android.util.Base64.encodeToString(text.toByteArray(), android.util.Base64.NO_WRAP))
            cur?.optString("sha")?.takeIf { it.isNotEmpty() }?.let { body.put("sha", it) }
            try { call(json("/repos/$repo/contents/$WF", "PUT", body)) }
            catch (e: IOException) {
                if (e.message?.contains("404") == true || e.message?.contains("403") == true)
                    throw IOException("le jeton doit avoir aussi les droits Workflows et Actions (Read and write)")
                if (e.message?.contains("empty", true) == true) throw IOException("dépôt vide : crée-le avec « Add a README »")
                throw e
            }
            Thread.sleep(3000)   // GitHub enregistre le nouveau workflow
        }
        return branch
    }

    /** Lance le workflow pour cette vidéo : {"ok":true} ou {"ok":false,"m":…}. */
    fun server(ctx: Context, id: String, title: String, langs: String): String = try {
        if (!configured(ctx)) throw IOException("sauvegarde GitHub non configurée (Paramètres > Vidéos)")
        if (!VideoActivity.validId(id)) throw IOException("identifiant invalide")
        val branch = ensureWorkflow(ctx)
        val l = langs.split(",").map { it.trim().lowercase() }.filter { Regex("[a-z]{2,3}").matches(it) }.joinToString(",").ifEmpty { "fr,en" }
        val body = JSONObject().put("ref", branch).put("inputs", JSONObject().put("id", id).put("title", title.take(150)).put("langs", l))
        try { call(json("/repos/$repo/actions/workflows/mycertif-video.yml/dispatches", "POST", body)) }
        catch (e: IOException) { if (e.message?.contains("403") == true) throw IOException("le jeton doit avoir le droit Actions (Read and write)") else throw e }
        JSONObject().put("ok", true).toString()
    } catch (e: Exception) { JSONObject().put("ok", false).put("m", e.message ?: e.javaClass.simpleName).toString() }

    /** Derniers passages du workflow : {"ok":true,"runs":[{y, s: queued|in_progress|completed, c: success|failure|…, at}]}. */
    fun runs(ctx: Context): String = try {
        if (!configured(ctx)) throw IOException("non configuré")
        val a = call(get("/repos/$repo/actions/workflows/mycertif-video.yml/runs?per_page=50"))?.optJSONArray("workflow_runs") ?: JSONArray()
        val out = JSONArray()
        for (i in 0 until a.length()) {
            val r = a.getJSONObject(i)
            val y = r.optString("display_title").removePrefix("video ").trim()
            if (VideoActivity.validId(y)) out.put(JSONObject().put("y", y).put("s", r.optString("status")).put("c", r.optString("conclusion"))
                .put("at", r.optString("created_at")).put("u", r.optString("html_url")))
        }
        JSONObject().put("ok", true).put("runs", out).toString()
    } catch (e: Exception) { JSONObject().put("ok", false).put("m", e.message ?: e.javaClass.simpleName).toString() }

    /** Fichiers de la sauvegarde : meta.json et adresse API de chaque pièce jointe (lue avec le jeton). */
    fun remote(ctx: Context, id: String): Pair<JSONObject, Map<String, String>>? {
        if (!configured(ctx) || !VideoActivity.validId(id)) return null
        val rel = release(id) ?: return null
        val a = rel.optJSONArray("assets") ?: return null
        val urls = HashMap<String, String>()
        for (i in 0 until a.length()) a.getJSONObject(i).let { urls[it.optString("name")] = "$API/repos/$repo/releases/assets/${it.optLong("id")}" }
        val metaUrl = urls["meta.json"] ?: return null
        val meta = http.newCall(Request.Builder().url(metaUrl).header("Accept", "application/octet-stream").build()).execute().use { r ->
            if (r.code !in 200..299) throw IOException("meta.json : HTTP ${r.code}")
            JSONObject(r.body.string())
        }
        known[id] = rel.optLong("id")
        return meta to urls
    }
}
