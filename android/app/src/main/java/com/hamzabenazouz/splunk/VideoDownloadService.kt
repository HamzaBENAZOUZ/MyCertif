package com.hamzabenazouz.splunk

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.IBinder
import android.util.Log
import androidx.annotation.OptIn
import androidx.media3.common.util.UnstableApi
import com.github.libretube.api.obj.PipedStream
import com.github.libretube.api.obj.Streams
import com.github.libretube.api.obj.Subtitle
import com.github.libretube.player.manifest.Representation
import com.github.libretube.player.manifest.SabrManifest
import com.github.libretube.player.parser.PlaybackRequest
import com.github.libretube.player.parser.SabrClient
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.channels.Channel
import kotlinx.coroutines.launch
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import java.time.Duration

/**
 * Téléchargement des vidéos référencées pour la lecture hors ligne, avec leurs sous-titres.
 * Même méthode que LibreTube (services/DownloadService, repo/SabrDownloadProvider, RawByteStreamDownloadProvider ;
 * GPL-3.0) : piste vidéo seule (≤ 720p) + meilleure piste audio + sous-titres, en flux SABR segment par segment,
 * ou par plages d'octets quand YouTube donne une adresse directe. Une vidéo à la fois, notification de progression.
 */
@OptIn(UnstableApi::class)
class VideoDownloadService : Service() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val queue = Channel<Req>(Channel.UNLIMITED)
    /** Une demande : vidéo, voix choisie (null = originale), sous-titres choisis (null = tous). */
    class Req(val id: String, val title: String, val audio: String?, val subs: Set<String>?, val up: Boolean = false, val sync: Boolean = false)
    private var synced = 0; private var syncAdded = 0; private var ghSynced = 0; private var ghAdded = 0; private var ghErr: String? = null
    private var pending = 0
    private lateinit var nm: NotificationManager
    private var lastNotif = 0L

    private val http: OkHttpClient by lazy {
        OkHttpClient.Builder().connectTimeout(Duration.ofSeconds(20)).readTimeout(Duration.ofSeconds(30))
            .retryOnConnectionFailure(true).build()
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        nm = getSystemService(NotificationManager::class.java)
        if (nm.getNotificationChannel(CH) == null)
            nm.createNotificationChannel(NotificationChannel(CH, "Téléchargement des vidéos", NotificationManager.IMPORTANCE_LOW).apply { setShowBadge(false) })
        startForeground(NOTIF, notif("Préparation du téléchargement…", "", -1))
        scope.launch {
            for (r in queue) {
                val id = r.id
                try {
                    if (r.sync && r.up) ghSyncAll(r.audio ?: "fr,en", r.subs.orEmpty(), r.title == "auto")
                    else if (r.sync) syncVoices(id, r.audio ?: "fr,en")
                    else if (!r.up || !OfflineVideos.isDone(this@VideoDownloadService, id)) download(id, r.title, r.audio, r.subs)
                    if (r.up && !r.sync) upload(id, r.title)
                } catch (e: Throwable) {
                    Log.w(TAG, "download $id", e)
                    OfflineVideos.jobs[id]?.let { it.status = "err"; it.msg = e.message ?: e.javaClass.simpleName }
                }
                synchronized(this@VideoDownloadService) {
                    if (r.sync && pending <= 1) syncSummary()
                    pending-- ; if (pending <= 0) { finishAll(); }
                }
            }
        }
    }

    override fun onStartCommand(i: Intent?, flags: Int, startId: Int): Int {
        val id = i?.getStringExtra("id").orEmpty()
        when (i?.action) {
            A_CANCEL -> OfflineVideos.jobs[id]?.cancelled = true
            A_SYNC -> {
                val langs = i.getStringExtra("langs")?.takeIf { Regex("[a-z]{2,3}(,[a-z]{2,3})*").matches(it) } ?: "fr,en"
                val only = i.getStringExtra("ids").orEmpty().split(",").filter { VideoActivity.validId(it) }.toSet()
                val auto = i.getBooleanExtra("auto", false)
                val ids = OfflineVideos.ids(this).filter { OfflineVideos.jobs[it] == null && (only.isEmpty() || it in only) &&
                    (!auto || !synced(OfflineVideos.meta(this, it), langs)) }
                // sauvegarde GitHub : les voix et sous-titres qui manquent y sont ajoutés aussi (lecture sur PC et en streaming)
                val gh = GhBackup.configured(this) && !ghRunning
                if (auto && ids.isEmpty() && !gh) { synchronized(this) { if (pending <= 0) finishAll() }; return START_NOT_STICKY }
                synchronized(this) { if (pending <= 0) { synced = 0; syncAdded = 0; ghSynced = 0; ghAdded = 0; ghErr = null }; pending += ids.size + (if (gh) 1 else 0) }
                for (v in ids) queue.trySend(Req(v, "", langs, null, sync = true))
                if (gh) { ghRunning = true; queue.trySend(Req("", if (auto) "auto" else "", langs, only, up = true, sync = true)) }
                if (ids.isEmpty() && !gh) nm.notify(NOTIF + 1, Notification.Builder(this, CH).setSmallIcon(android.R.drawable.stat_sys_download_done)
                    .setContentTitle("Voix hors ligne").setContentText("Aucune vidéo téléchargée sur cet appareil.").setAutoCancel(true).build())
            }
            A_UP -> if (VideoActivity.validId(id) && GhBackup.jobs[id]?.status.let { it != "queued" && it != "up" }) {
                GhBackup.jobs[id] = GhBackup.Job()
                if (!OfflineVideos.isDone(this, id) && OfflineVideos.jobs[id] == null) OfflineVideos.jobs[id] = OfflineVideos.Job()
                synchronized(this) { pending++ }
                queue.trySend(Req(id, i.getStringExtra("title").orEmpty(), i.getStringExtra("audio")?.ifEmpty { null }, null, true))
            }
            else -> if (VideoActivity.validId(id) && !OfflineVideos.isDone(this, id)) {
                val j = OfflineVideos.jobs[id]
                if (j == null || j.status == "err") {
                    OfflineVideos.jobs[id] = OfflineVideos.Job()
                    synchronized(this) { pending++ }
                    val subs = i?.getStringExtra("subs")?.let { js -> try { val a = JSONArray(js); (0 until a.length()).map { a.getString(it) }.toSet() } catch (_: Exception) { null } }
                    queue.trySend(Req(id, i?.getStringExtra("title").orEmpty(), i?.getStringExtra("audio")?.ifEmpty { null }, subs))
                }
            }
        }
        synchronized(this) { if (pending <= 0) finishAll() }
        return START_NOT_STICKY
    }

    private fun finishAll() {
        stopForeground(STOP_FOREGROUND_REMOVE)
        stopSelf()
    }

    override fun onDestroy() { scope.cancel(); try { nm.cancel(NOTIF) } catch (_: Exception) { }; super.onDestroy() }

    // ------------------------------------------------------------------ notification
    private fun notif(title: String, text: String, pct: Int): Notification {
        val open = PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP),
            PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        return Notification.Builder(this, CH)
            .setSmallIcon(android.R.drawable.stat_sys_download)
            .setContentTitle(title).setContentText(text)
            .setOnlyAlertOnce(true).setOngoing(true).setContentIntent(open)
            .setProgress(100, maxOf(0, pct), pct < 0)
            .setTimeoutAfter(15 * 60_000L)   // jamais de notification « 0 % » laissée bloquée si le service s'arrête
            .build()
    }

    private fun progress(id: String, title: String, step: String, pct: Int) {
        val j = OfflineVideos.jobs[id]
        val p = pct.coerceIn(0, 99)
        if (j != null) { j.status = "dl"; j.pct = p }
        val now = System.currentTimeMillis()
        if (now - lastNotif > 700 || pct == 0) {
            lastNotif = now
            nm.notify(NOTIF, notif(title.ifEmpty { "Vidéo" }, "$step · $p %", p))
        }
    }

    private fun done(title: String, ok: Boolean, msg: String) {
        nm.notify(NOTIF + 1, Notification.Builder(this, CH)
            .setSmallIcon(if (ok) android.R.drawable.stat_sys_download_done else android.R.drawable.stat_notify_error)
            .setContentTitle(if (ok) "Disponible hors ligne" else "Téléchargement impossible")
            .setContentText(if (ok) title else "$title : $msg").setAutoCancel(true).build())
    }

    private class Cancelled : IOException("annulé")

    // ------------------------------------------------------------------ téléchargement
    private fun download(id: String, title0: String, audioKey: String?, subKeys: Set<String>?) {
        val job = OfflineVideos.jobs[id] ?: return
        PlayerActivity.initEngine(applicationContext)
        var title = title0
        val dir = OfflineVideos.dir(this, id)
        try {
            progress(id, title, "Analyse", 0)
            val streams = PlayerActivity.fetch(id)
            if (title.isEmpty()) title = streams.title
            if (streams.isLive) throw IOException("les directs ne se téléchargent pas")
            val video = pickVideo(streams.videoStreams) ?: throw IOException("aucune piste vidéo")
            val origLang = autoLang(streams)
            val audios = pickAudios(streams.audioStreams, audioKey, origLang).ifEmpty { throw IOException("aucune piste audio") }
            val audio = audios.first()

            dir.deleteRecursively(); dir.mkdirs()
            val vFile = File(dir, "video." + ext(video.mimeType, "mp4"))
            val aFiles = audios.mapIndexed { i, a -> File(dir, (if (i == 0) "audio." else "audio_$i.") + ext(a.mimeType, "m4a")) }
            val vLen = video.contentLength.coerceAtLeast(0)
            val durMs = streams.duration * 1000

            // vidéo ≈ 80 % de la barre, voix ≈ 18 % (partagés entre les voix), sous-titres le reste
            fetchStream(id, streams, video, vFile) { b, posMs -> progress(id, title, "Vidéo", (80 * frac(b, vLen, posMs, durMs)).toInt()) }
            val share = 18.0 / audios.size
            audios.forEachIndexed { i, a ->
                val aLen = a.contentLength.coerceAtLeast(0)
                val label = if (audios.size > 1) "Voix ${i + 1}/${audios.size}" else "Audio"
                fetchStream(id, streams, a, aFiles[i]) { b, posMs -> progress(id, title, label, 80 + (share * i + share * frac(b, aLen, posMs, durMs)).toInt()) }
            }

            // sous-titres : ceux de la langue parlée d'abord (lus par défaut hors ligne), puis le français traduit, puis les autres
            val spoken = spokenLang(streams, audios.firstOrNull { it.audioTrackType == null || it.audioTrackType == "ORIGINAL" } ?: audio)
            // « lang:fr,en » : seulement ces langues (traduction automatique YouTube quand il en manque une)
            val subLangs = subKeys?.firstOrNull { it.startsWith("lang:") }?.removePrefix("lang:")?.split(",")?.map { it.trim().lowercase() }?.filter { it.isNotEmpty() }
            fun lang(x: Subtitle) = x.code.orEmpty().substringBefore('-').lowercase()
            val all = streams.subtitles.filter { !it.url.isNullOrEmpty() && when {
                subLangs != null -> lang(it) in subLangs && it.url?.contains("tlang=") != true
                else -> subKeys == null || subKey(it) in subKeys
            } }.let { l -> if (subLangs == null) l else l.groupBy { lang(it) }.values.map { g -> g.minByOrNull { if (it.autoGenerated == true) 1 else 0 }!! } }
            val ordered = all.sortedBy { x -> when {
                spoken != null && lang(x) == spoken && x.url?.contains("tlang=") != true -> if (x.autoGenerated == true) 1 else 0
                lang(x) == "fr" -> 2
                else -> 3
            } }.toMutableList()
            if (subLangs != null) {
                val base = streams.subtitles.filter { !it.url.isNullOrEmpty() && it.url?.contains("tlang=") != true }
                    .sortedBy { if (spoken != null && lang(it) == spoken) 0 else if (it.autoGenerated == true) 2 else 1 }.firstOrNull()
                if (base != null) for (l in subLangs) if (ordered.none { lang(it) == l }) {
                    val u = base.url!!
                    ordered.add(Subtitle(u + (if (u.contains('?')) "&" else "?") + "tlang=" + l, base.mimeType, java.util.Locale.forLanguageTag(l).displayLanguage + " (traduit)", l, true))
                }
            }
            // aucune piste dans la langue parlée : traduction automatique YouTube vers cette langue
            if (subKeys == null && spoken != null && ordered.none { lang(it) == spoken }) {
                ordered.firstOrNull { it.url?.contains("tlang=") != true }?.let { b ->
                    val u = b.url!!
                    ordered.add(0, Subtitle(u + (if (u.contains('?')) "&" else "?") + "tlang=" + spoken, b.mimeType, java.util.Locale.forLanguageTag(spoken).displayLanguage, spoken, true))
                }
            }
            val subs = JSONArray()
            var spokenOk = false
            ordered.forEachIndexed { n, s ->
                if (job.cancelled) throw Cancelled()
                progress(id, title, "Sous-titres", 98)
                val got = s.url?.let { SubFetch.text(it, s.mimeType) }
                val f = File(dir, "sub_$n." + (if (got?.second?.contains("vtt") == true) "vtt" else subExt(s)))
                if (got != null) {
                    f.writeText(got.first)
                    val isSpoken = spoken != null && lang(s) == spoken
                    if (isSpoken) spokenOk = true
                    subs.put(JSONObject().put("f", f.name).put("code", s.code.orEmpty()).put("name", s.name.orEmpty())
                        .put("auto", s.autoGenerated == true).put("mime", got.second).put("spoken", isSpoken))
                }
            }
            Log.i(TAG, "subtitles $id: ${subs.length()}/${ordered.size}, spoken=$spoken ok=$spokenOk")
            try { get("https://i.ytimg.com/vi/$id/hqdefault.jpg", File(dir, "thumb.jpg")) } catch (_: IOException) { }

            val meta = JSONObject().put("id", id).put("title", title).put("duration", streams.duration)
                .put("video", vFile.name).put("vmime", video.mimeType ?: "").put("height", video.height ?: 0)
                .put("audio", aFiles[0].name).put("amime", audio.mimeType ?: "").put("subs", subs).put("spoken", spoken ?: "")
                .put("audios", JSONArray().apply { audios.forEachIndexed { i, a -> put(JSONObject().put("f", aFiles[i].name).put("mime", a.mimeType ?: "")
                    .put("lang", audioLang(a, origLang) ?: "").put("l", voiceName(a, origLang))) } })
                .put("at", System.currentTimeMillis())
            File(dir, "meta.json").writeText(meta.toString())
            OfflineVideos.jobs.remove(id)
            done(if (subs.length() == 0) "$title (aucun sous-titre disponible)" else title, true, "")
        } catch (e: Throwable) {
            dir.deleteRecursively()
            if (job.cancelled) { OfflineVideos.jobs.remove(id); return }
            job.status = "err"; job.msg = e.message ?: e.javaClass.simpleName
            done(title, false, job.msg)
        }
    }

    // ------------------------------------------------------------------ synchronisation des voix hors ligne
    /** Vidéo déjà téléchargée : ajoute les voix et sous-titres des langues demandées qui manquent (sans retélécharger la vidéo). */
    private fun syncVoices(id: String, langs: String) {
        val dir = OfflineVideos.dir(this, id)
        val meta = OfflineVideos.meta(this, id) ?: return
        val title = meta.optString("title")
        val job = OfflineVideos.Job(); OfflineVideos.jobs[id] = job
        try {
            PlayerActivity.initEngine(applicationContext)
            progress(id, title, "Voix", 0)
            val streams = PlayerActivity.fetch(id)
            val origLang = autoLang(streams)
            val want = langs.split(",").map { it.trim().lowercase() }.filter { it.isNotEmpty() }.distinct()
            // voix déjà là : « audios » (3.83+), sinon la voix unique reconnue à sa taille exacte (sinon : voix d'origine)
            val have = meta.optJSONArray("audios") ?: JSONArray().also { arr ->
                val f = File(dir, meta.optString("audio"))
                val s = streams.audioStreams.firstOrNull { it.contentLength > 0 && it.contentLength == f.length() }
                    ?: streams.audioStreams.firstOrNull { it.audioTrackType == null || it.audioTrackType == "ORIGINAL" }
                arr.put(JSONObject().put("f", f.name).put("mime", meta.optString("amime"))
                    .put("lang", s?.let { audioLang(it, origLang) } ?: origLang ?: "").put("l", s?.let { voiceName(it, origLang) } ?: "Voix"))
            }
            val haveLangs = (0 until have.length()).map { have.getJSONObject(it).optString("lang") }.toMutableSet()
            var added = 0
            for (l in want) {
                if (l in haveLangs) continue
                val a = pickAudio(streams.audioStreams, "lang:$l", origLang)?.takeIf { audioLang(it, origLang) == l } ?: continue
                var n = have.length(); var f: File
                do { f = File(dir, "audio_$n." + ext(a.mimeType, "m4a")); n++ } while (f.exists())
                val aLen = a.contentLength.coerceAtLeast(0); val durMs = streams.duration * 1000
                fetchStream(id, streams, a, f) { b, posMs -> progress(id, title, "Voix « $l »", (90 * frac(b, aLen, posMs, durMs)).toInt()) }
                have.put(JSONObject().put("f", f.name).put("mime", a.mimeType ?: "").put("lang", l).put("l", voiceName(a, origLang)))
                haveLangs += l; added++
            }
            // sous-titres manquants dans ces langues (traduction automatique YouTube si besoin)
            val subs = meta.optJSONArray("subs") ?: JSONArray()
            val subLangs = (0 until subs.length()).map { subs.getJSONObject(it).optString("code").substringBefore('-').lowercase() }.toSet()
            fun lang(x: Subtitle) = x.code.orEmpty().substringBefore('-').lowercase()
            val base = streams.subtitles.filter { !it.url.isNullOrEmpty() && it.url?.contains("tlang=") != true }
            for (l in want) {
                if (l in subLangs) continue
                val s = base.filter { lang(it) == l }.minByOrNull { if (it.autoGenerated == true) 1 else 0 }
                    ?: base.minByOrNull { if (it.autoGenerated == true) 0 else 1 }?.let { b ->
                        val u = b.url!!; Subtitle(u + (if (u.contains('?')) "&" else "?") + "tlang=" + l, b.mimeType, java.util.Locale.forLanguageTag(l).displayLanguage + " (traduit)", l, true) }
                    ?: continue
                val got = s.url?.let { SubFetch.text(it, s.mimeType) } ?: continue
                var n = subs.length(); var f: File
                do { f = File(dir, "sub_$n." + (if (got.second.contains("vtt")) "vtt" else subExt(s))); n++ } while (f.exists())
                f.writeText(got.first)
                subs.put(JSONObject().put("f", f.name).put("code", s.code.orEmpty()).put("name", s.name.orEmpty())
                    .put("auto", s.autoGenerated == true).put("mime", got.second).put("spoken", false))
                added++
            }
            // « vsync » : langues déjà synchronisées (la synchro automatique ne repasse pas)
            meta.put("audios", have).put("subs", subs).put("vsync", (meta.optString("vsync").split(",").filter { it.isNotEmpty() } + want).distinct().sorted().joinToString(","))
            File(dir, "meta.json.tmp").apply { writeText(meta.toString()); renameTo(File(dir, "meta.json")) }
            synchronized(this) { synced++; syncAdded += added }
        } catch (e: Throwable) {
            Log.w(TAG, "sync $id", e)
        } finally {
            OfflineVideos.jobs.remove(id)
        }
    }

    private fun syncSummary() {
        val txt = "Sur l'appareil : $synced vidéo(s) vérifiée(s), $syncAdded voix ou sous-titres ajoutés." +
            (if (ghSynced > 0 || ghAdded > 0 || ghErr != null) "\nSur GitHub : $ghSynced vidéo(s) vérifiée(s), $ghAdded ajoutés." else "") +
            (ghErr?.let { "\nGitHub : $it" } ?: "")
        nm.notify(NOTIF + 1, Notification.Builder(this, CH).setSmallIcon(android.R.drawable.stat_sys_download_done)
            .setContentTitle("Voix synchronisées").setContentText(txt.lineSequence().first())
            .setStyle(Notification.BigTextStyle().bigText(txt)).setAutoCancel(true).build())
    }

    // ------------------------------------------------------------------ voix et sous-titres de la sauvegarde GitHub
    /** Toutes les vidéos sauvegardées sur GitHub (ou seulement « only ») : ajoute les voix et sous-titres manquants dans ces langues. */
    private fun ghSyncAll(langs: String, only: Set<String>, auto: Boolean) {
        try {
            val l = JSONObject(GhBackup.list(this))
            if (!l.optBoolean("ok")) throw IOException(l.optString("m"))
            val a = l.optJSONArray("ids") ?: JSONArray()
            val prefs = getSharedPreferences("mycertif_ghvsync", MODE_PRIVATE)
            for (i in 0 until a.length()) {
                val id = a.getString(i)
                if (only.isNotEmpty() && id !in only) continue
                if (auto && prefs.getString(id, "") == langs) continue
                try { if (ghSyncOne(id, langs)) prefs.edit().putString(id, langs).apply() }
                catch (e: Throwable) { Log.w(TAG, "gh sync $id", e); ghErr = (e.message ?: e.javaClass.simpleName).take(160) }
            }
        } catch (e: Throwable) { Log.w(TAG, "gh sync", e); ghErr = (e.message ?: e.javaClass.simpleName).take(160) }
        finally { ghRunning = false }
    }

    /** Une vidéo de la sauvegarde : voix (copiées depuis l'appareil si elles y sont, sinon prises sur YouTube) et sous-titres. */
    private fun ghSyncOne(id: String, langs: String): Boolean {
        val (meta, urls) = GhBackup.remote(this, id) ?: return false
        val want = langs.split(",").map { it.trim().lowercase() }.filter { it.isNotEmpty() }.distinct()
        if (synced(meta, langs)) return true
        val title = meta.optString("title").ifEmpty { id }
        progress(id, "☁ $title", "GitHub · voix", 0)
        val tmp = File(cacheDir, "ghsync/$id").apply { deleteRecursively(); mkdirs() }
        val local = OfflineVideos.meta(this, id); val ldir = OfflineVideos.dir(this, id)
        val localAud = local?.optJSONArray("audios")
        val localSubs = local?.optJSONArray("subs")
        var streams: Streams? = null
        fun st(): Streams { streams?.let { return it }; PlayerActivity.initEngine(applicationContext); return PlayerActivity.fetch(id).also { streams = it } }
        val have = meta.optJSONArray("audios") ?: JSONArray().put(JSONObject().put("f", meta.optString("audio")).put("mime", meta.optString("amime"))
            .put("lang", meta.optString("spoken")).put("l", meta.optString("spoken").takeIf { it.isNotEmpty() }
                ?.let { java.util.Locale.forLanguageTag(it).getDisplayLanguage(java.util.Locale.FRENCH).replaceFirstChar { c -> c.uppercase() } + " (originale)" } ?: "Voix originale"))
        val haveLangs = (0 until have.length()).map { have.getJSONObject(it).optString("lang") }.toMutableSet()
        val out = ArrayList<Pair<File, String>>()
        fun free(base: String, ext: String): String { var n = 0; var x: String; do { x = "${base}_$n.$ext"; n++ } while (urls.containsKey(x) || out.any { it.second == x }); return x }
        for (l in want) {
            if (l in haveLangs) continue
            // voix déjà sur l'appareil : simple copie
            val lo = localAud?.let { a -> (0 until a.length()).map { a.getJSONObject(it) }.firstOrNull { it.optString("lang") == l && File(ldir, it.optString("f")).isFile } }
            if (lo != null) {
                val f = File(ldir, lo.optString("f")); val name = free("audio_$l", f.extension.ifEmpty { "m4a" })
                out += f to name
                have.put(JSONObject().put("f", name).put("mime", lo.optString("mime")).put("lang", l).put("l", lo.optString("l").ifEmpty { l }))
                haveLangs += l; continue
            }
            val s = st(); val orig = autoLang(s)
            val a = pickAudio(s.audioStreams, "lang:$l", orig)?.takeIf { audioLang(it, orig) == l } ?: continue
            val name = free("audio_$l", ext(a.mimeType, "m4a")); val f = File(tmp, name)
            val aLen = a.contentLength.coerceAtLeast(0); val durMs = s.duration * 1000
            fetchStream(id, s, a, f) { b, posMs -> progress(id, "☁ $title", "GitHub · voix « $l »", (60 * frac(b, aLen, posMs, durMs)).toInt()) }
            out += f to name
            have.put(JSONObject().put("f", name).put("mime", a.mimeType ?: "").put("lang", l).put("l", voiceName(a, orig)))
            haveLangs += l
        }
        val subs = meta.optJSONArray("subs") ?: JSONArray()
        val subLangs = (0 until subs.length()).map { subs.getJSONObject(it).optString("code").substringBefore('-').lowercase() }.toMutableSet()
        for (l in want) {
            if (l in subLangs) continue
            val lo = localSubs?.let { a -> (0 until a.length()).map { a.getJSONObject(it) }
                .firstOrNull { it.optString("code").substringBefore('-').lowercase() == l && File(ldir, it.optString("f")).isFile } }
            if (lo != null) {
                val f = File(ldir, lo.optString("f")); val name = free("sub_$l", f.extension.ifEmpty { "vtt" })
                out += f to name; subs.put(JSONObject(lo.toString()).put("f", name).put("spoken", false)); subLangs += l; continue
            }
            val s = st()
            fun lang(x: Subtitle) = x.code.orEmpty().substringBefore('-').lowercase()
            val base = s.subtitles.filter { !it.url.isNullOrEmpty() && it.url?.contains("tlang=") != true }
            val sub = base.filter { lang(it) == l }.minByOrNull { if (it.autoGenerated == true) 1 else 0 }
                ?: base.minByOrNull { if (it.autoGenerated == true) 0 else 1 }?.let { b ->
                    val u = b.url!!; Subtitle(u + (if (u.contains('?')) "&" else "?") + "tlang=" + l, b.mimeType, java.util.Locale.forLanguageTag(l).displayLanguage + " (traduit)", l, true) }
                ?: continue
            val got = sub.url?.let { SubFetch.text(it, sub.mimeType) } ?: continue
            val name = free("sub_$l", if (got.second.contains("vtt")) "vtt" else subExt(sub)); val f = File(tmp, name)
            f.writeText(got.first)
            out += f to name
            subs.put(JSONObject().put("f", name).put("code", sub.code.orEmpty()).put("name", sub.name.orEmpty())
                .put("auto", sub.autoGenerated == true).put("mime", got.second).put("spoken", false))
            subLangs += l
        }
        meta.put("audios", have).put("subs", subs).put("vsync", (meta.optString("vsync").split(",").filter { it.isNotEmpty() } + want).distinct().sorted().joinToString(","))
        GhBackup.addAssets(this, id, out, meta) { pct -> progress(id, "☁ $title", "GitHub · envoi", 60 + pct * 39 / 100) }
        tmp.deleteRecursively()
        synchronized(this) { ghSynced++; ghAdded += out.size }
        return true
    }

    // ------------------------------------------------------------------ sauvegarde GitHub (dépôt privé)
    private fun upload(id: String, title0: String) {
        val job = GhBackup.jobs[id] ?: GhBackup.Job().also { GhBackup.jobs[id] = it }
        val title = OfflineVideos.meta(this, id)?.optString("title")?.ifEmpty { null } ?: title0
        try {
            if (!OfflineVideos.isDone(this, id)) throw IOException(OfflineVideos.jobs[id]?.msg?.ifEmpty { null } ?: "téléchargement impossible")
            job.status = "up"; job.pct = 0
            GhBackup.upload(this, id) { step, pct ->
                job.pct = pct.coerceIn(0, 99)
                val now = System.currentTimeMillis()
                if (now - lastNotif > 700) { lastNotif = now; nm.notify(NOTIF, notif("☁ " + title.ifEmpty { "Vidéo" }, "GitHub · $step · ${job.pct} %", job.pct)) }
            }
            GhBackup.jobs.remove(id)
            nm.notify(NOTIF + 1, Notification.Builder(this, CH).setSmallIcon(android.R.drawable.stat_sys_upload_done)
                .setContentTitle("Sauvegardée sur GitHub").setContentText(title).setAutoCancel(true).build())
        } catch (e: Throwable) {
            Log.w(TAG, "upload $id", e)
            job.status = "err"; job.msg = e.message ?: e.javaClass.simpleName
            done(title, false, "GitHub : " + job.msg)
        }
    }

    private fun frac(bytes: Long, len: Long, posMs: Long, durMs: Long): Double = when {
        len > 0 -> bytes.toDouble() / len
        durMs > 0 -> posMs.toDouble() / durMs
        else -> 0.0
    }.coerceIn(0.0, 1.0)

    /** Piste vidéo seule ≤ 720p, en MP4/H.264 de préférence (lecture matérielle partout). */
    private fun pickVideo(list: List<PipedStream>): PipedStream? {
        val ok = list.filter { (it.height ?: 0) in 1..720 }.ifEmpty { list }
        return ok.sortedWith(compareByDescending<PipedStream> { it.height ?: 0 }
            .thenByDescending { if (it.mimeType?.startsWith("video/mp4") == true && it.codec?.startsWith("avc") == true) 1 else 0 }
            .thenByDescending { it.bitrate ?: 0 }).firstOrNull()
    }

    /** Nom lisible d'une voix : langue + (originale / doublée). */
    private fun voiceName(a: PipedStream, origLang: String?): String {
        val l = audioLang(a, origLang)
        val name = l?.let { java.util.Locale.forLanguageTag(it).getDisplayLanguage(java.util.Locale.FRENCH).replaceFirstChar { c -> c.uppercase() } } ?: "Voix"
        return name + if (a.audioTrackType == null || a.audioTrackType == "ORIGINAL") " (originale)" else ""
    }

    /**
     * Voix à télécharger. « langs:fr,en » : une voix par langue trouvée parmi celles-ci (la voix d'origine si aucune) ;
     * plusieurs clés séparées par « | » : chacune de ces voix ; sinon une seule voix (pickAudio).
     */
    private fun pickAudios(list: List<PipedStream>, key: String?, origLang: String?): List<PipedStream> {
        if (key != null && key.startsWith("langs:")) {
            val out = key.removePrefix("langs:").split(",").map { it.trim().lowercase() }.filter { it.isNotEmpty() }.distinct()
                .mapNotNull { l -> pickAudio(list, "lang:$l", origLang)?.takeIf { audioLang(it, origLang) == l } }.distinctBy { audioKey(it) }
            return out.ifEmpty { listOfNotNull(pickAudio(list, null, origLang)) }
        }
        if (key != null && key.contains('|')) return key.split('|').filter { it.isNotEmpty() }.mapNotNull { pickAudio(list, it, origLang) }.distinctBy { audioKey(it) }
        return listOfNotNull(pickAudio(list, key, origLang))
    }

    /** Meilleure piste audio d'origine (pas doublée), M4A de préférence. */
    private fun pickAudio(list: List<PipedStream>, key: String?, origLang: String?): PipedStream? {
        // « lang:fr,en » : voix dans la langue de l'appli, sinon en anglais, sinon la voix d'origine
        if (key != null && key.startsWith("lang:")) {
            for (l in key.removePrefix("lang:").split(",").map { it.trim().lowercase() }.filter { it.isNotEmpty() }) {
                val m = list.filter { audioLang(it, origLang) == l && it.isDrc != true }
                if (m.isNotEmpty()) return m.sortedWith(compareByDescending<PipedStream> { if (it.audioTrackType == null || it.audioTrackType == "ORIGINAL") 1 else 0 }
                    .thenByDescending { if (it.mimeType?.startsWith("audio/mp4") == true) 1 else 0 }.thenByDescending { it.bitrate ?: 0 }).first()
            }
            return pickAudio(list, null, origLang)
        }
        if (key != null) list.filter { audioKey(it) == key && it.isDrc != true }.ifEmpty { list.filter { audioKey(it) == key } }
            .sortedWith(compareByDescending<PipedStream> { if (it.mimeType?.startsWith("audio/mp4") == true) 1 else 0 }.thenByDescending { it.bitrate ?: 0 })
            .firstOrNull()?.let { return it }
        val orig = list.filter { (it.audioTrackType == null || it.audioTrackType == "ORIGINAL") && it.isDrc != true }.ifEmpty { list }
        return orig.sortedWith(compareByDescending<PipedStream> { if (it.mimeType?.startsWith("audio/mp4") == true) 1 else 0 }
            .thenByDescending { it.bitrate ?: 0 }).firstOrNull()
    }

    private fun ext(mime: String?, def: String) = when {
        mime == null -> def
        mime.contains("webm") -> "webm"
        mime.startsWith("audio/mp4") -> "m4a"
        mime.startsWith("video/mp4") -> "mp4"
        else -> def
    }

    private fun subExt(s: Subtitle) = when {
        s.mimeType?.contains("vtt") == true -> "vtt"
        s.mimeType?.contains("srt") == true || s.mimeType?.contains("subrip") == true -> "srt"
        else -> "ttml"
    }

    /** Adresse directe : par plages d'octets ; sinon (ou si refusée) : flux SABR segment par segment. */
    private fun fetchStream(id: String, streams: Streams, s: PipedStream, out: File, onProgress: (Long, Long) -> Unit) {
        val url = s.url
        val sabr = streams.serverAbrStreamingUrl != null && streams.videoPlaybackUstreamerConfig != null && s.itag != null
        if (url != null && url.startsWith("http")) {
            try { rangeDownload(id, url, s.contentLength, out, onProgress); return } catch (e: Cancelled) { throw e } catch (e: IOException) {
                if (!sabr) throw e
                Log.w(TAG, "direct download failed, SABR", e)
            }
        }
        if (!sabr) throw IOException("aucun flux téléchargeable")
        sabrDownload(id, streams, s, out, onProgress)
    }

    private fun rangeDownload(id: String, url: String, len: Long, out: File, onProgress: (Long, Long) -> Unit) {
        val job = OfflineVideos.jobs[id]
        out.delete()
        FileOutputStream(out).use { fo ->
            var done = 0L
            val buf = ByteArray(64 * 1024)
            while (len <= 0 || done < len) {
                if (job?.cancelled == true) throw Cancelled()
                val end = if (len > 0) minOf(len - 1, done + CHUNK - 1) else done + CHUNK - 1
                val req = Request.Builder().url(url).header("Range", "bytes=$done-$end").build()
                var got = 0L
                var whole = false
                var tries = 0
                while (true) {
                    try {
                        http.newCall(req).execute().use { r ->
                            if (r.code !in 200..299) throw IOException("HTTP ${r.code}")
                            whole = r.code == 200   // plage ignorée : fichier entier
                            r.body.byteStream().use { ins ->
                                while (true) {
                                    if (job?.cancelled == true) throw Cancelled()
                                    val n = ins.read(buf)
                                    if (n < 0) break
                                    fo.write(buf, 0, n); got += n; done += n
                                    onProgress(done, 0)
                                }
                            }
                        }
                        break
                    } catch (e: Cancelled) { throw e } catch (e: IOException) {
                        if (++tries >= 3 || got > 0 || e.message?.startsWith("HTTP 4") == true) throw e
                        Thread.sleep(1500L * tries)
                    }
                }
                if (whole || got == 0L || (len <= 0 && got < CHUNK)) break
            }
            if (len > 0 && done < len) throw IOException("téléchargement incomplet")
        }
    }

    /** Repris de SabrDownloadProvider (LibreTube) : segment d'initialisation puis segments jusqu'au dernier. */
    private fun sabrDownload(id: String, streams: Streams, s: PipedStream, out: File, onProgress: (Long, Long) -> Unit) {
        val job = OfflineVideos.jobs[id]
        val client = SabrClient(SabrManifest(id, streams))
        val rep = Representation(s)
        client.selectFormat(rep)
        out.delete()
        FileOutputStream(out).use { fo ->
            var pos = 0L
            var bytes = 0L
            val init = client.getNextSegment(PlaybackRequest.initRequest(rep.formatId(), pos, 1f))
                ?: throw IOException("SABR : pas de segment d'initialisation")
            init.data.forEach { fo.write(it); bytes += it.size }
            var next = init.sequenceNumber + 1
            var fails = 0
            while (true) {
                if (job?.cancelled == true) throw Cancelled()
                val seg = client.getNextSegment(PlaybackRequest(rep.formatId(), pos, 1f, next, pos, emptyList()))
                if (seg == null) {
                    if (++fails >= 4) throw IOException("SABR : segment $next introuvable")
                    Thread.sleep(1000L * fails); continue
                }
                fails = 0
                seg.data.forEach { fo.write(it); bytes += it.size }
                next = seg.sequenceNumber + 1
                pos += seg.duration
                onProgress(bytes, pos)
                val end = client.getEndSegmentNumber(rep.formatId())
                if (end == null || next >= end) break
            }
        }
    }

    /** Langue parlée : langue de la piste audio d'origine, sinon celle des sous-titres générés automatiquement par YouTube. */
    private fun spokenLang(streams: Streams, audio: PipedStream): String? {
        audio.audioTrackLocale?.takeIf { it.isNotBlank() }?.let { return it.substringBefore('-').lowercase() }
        return streams.subtitles.firstOrNull { it.autoGenerated == true && it.url?.contains("tlang=") != true && !it.code.isNullOrBlank() }
            ?.code?.substringBefore('-')?.lowercase()
    }

    private fun get(url: String, out: File) {
        http.newCall(Request.Builder().url(url).build()).execute().use { r ->
            if (r.code !in 200..299) throw IOException("HTTP ${r.code}")
            out.outputStream().use { r.body.byteStream().copyTo(it) }
        }
    }

    companion object {
        private const val TAG = "MyCertifDownload"
        private const val CH = "video-dl"
        private const val NOTIF = 7301
        private const val CHUNK = 10L * 1024 * 1024
        const val A_START = "start"
        const val A_CANCEL = "cancel"
        const val A_UP = "upload"
        const val A_SYNC = "sync"
        @Volatile private var ghRunning = false

        /** Ajoute les voix et sous-titres (langues « fr,en ») qui manquent aux vidéos déjà téléchargées. */
        @JvmOverloads fun syncVoices(ctx: Context, langs: String, ids: String = "", auto: Boolean = false) {
            ctx.startForegroundService(Intent(ctx, VideoDownloadService::class.java).setAction(A_SYNC).putExtra("langs", langs).putExtra("ids", ids).putExtra("auto", auto))
        }
        /** Vidéos hors ligne pas encore synchronisées dans ces langues (sans rien lancer s'il n'y en a pas). */
        fun needSync(ctx: Context, langs: String): Boolean = OfflineVideos.ids(ctx).any { !synced(OfflineVideos.meta(ctx, it), langs) }
        /** Les langues demandées ont déjà été synchronisées pour cette vidéo. */
        fun synced(meta: JSONObject?, langs: String): Boolean {
            val done = meta?.optString("vsync").orEmpty().split(",").toSet()
            return langs.split(",").filter { it.isNotEmpty() }.all { it in done }
        }

        /** Envoi sur le dépôt GitHub privé (téléchargement d'abord si la vidéo n'est pas encore sur l'appareil). */
        fun upload(ctx: Context, id: String, title: String, audio: String?) {
            if (!VideoActivity.validId(id)) return
            ctx.startForegroundService(Intent(ctx, VideoDownloadService::class.java).setAction(A_UP).putExtra("id", id)
                .putExtra("title", title).putExtra("audio", audio.orEmpty()))
        }

        fun start(ctx: Context, id: String, title: String) {
            if (!VideoActivity.validId(id)) return
            if (OfflineVideos.jobs[id]?.status.let { it == "queued" || it == "dl" }) return
            val i = Intent(ctx, VideoDownloadService::class.java).setAction(A_START).putExtra("id", id).putExtra("title", title)
            ctx.startForegroundService(i)
        }

        fun start(ctx: Context, id: String, title: String, audio: String?, subs: String?) {
            if (!VideoActivity.validId(id)) return
            if (OfflineVideos.jobs[id]?.status.let { it == "queued" || it == "dl" }) return
            val i = Intent(ctx, VideoDownloadService::class.java).setAction(A_START).putExtra("id", id).putExtra("title", title)
                .putExtra("audio", audio.orEmpty())
            if (subs != null) i.putExtra("subs", subs)
            ctx.startForegroundService(i)
        }

        /** Langue des sous-titres générés automatiquement = langue parlée dans la voix d'origine. */
        fun autoLang(st: Streams) = st.subtitles.firstOrNull { it.autoGenerated == true && it.url?.contains("tlang=") != true && !it.code.isNullOrBlank() }
            ?.code?.substringBefore('-')?.lowercase()
        fun audioLang(a: PipedStream, origLang: String?) = a.audioTrackLocale?.takeIf { it.isNotBlank() }?.substringBefore('-')?.lowercase()
            ?: if (a.audioTrackType == null || a.audioTrackType == "ORIGINAL") origLang else null
        fun audioKey(s: PipedStream) = s.audioTrackId?.takeIf { it.isNotBlank() } ?: "orig"
        fun subKey(s: Subtitle) = s.code.orEmpty() + "|" + (if (s.autoGenerated == true) "a" else "m") + (if (s.url?.contains("tlang=") == true) "|t" else "")

        /**
         * Choix proposés avant un téléchargement : voix (pistes audio : originale, doublages) et sous-titres.
         * JSON { t, audios:[{ k, l, orig }], subs:[{ k, l, code, auto, tr, spoken }], spoken }
         */
        fun options(id: String): String {
            val st = PlayerActivity.fetch(id)
            val audios = JSONArray(); val seen = HashSet<String>()
            for (a in st.audioStreams.sortedByDescending { if (it.audioTrackType == null || it.audioTrackType == "ORIGINAL") 1 else 0 }) {
                val k = audioKey(a); if (!seen.add(k)) continue
                val orig = a.audioTrackType == null || a.audioTrackType == "ORIGINAL"
                val loc = a.audioTrackLocale?.let { java.util.Locale.forLanguageTag(it).getDisplayLanguage(java.util.Locale.FRENCH) }?.takeIf { it.isNotBlank() }
                val l = (a.audioTrackName?.takeIf { it.isNotBlank() } ?: loc ?: "Voix d'origine") + (if (orig && a.audioTrackName != null) " (originale)" else "")
                audios.put(JSONObject().put("k", k).put("l", l).put("orig", orig).put("lang", audioLang(a, autoLang(st)) ?: ""))
            }
            val origAudio = st.audioStreams.firstOrNull { it.audioTrackType == null || it.audioTrackType == "ORIGINAL" }
            val spoken = origAudio?.audioTrackLocale?.substringBefore('-')?.lowercase()
                ?: st.subtitles.firstOrNull { it.autoGenerated == true && it.url?.contains("tlang=") != true }?.code?.substringBefore('-')?.lowercase()
            val subs = JSONArray(); val sk = HashSet<String>()
            for (x in st.subtitles.filter { !it.url.isNullOrEmpty() }) {
                val k = subKey(x); if (!sk.add(k)) continue
                val lg = x.code.orEmpty().substringBefore('-').lowercase()
                val l = (x.name?.takeIf { it.isNotBlank() } ?: x.code ?: "?") + if (x.autoGenerated == true && x.url?.contains("tlang=") != true) " (auto)" else ""
                subs.put(JSONObject().put("k", k).put("l", l).put("code", x.code.orEmpty()).put("auto", x.autoGenerated == true)
                    .put("tr", x.url?.contains("tlang=") == true).put("spoken", spoken != null && lg == spoken))
            }
            return JSONObject().put("ok", true).put("t", st.title).put("audios", audios).put("subs", subs).put("spoken", spoken ?: "").toString()
        }

        fun cancel(ctx: Context, id: String) {
            OfflineVideos.jobs[id]?.cancelled = true
        }
    }
}
