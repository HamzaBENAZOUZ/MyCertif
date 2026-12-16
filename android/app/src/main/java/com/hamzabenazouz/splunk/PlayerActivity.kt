package com.hamzabenazouz.splunk

import android.app.Activity
import android.content.Intent
import android.content.pm.ActivityInfo
import android.graphics.Color
import android.os.Bundle
import android.view.Gravity
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.ProgressBar
import android.widget.TextView
import android.widget.Toast
import androidx.annotation.OptIn
import androidx.core.net.toUri
import android.net.Uri
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.Format
import androidx.media3.common.MediaItem
import androidx.media3.common.MimeTypes
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.TrackSelectionParameters
import androidx.media3.common.TrackSelectionOverride
import androidx.media3.common.Tracks
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DataSource
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.datasource.FileDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.hls.HlsMediaSource
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.exoplayer.source.MediaSource
import androidx.media3.exoplayer.source.MergingMediaSource
import androidx.media3.exoplayer.source.ProgressiveMediaSource
import androidx.media3.extractor.ExtractorsFactory
import androidx.media3.extractor.text.DefaultSubtitleParserFactory
import androidx.media3.extractor.text.SubtitleExtractor
import androidx.media3.common.text.Cue
import androidx.media3.common.text.CueGroup
import androidx.media3.ui.CaptionStyleCompat
import androidx.media3.ui.PlayerView
import androidx.media3.ui.SubtitleView
import android.widget.LinearLayout
import com.github.libretube.api.obj.Subtitle
import org.json.JSONObject
import java.io.File
import com.github.libretube.LibreTubeApp
import com.github.libretube.api.obj.PipedStream
import com.github.libretube.api.obj.Streams
import com.github.libretube.api.poToken.PoTokenGenerator
import com.github.libretube.player.SabrMediaSource
import com.github.libretube.player.manifest.SabrManifest
import com.github.libretube.util.NewPipeDownloaderImpl
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.withContext
import org.schabi.newpipe.extractor.NewPipe
import org.schabi.newpipe.extractor.localization.ContentCountry
import org.schabi.newpipe.extractor.localization.Localization
import org.schabi.newpipe.extractor.services.youtube.extractors.YoutubeStreamExtractor
import org.schabi.newpipe.extractor.stream.AudioStream
import org.schabi.newpipe.extractor.stream.StreamInfo
import org.schabi.newpipe.extractor.stream.StreamType
import org.schabi.newpipe.extractor.stream.VideoStream

/**
 * Lecteur « LibreTube intégré » des vidéos référencées (js/videos.js) : la vidéo est extraite avec NewPipeExtractor
 * (version de LibreTube) et lue avec ExoPlayer, en flux SABR comme LibreTube (code repris dans com.github.libretube,
 * GPL-3.0), sinon en HLS. En cas d'échec, l'écran du lecteur YouTube intégré (VideoActivity) prend le relais.
 */
@OptIn(UnstableApi::class)
class PlayerActivity : Activity() {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private var player: ExoPlayer? = null
    private lateinit var root: FrameLayout
    private lateinit var view: PlayerView
    private lateinit var status: TextView
    private lateinit var spinner: ProgressBar
    private var id = ""
    private var start = 0
    private var title = ""
    private var fellBack = false
    private var offline = false
    private lateinit var dlBtn: TextView
    private lateinit var bar: LinearLayout
    private var resumed = false
    private val tv by lazy { packageManager.hasSystemFeature(android.content.pm.PackageManager.FEATURE_LEANBACK) || (getSystemService(UI_MODE_SERVICE) as android.app.UiModeManager).currentModeType == android.content.res.Configuration.UI_MODE_TYPE_TELEVISION }
    private val ticker = android.os.Handler(android.os.Looper.getMainLooper())
    // playlist (js/videos.js) : vidéos suivantes, lancées toutes seules à la fin de celle-ci
    private var queue: ArrayList<String> = arrayListOf()
    private var qtitles: ArrayList<String> = arrayListOf()
    private var qi = 0
    // vérification des sous-titres : une piste choisie qui n'affiche rien est remplacée par une piste générée automatiquement
    private val subCheck = android.os.Handler(android.os.Looper.getMainLooper())
    private var cueSeen = false
    private var silentMs = 0L
    private var wantChecked = false
    private var noSubSaid = false
    private var curText: String? = null
    private val triedText = HashSet<String>()

    // transcription en direct (vidéo sans aucun sous-titre) et choix de la voix (plusieurs pistes audio téléchargées)
    private lateinit var capText: TextView
    private lateinit var capChip: TextView
    private lateinit var voiceChip: TextView
    private var audioNames: List<String> = emptyList()
    private var audioLangs: List<String> = emptyList()
    private var audioApplied = false
    private val captions by lazy {
        LiveCaptions(this, { t -> capText.text = t; capText.visibility = if (t.isEmpty()) View.GONE else View.VISIBLE; capPaint() }) { msg, unsupported ->
            capPaint()
            if (msg == "perm") {
                Toast.makeText(this, "Android demande l'accès au micro pour la reconnaissance vocale : seul le son de la vidéo est utilisé.", Toast.LENGTH_LONG).show()
                requestPermissions(arrayOf(android.Manifest.permission.RECORD_AUDIO), 21)
            } else Toast.makeText(this, msg + if (unsupported) " Active plutôt les « Sous-titres instantanés » d'Android (Paramètres > Accessibilité)." else "", Toast.LENGTH_LONG).show()
        }
    }
    private fun capPaint() { if (::capChip.isInitialized) capChip.text = if (captions.active) "🎙 Transcription ✓" else "🎙 Transcrire" }
    private fun capLang(): String {
        val p = player
        val a = p?.currentTracks?.groups?.firstOrNull { it.type == C.TRACK_TYPE_AUDIO && it.isSelected }?.let { g ->
            (0 until g.length).firstOrNull { g.isTrackSelected(it) }?.let { g.getTrackFormat(it).language } }
        return a?.takeIf { it.isNotBlank() && it != "und" } ?: transLang ?: prefs.getString("lang", "fr") ?: "fr"
    }
    private var transLang: String? = null
    private fun capToggle() {
        if (captions.active) { captions.stop(); capPaint(); return }
        captions.start(capLang()); capPaint()
        if (captions.active) Toast.makeText(this, "Transcription automatique du son de la vidéo (" + capLang() + ").", Toast.LENGTH_SHORT).show()
    }
    override fun onRequestPermissionsResult(requestCode: Int, permissions: Array<out String>, grantResults: IntArray) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == 21 && grantResults.firstOrNull() == android.content.pm.PackageManager.PERMISSION_GRANTED) { captions.start(capLang()); capPaint() }
    }
    /** Voix : celles du lecteur (téléchargées ou du flux) + les autres voix proposées par YouTube, à ajouter. */
    private fun voiceDialog() {
        val p = player ?: return
        val groups = p.currentTracks.groups.filter { it.type == C.TRACK_TYPE_AUDIO }
        val local = groups.mapIndexed { i, g -> audioNames.getOrNull(i) ?: g.getTrackFormat(0).label ?: g.getTrackFormat(0).language ?: "Voix ${i + 1}" }
        Toast.makeText(this, "Recherche des voix proposées par YouTube…", Toast.LENGTH_SHORT).show()
        scope.launch {
            val o = try { JSONObject(withContext(Dispatchers.IO) { VideoDownloadService.options(id) }) } catch (_: Throwable) { null }
            if (isFinishing) return@launch
            val have = audioLangs.filter { it.isNotEmpty() }.toSet()
            val remote = o?.optJSONArray("audios")?.let { a -> (0 until a.length()).map { a.getJSONObject(it) } }.orEmpty()
                .filter { offline && it.optString("lang").isNotEmpty() && it.optString("lang") !in have || !offline && groups.size < 2 }
                .filter { offline || it.optString("lang") != (groups.firstOrNull()?.getTrackFormat(0)?.language ?: "").substringBefore('-') }
            val labels = local + remote.map { (if (offline) "⬇ Ajouter : " else "⬇ Télécharger avec : ") + it.optString("l") }
            if (labels.isEmpty()) { Toast.makeText(this@PlayerActivity, "Aucune autre voix pour cette vidéo.", Toast.LENGTH_LONG).show(); return@launch }
            val cur = groups.indexOfFirst { it.isSelected }
            android.app.AlertDialog.Builder(this@PlayerActivity).setTitle(if (remote.isEmpty() && local.size < 2) "Une seule voix pour cette vidéo" else "Voix")
                .setSingleChoiceItems(labels.toTypedArray(), cur) { d, w ->
                    d.dismiss()
                    if (w < local.size) { if (local.size > 1) selectVoice(w); return@setSingleChoiceItems }
                    val r = remote[w - local.size]
                    if (offline) {
                        VideoDownloadService.syncVoices(this@PlayerActivity, r.optString("lang"), id)
                        Toast.makeText(this@PlayerActivity, "Ajout de la voix « ${r.optString("l")} » : rouvre la vidéo quand la notification dit que c'est fini.", Toast.LENGTH_LONG).show()
                    } else {
                        val dl = (prefLangs() + listOf("fr", "en")).distinct()
                        VideoDownloadService.start(this@PlayerActivity, id, title, r.optString("k"), org.json.JSONArray(listOf("lang:" + dl.joinToString(","))).toString())
                        Toast.makeText(this@PlayerActivity, "Téléchargement avec la voix « ${r.optString("l")} » lancé.", Toast.LENGTH_LONG).show()
                        ticker.postDelayed({ refreshDl() }, 400)
                    }
                }.setNegativeButton("Fermer", null).show()
        }
    }
    private fun selectVoice(i: Int) {
        val p = player ?: return
        val g = p.currentTracks.groups.filter { it.type == C.TRACK_TYPE_AUDIO }.getOrNull(i) ?: return
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon().setOverrideForType(TrackSelectionOverride(g.mediaTrackGroup, 0)).build()
        voiceChip.text = "🔊 " + (audioNames.getOrNull(i) ?: "Voix ${i + 1}")
    }

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        id = intent.getStringExtra("id").orEmpty()
        start = maxOf(0, intent.getIntExtra("start", 0))
        MainActivity.pendingVideo = null
        title = intent.getStringExtra("title").orEmpty()
        queue = intent.getStringArrayListExtra("queue") ?: arrayListOf()
        qtitles = intent.getStringArrayListExtra("qtitles") ?: arrayListOf()
        qi = intent.getIntExtra("qi", 0).coerceIn(0, maxOf(0, queue.size - 1))
        if (!VideoActivity.validId(id)) { finish(); return }
        if (queue.size > 1) getSharedPreferences("mycertif_queue", MODE_PRIVATE).edit()
            .putString("last", JSONObject().put("y", id).put("at", System.currentTimeMillis()).toString()).apply()
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        initEngine(applicationContext)

        root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        view = PlayerView(this).apply {
            setBackgroundColor(Color.BLACK)
            setShowNextButton(false)
            setShowPreviousButton(false)
            setShowSubtitleButton(true)
            setFullscreenButtonClickListener { full -> setFull(full) }
            setControllerVisibilityListener(PlayerView.ControllerVisibilityListener { v -> if (::bar.isInitialized) bar.visibility = v })
        }
        applySubStyle()
        root.addView(view, FrameLayout.LayoutParams(-1, -1))
        fineSpeedsInMenu()
        // boutons en haut à droite, visibles avec les commandes : style des sous-titres, téléchargement hors ligne
        bar = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL }
        // boutons utilisables à la télécommande (Google TV) : sélection visible, les commandes restent affichées
        fun chip(label: String, click: () -> Unit) = TextView(this).apply {
            text = label; setTextColor(Color.WHITE); textSize = if (tv) 17f else 14f; setPadding(28, 18, 28, 18)
            background = android.graphics.drawable.StateListDrawable().apply {
                addState(intArrayOf(android.R.attr.state_focused), android.graphics.drawable.GradientDrawable().apply { setColor(0xFF1E88E5.toInt()); setStroke(4, Color.WHITE); cornerRadius = 12f })
                addState(intArrayOf(), android.graphics.drawable.ColorDrawable(0x99000000.toInt()))
            }
            isFocusable = true
            setOnFocusChangeListener { _, f -> if (f) view.showController() }
            setOnClickListener { click() }
        }
        speedChip = chip(speedLabel(prefs.getFloat("speed", 1f))) { speedDialog() }
        bar.addView(speedChip, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = 16 })
        bar.addView(chip("CC Sous-titres") { subsDialog() }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = 16 })
        bar.addView(chip("Aa") { subStyleDialog() }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = 16 })
        voiceChip = chip("🔊 Voix") { voiceDialog() }
        bar.addView(voiceChip, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = 16 })
        capChip = chip("🎙 Transcrire") { capToggle() }
        bar.addView(capChip, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = 16 })
        dlBtn = chip("⬇ Télécharger") { onDownloadTap() }
        bar.addView(dlBtn)
        if (queue.size > 1) {
            if (qi > 0) bar.addView(chip("⏮") { goQueue(qi - 1) }, LinearLayout.LayoutParams(-2, -2).apply { marginStart = 16 })
            bar.addView(chip("${qi + 1}/${queue.size}") { queueDialog() }, LinearLayout.LayoutParams(-2, -2).apply { marginStart = 16 })
            if (qi < queue.size - 1) bar.addView(chip("⏭ Suivante") { goQueue(qi + 1) }, LinearLayout.LayoutParams(-2, -2).apply { marginStart = 16 })
        }
        root.addView(bar, FrameLayout.LayoutParams(-2, -2, Gravity.TOP or Gravity.END).apply { setMargins(0, 24, 24, 0) })
        spinner = ProgressBar(this)
        root.addView(spinner, FrameLayout.LayoutParams(-2, -2, Gravity.CENTER))
        status = TextView(this).apply {
            setTextColor(Color.WHITE); textSize = 15f; setPadding(32, 32, 32, 32)
            text = (if (queue.size > 1) "${qi + 1}/${queue.size} · " else "") + (if (title.isNotEmpty()) title else "Chargement de la vidéo…")
        }
        root.addView(status, FrameLayout.LayoutParams(-1, -2, Gravity.TOP))
        capText = TextView(this).apply {
            setTextColor(Color.WHITE); textSize = 20f; setPadding(28, 12, 28, 12); gravity = Gravity.CENTER
            setBackgroundColor(0xB0000000.toInt()); maxLines = 3; visibility = View.GONE
        }
        root.addView(capText, FrameLayout.LayoutParams(-2, -2, Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply { setMargins(48, 0, 48, 150) })
        setContentView(root)
        refreshDl()
        load()
    }

    // ------------------------------------------------------------------ playlist
    private fun goQueue(n: Int) {
        if (n !in queue.indices || isFinishing) return
        saveResume()
        startActivity(Intent(this, PlayerActivity::class.java).putExtra("id", queue[n]).putExtra("start", 0)
            .putExtra("title", qtitles.getOrNull(n).orEmpty()).putStringArrayListExtra("queue", queue)
            .putStringArrayListExtra("qtitles", qtitles).putExtra("qi", n))
        finish()
    }

    private fun queueDialog() {
        val labels = queue.indices.map { "${it + 1}. " + (qtitles.getOrNull(it)?.takeIf { t -> t.isNotEmpty() } ?: queue[it]) }
        android.app.AlertDialog.Builder(this).setTitle("Playlist").setSingleChoiceItems(labels.toTypedArray(), qi) { d, w ->
            d.dismiss(); if (w != qi) goQueue(w)
        }.show()
    }

    // ------------------------------------------------------------------ sous-titres vérifiés
    private fun selectedText(p: Player): Tracks.Group? = p.currentTracks.groups.firstOrNull { it.type == C.TRACK_TYPE_TEXT && it.isSelected }
    private fun textKey(g: Tracks.Group) = g.mediaTrackGroup.getFormat(0).let { "${it.language}|${it.label}" }

    /** Toutes les 2 s pendant la lecture : sous-titres voulus mais absents, ou piste choisie qui n'affiche rien depuis 40 s. */
    private val checkSubs = object : Runnable {
        override fun run() {
            val p = player ?: return
            if (p.isPlaying && p.playbackState == Player.STATE_READY) {
                val g = selectedText(p)
                val want = if (userTextOff) "" else prefLangs().first()
                if (g == null) {
                    if (want.isNotEmpty() && !wantChecked) {
                        wantChecked = true
                        pickAuto(p, want, "Sous-titres « $want » introuvables : sous-titres générés automatiquement.")
                    }
                } else if (!cueSeen) {
                    silentMs += 2000
                    if (silentMs >= 20_000) {
                        silentMs = 0
                        triedText.add(textKey(g))
                        pickAuto(p, g.mediaTrackGroup.getFormat(0).language ?: want,
                            "Les sous-titres n'apparaissent pas : passage aux sous-titres générés automatiquement.")
                    }
                }
            }
            subCheck.postDelayed(this, 2000)
        }
    }

    /** Choisit la meilleure piste générée automatiquement (même langue, puis traduction automatique, puis autre). */
    private fun pickAuto(p: Player, lang: String, msg: String) {
        val l = lang.substringBefore('-').lowercase()
        val groups = p.currentTracks.groups.filter { it.type == C.TRACK_TYPE_TEXT && it.isSupported && textKey(it) !in triedText }
        fun score(g: Tracks.Group): Int {
            val f = g.mediaTrackGroup.getFormat(0)
            val same = f.language?.substringBefore('-')?.lowercase() == l
            val auto = f.label?.contains("(auto)") == true
            val tr = f.label?.contains("traduit") == true
            return when {
                same && auto && !tr -> 0
                same && tr -> 1
                same -> 2
                f.language?.startsWith("fr") == true && tr -> 3
                auto -> 4
                else -> 5
            }
        }
        val best = groups.minByOrNull { score(it) }
        if (best == null) {
            if (!noSubSaid) {
                noSubSaid = true
                if (LiveCaptions.supported(this) && !captions.active) {
                    Toast.makeText(this, "Aucun sous-titre pour cette vidéo : transcription automatique du son.", Toast.LENGTH_LONG).show()
                    captions.start(capLang()); capPaint()
                } else if (!captions.active) Toast.makeText(this, "Aucun sous-titre disponible pour cette vidéo. Les « Sous-titres instantanés » d'Android (Accessibilité) peuvent en générer.", Toast.LENGTH_LONG).show()
            }
            return
        }
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
            .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
            .setOverrideForType(TrackSelectionOverride(best.mediaTrackGroup, 0))
            .build()
        Toast.makeText(this, msg + " (" + (best.mediaTrackGroup.getFormat(0).label ?: "?") + ")", Toast.LENGTH_LONG).show()
    }

    // ------------------------------------------------------------------ hors ligne
    private fun onDownloadTap() {
        val st = JSONObject(OfflineVideos.state(this, id)).optString("s")
        when (st) {
            "done" -> Toast.makeText(this, if (offline) "Lecture hors ligne (vidéo téléchargée)." else "Déjà disponible hors ligne. Supprime-la depuis la carte de la vidéo.", Toast.LENGTH_LONG).show()
            "queued", "dl" -> { VideoDownloadService.cancel(this, id); Toast.makeText(this, "Téléchargement annulé.", Toast.LENGTH_SHORT).show() }
            else -> {
                if (android.os.Build.VERSION.SDK_INT >= 33 &&
                    checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED)
                    requestPermissions(arrayOf("android.permission.POST_NOTIFICATIONS"), 13)
                chooseAndDownload()
            }
        }
        ticker.postDelayed({ refreshDl() }, 400)
    }

    /** Voix et sous-titres à télécharger, choisis quand la vidéo en propose plusieurs. */
    /** Langue de l'appli puis anglais (choix par défaut des voix et sous-titres). */
    private fun prefLangs(): List<String> = (prefs.getString("lang", "fr") ?: "fr").let { if (it == "en") listOf("en") else listOf(it, "en") }

    private fun chooseAndDownload() {
        Toast.makeText(this, "Analyse de la vidéo…", Toast.LENGTH_SHORT).show()
        scope.launch {
            val o = try { JSONObject(withContext(Dispatchers.IO) { VideoDownloadService.options(id) }) } catch (e: Throwable) { null }
            if (isFinishing) return@launch
            val audios = o?.optJSONArray("audios"); val subs = o?.optJSONArray("subs")
            val na = audios?.length() ?: 0; val ns = subs?.length() ?: 0
            fun go(audio: String?, keys: List<String>?) {
                VideoDownloadService.start(this@PlayerActivity, id, title, audio, keys?.let { org.json.JSONArray(it).toString() })
                Toast.makeText(this@PlayerActivity, "Téléchargement lancé (vidéo 720p max" + (if (keys == null || keys.isNotEmpty()) " + sous-titres)." else ")."), Toast.LENGTH_SHORT).show()
                ticker.postDelayed({ refreshDl() }, 400)
            }
            val dl = (prefLangs() + listOf("fr", "en")).distinct()
            val defAudio = "langs:" + dl.joinToString(","); val defSubs = listOf("lang:" + dl.joinToString(","))
            fun pickSubs(audio: String?) {
                if (ns <= 1) return go(audio, defSubs)
                val labels = (0 until ns).map { subs!!.getJSONObject(it).let { x -> x.optString("l") + if (x.optBoolean("spoken")) " · langue parlée" else "" } }
                // par défaut : sous-titres dans la langue de l'appli, sinon en anglais (manuels, puis auto, puis traduits)
                val sl = (0 until ns).map { subs!!.getJSONObject(it) }
                fun rank(x: JSONObject, l: String) = if (x.optString("code").substringBefore('-').lowercase() != l) 99
                    else if (x.optBoolean("tr")) 2 else if (x.optBoolean("auto")) 1 else 0
                // français et anglais cochés par défaut (la meilleure piste de chaque langue)
                val best = dl.mapNotNull { l -> sl.indices.filter { rank(sl[it], l) < 99 }.minByOrNull { rank(sl[it], l) } }.toSet()
                val checked = BooleanArray(ns) { it in best }
                android.app.AlertDialog.Builder(this@PlayerActivity).setTitle("Sous-titres à télécharger")
                    .setMultiChoiceItems(labels.toTypedArray(), checked) { _, w, c -> checked[w] = c }
                    .setPositiveButton("Télécharger") { _, _ -> go(audio, (0 until ns).filter { checked[it] }.map { subs!!.getJSONObject(it).optString("k") }) }
                    .setNegativeButton("Annuler", null).show()
            }
            if (na <= 1) return@launch pickSubs(defAudio)
            val labels = (0 until na).map { audios!!.getJSONObject(it).optString("l") }
            val al = (0 until na).map { audios!!.getJSONObject(it).optString("lang") }
            // voix française et anglaise cochées par défaut (sinon la voix d'origine)
            var def = dl.mapNotNull { l -> al.indexOf(l).takeIf { it >= 0 } }.toSet()
            if (def.isEmpty()) def = setOf((0 until na).firstOrNull { audios!!.getJSONObject(it).optBoolean("orig") } ?: 0)
            val ac = BooleanArray(na) { it in def }
            android.app.AlertDialog.Builder(this@PlayerActivity).setTitle("Voix à télécharger")
                .setMultiChoiceItems(labels.toTypedArray(), ac) { _, w, c -> ac[w] = c }
                .setPositiveButton("Suivant") { _, _ ->
                    val keys = (0 until na).filter { ac[it] }.map { audios!!.getJSONObject(it).optString("k") }
                    pickSubs(if (keys.size > 1) keys.joinToString("|") + "|" else keys.firstOrNull() ?: "")
                }
                .setNegativeButton("Annuler", null).show()
        }
    }

    private fun refreshDl() {
        ticker.removeCallbacksAndMessages(null)
        val o = JSONObject(OfflineVideos.state(this, id))
        val busy = o.optString("s") == "queued" || o.optString("s") == "dl"
        dlBtn.text = when (o.optString("s")) {
            "done" -> "✓ Hors ligne"
            "queued" -> "⬇ En attente… ✕"
            "dl" -> "⬇ ${o.optInt("p")} % ✕"
            "err" -> "⬇ Réessayer"
            else -> "⬇ Télécharger"
        }
        if (busy) ticker.postDelayed({ refreshDl() }, 1000)
    }

    /** Fichiers à lire : la vidéo puis chaque voix (meta « audios » depuis 3.83, sinon « audio »). Note aussi leurs noms et langues. */
    private fun audioFiles(m: JSONObject, withVideo: Boolean): List<String> {
        val a = m.optJSONArray("audios")
        val list = if (a != null && a.length() > 0) (0 until a.length()).map { a.getJSONObject(it) } else listOf(JSONObject().put("f", m.optString("audio")))
        audioNames = list.map { it.optString("l").ifEmpty { it.optString("lang").ifEmpty { "Voix" } } }
        audioLangs = list.map { it.optString("lang") }
        transLang = m.optString("spoken").ifEmpty { null }
        return (if (withVideo) listOf(m.optString("video")) else emptyList()) + list.map { it.optString("f") }
    }

    /** Sous-titres hors ligne : les auto « déroulants » réécrits en blocs de deux lignes, hors du fil principal (fichier de 4 h = 7 500 lignes). */
    private suspend fun offlineSubs(m: JSONObject): List<Pair<File, String>> = withContext(Dispatchers.IO) {
        val dir = OfflineVideos.dir(this@PlayerActivity, id)
        val subs = m.optJSONArray("subs")
        (0 until (subs?.length() ?: 0)).map { i ->
            val s = subs!!.getJSONObject(i)
            val f0 = File(dir, s.optString("f"))
            if (!f0.isFile) null else {
                val f = try { SubPager.file(f0, cacheDir) } catch (_: Throwable) { f0 }
                f to (if (f != f0) "text/vtt" else s.optString("mime"))
            }
        }.filterNotNull()
    }

    private fun playOffline(m: JSONObject, paged: List<Pair<File, String>>) {
        offline = true
        // plus de synchro automatique des voix à l'ouverture (batterie) : seulement avec le bouton « Synchroniser les voix »
        val dir = OfflineVideos.dir(this, id)
        val files: DataSource.Factory = FileDataSource.Factory()
        val p = newPlayer()
        val sources = mutableListOf<MediaSource>()
        for (n in audioFiles(m, true)) {
            val f = File(dir, n)
            if (n.isNotEmpty() && f.isFile)
                sources += ProgressiveMediaSource.Factory(files).createMediaSource(MediaItem.fromUri(Uri.fromFile(f)))
        }
        if (sources.isEmpty()) throw IllegalStateException("fichiers hors ligne absents")
        val subs = m.optJSONArray("subs")
        var k = 0
        for (i in 0 until (subs?.length() ?: 0)) {
            val s = subs!!.getJSONObject(i)
            if (!File(dir, s.optString("f")).isFile) continue
            val (f, mime) = paged.getOrNull(k++) ?: continue
            sources += subtitleSource(files, Uri.fromFile(f), Subtitle(f.path, mime, s.optString("name"), s.optString("code"), s.optBoolean("auto")))
        }
        p.setMediaSource(if (sources.size == 1) sources[0] else MergingMediaSource(*sources.toTypedArray()))
        // par défaut, sous-titres de la langue parlée de la vidéo (sauf si la langue choisie avant est disponible)
        val codes = (0 until (subs?.length() ?: 0)).map { subs!!.getJSONObject(it).optString("code").substringBefore('-').lowercase() }
        val pref = subPref().substringBefore('-').lowercase()
        val spoken = m.optString("spoken").ifEmpty {
            (0 until (subs?.length() ?: 0)).map { subs!!.getJSONObject(it) }.firstOrNull { it.optBoolean("auto") }?.optString("code").orEmpty()
        }.substringBefore('-').lowercase()
        val want = textWant(codes, pref, spoken)
        if (want != null) p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
            .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false).setPreferredTextLanguage(want).build()
        startPlayback(p)
    }

    /** Copie sauvegardée sur GitHub : mêmes fichiers que hors ligne, lus par l'API (jeton) avec OkHttp. */
    private fun playGitHub(m: JSONObject, urls: Map<String, String>) {
        if (title.isEmpty()) title = m.optString("title")
        val ds: DataSource.Factory = androidx.media3.datasource.okhttp.OkHttpDataSource.Factory(GhBackup.http)
            .setDefaultRequestProperties(mapOf("Accept" to "application/octet-stream"))
        val p = newPlayer()
        val sources = mutableListOf<MediaSource>()
        for (n in audioFiles(m, true)) {
            val u = urls[n] ?: continue
            sources += ProgressiveMediaSource.Factory(ds).createMediaSource(MediaItem.fromUri(u))
        }
        if (sources.isEmpty()) throw IllegalStateException("fichiers absents de la sauvegarde")
        val subs = m.optJSONArray("subs")
        val codes = mutableListOf<String>()
        for (i in 0 until (subs?.length() ?: 0)) {
            val x = subs!!.getJSONObject(i)
            val u = urls[x.optString("f")] ?: continue
            codes += x.optString("code").substringBefore('-').lowercase()
            sources += subtitleSource(ds, u.toUri(), Subtitle(u, x.optString("mime"), x.optString("name"), x.optString("code"), x.optBoolean("auto")))
        }
        p.setMediaSource(if (sources.size == 1) sources[0] else MergingMediaSource(*sources.toTypedArray()))
        val pref = subPref().substringBefore('-').lowercase()
        val spoken = m.optString("spoken").substringBefore('-').lowercase()
        val want = textWant(codes, pref, spoken)
        if (want != null) p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
            .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false).setPreferredTextLanguage(want).build()
        Toast.makeText(this, "Lecture depuis ta sauvegarde GitHub.", Toast.LENGTH_SHORT).show()
        startPlayback(p)
    }

    // ------------------------------------------------------------------ style des sous-titres (réglages gardés)
    private val prefs by lazy { getSharedPreferences("mycertif_player", MODE_PRIVATE) }
    private val positions = arrayOf("En bas" to "bottom", "Un peu plus haut" to "mid", "En haut" to "top", "Comme sur YouTube" to "orig")
    private val colors = arrayOf("Blanc" to Color.WHITE, "Jaune" to 0xFFFFEB3B.toInt(), "Cyan" to 0xFF4DD0E1.toInt(), "Vert" to 0xFF8BC34A.toInt(),
        "Orange" to 0xFFFFA21F.toInt(), "Rose" to 0xFFFF2E93.toInt())
    private val backs = arrayOf("Fond noir semi-transparent" to 0x99000000.toInt(), "Fond noir" to Color.BLACK, "Sans fond (contour)" to Color.TRANSPARENT)
    private val sizes = arrayOf("Petite" to 0.045f, "Normale" to 0.0533f, "Grande" to 0.065f, "Très grande" to 0.08f)

    private fun subStyleDialog() {
        val pos = prefs.getString("sub_pos", "bottom")
        val col = prefs.getInt("sub_color", Color.WHITE)
        val bg = prefs.getInt("sub_bg", 0x99000000.toInt())
        val size = prefs.getFloat("sub_size", 0.0533f)
        val items = arrayOf(
            "Position : " + (positions.firstOrNull { it.second == pos }?.first ?: "En bas"),
            "Couleur : " + (colors.firstOrNull { it.second == col }?.first ?: "Blanc"),
            "Fond : " + (backs.firstOrNull { it.second == bg }?.first ?: "Fond noir semi-transparent"),
            "Taille : " + (sizes.firstOrNull { it.second == size }?.first ?: "Normale"),
            "Activer ou choisir la langue (bouton CC)")
        android.app.AlertDialog.Builder(this).setTitle("Sous-titres").setItems(items) { _, w ->
            when (w) {
                0 -> pick("Position", positions.map { it.first }, positions.indexOfFirst { it.second == pos }) { prefs.edit().putString("sub_pos", positions[it].second).apply() }
                1 -> pick("Couleur", colors.map { it.first }, colors.indexOfFirst { it.second == col }) { prefs.edit().putInt("sub_color", colors[it].second).apply() }
                2 -> pick("Fond", backs.map { it.first }, backs.indexOfFirst { it.second == bg }) { prefs.edit().putInt("sub_bg", backs[it].second).apply() }
                3 -> pick("Taille", sizes.map { it.first }, sizes.indexOfFirst { it.second == size }) { prefs.edit().putFloat("sub_size", sizes[it].second).apply() }
                else -> view.showController()
            }
        }.show()
    }

    // vitesses fines (0,95 / 0,90 / 0,85) : le menu de Media3 passe directement de 1 à 0,75
    private lateinit var speedChip: TextView
    private val speeds = floatArrayOf(0.75f, 0.8f, 0.85f, 0.9f, 0.95f, 1f, 1.05f, 1.1f, 1.25f, 1.5f, 1.75f, 2f)
    private fun speedLabel(v: Float) = "⏱ " + (if (v == 1f) "1" else String.format(java.util.Locale.FRANCE, "%.2f", v).trimEnd('0').trimEnd(',')) + "×"
    private fun speedDialog() {
        val cur = player?.playbackParameters?.speed ?: prefs.getFloat("speed", 1f)
        val idx = speeds.indexOfFirst { Math.abs(it - cur) < 0.001f }
        android.app.AlertDialog.Builder(this).setTitle("Vitesse de lecture")
            .setSingleChoiceItems(speeds.map { speedLabel(it).removePrefix("⏱ ") }.toTypedArray(), idx) { d, w ->
                setSpeed(speeds[w]); d.dismiss()
            }.show()
    }
    /** Menu ⚙ > Vitesse de Media3 : ses valeurs (0,25 / 0,5 / 0,75…) sont figées dans le code ; on remplace sa liste par les vitesses fines. */
    private fun fineSpeedsInMenu() {
        try {
            val ctl = PlayerView::class.java.getDeclaredField("controller").apply { isAccessible = true }.get(view) ?: return
            val pcv = androidx.media3.ui.PlayerControlView::class.java
            val cls = Class.forName("androidx.media3.ui.PlayerControlView\$PlaybackSpeedAdapter")
            val k = cls.getDeclaredConstructor(pcv, Array<String>::class.java, FloatArray::class.java).apply { isAccessible = true }
            val labels = speeds.map { if (it == 1f) "Normal" else "x " + speedLabel(it).removePrefix("⏱ ").removeSuffix("×") }.toTypedArray()
            val ad = k.newInstance(ctl, labels, speeds)
            pcv.getDeclaredField("playbackSpeedAdapter").apply { isAccessible = true }.set(ctl, ad)
        } catch (e: Throwable) {
            android.util.Log.w("MyCertif", "vitesses du menu : " + e)
        }
    }
    private fun setSpeed(v: Float) {
        prefs.edit().putFloat("speed", v).apply()
        player?.setPlaybackSpeed(v)
        if (::speedChip.isInitialized) speedChip.text = speedLabel(v)
    }

    private fun pick(title: String, labels: List<String>, cur: Int, save: (Int) -> Unit) {
        android.app.AlertDialog.Builder(this).setTitle(title).setSingleChoiceItems(labels.toTypedArray(), cur) { d, w ->
            save(w); applySubStyle(); d.dismiss(); subStyleDialog()
        }.show()
    }

    private fun applySubStyle() {
        val sv: SubtitleView = view.subtitleView ?: return
        val bg = prefs.getInt("sub_bg", 0x99000000.toInt())
        sv.setApplyEmbeddedStyles(false)       // les couleurs et la police de YouTube ne remplacent pas le choix
        sv.setApplyEmbeddedFontSizes(false)
        sv.setStyle(CaptionStyleCompat(prefs.getInt("sub_color", Color.WHITE), bg, Color.TRANSPARENT,
            if (bg == Color.TRANSPARENT) CaptionStyleCompat.EDGE_TYPE_OUTLINE else CaptionStyleCompat.EDGE_TYPE_NONE, Color.BLACK, null))
        sv.setFractionalTextSize(prefs.getFloat("sub_size", 0.0533f))
        player?.let { sv.setCues(placeCues(it.currentCues.cues)) }
    }

    /** Les sous-titres YouTube arrivent souvent placés en haut : on les replace à la position choisie. */
    // HB : sous-titres auto de YouTube « déroulants » (la phrase lue remontait, la nouvelle arrivait dessous). On n'affiche que
    // des phrases nouvelles : jusqu'à deux lignes qui restent en place (la 2e s'ajoute sous la 1re), puis on repart d'un bloc vide.
    private var lastCueRaw: String? = null
    private var shownLines: List<String> = emptyList()
    private var lastCueShown: List<Cue> = emptyList()
    private fun latestCue(cues: List<Cue>): List<Cue> {
        val txt = cues.filter { it.bitmap == null && !it.text.isNullOrBlank() }
        if (txt.isEmpty()) return cues.filter { it.bitmap != null }
        val c = txt.last()
        val raw = c.text.toString()
        if (raw == lastCueRaw) return lastCueShown
        val prev = lastCueRaw?.split('\n')?.map { it.trim() }?.toSet() ?: emptySet()
        val lines = raw.split('\n').map { it.trim() }.filter { it.isNotEmpty() }
        var k = 0
        while (k < lines.size - 1 && lines[k] in prev) k++
        val fresh = lines.drop(k)
        shownLines = if (k > 0 && shownLines.size + fresh.size <= 2) shownLines + fresh else fresh
        val out = if (k == 0 && shownLines.size == lines.size) c else c.buildUpon().setText(shownLines.joinToString("\n")).build()
        lastCueRaw = raw
        lastCueShown = listOf(out)
        return lastCueShown
    }

    private fun placeCues(all: List<Cue>): List<Cue> {
        val cues = latestCue(all)
        val pos = prefs.getString("sub_pos", "bottom")
        if (pos == "orig") return cues
        // haut du bloc fixe (place pour 2 lignes) : la 1re ligne ne bouge pas quand la 2e arrive
        val line = when (pos) { "top" -> 0.06f; "mid" -> 0.66f; else -> 0.82f }
        val anchor = Cue.ANCHOR_TYPE_START
        // plusieurs lignes affichées en même temps : empilées dans l'ordre, la dernière à la position choisie
        return cues.mapIndexed { i, c ->
            if (c.bitmap != null) c else c.buildUpon()
                .setLine(line + i * 0.07f, Cue.LINE_TYPE_FRACTION)
                .setLineAnchor(anchor)
                .setPosition(0.5f).setPositionAnchor(Cue.ANCHOR_TYPE_MIDDLE)
                .setTextAlignment(android.text.Layout.Alignment.ALIGN_CENTER)
                .setSize(0.9f)
                .build()
        }
    }

    // ------------------------------------------------------------------ reprise de lecture
    // avancement partagé avec le compte (VideoProgress, clé « p » de l'état vidéos), la date la plus récente gagne
    private fun resumeAt(): Long = VideoProgress.resumeMs(this, id)

    private fun saveResume() {
        val p = player ?: return
        if (!resumed) return
        VideoProgress.save(this, id, p.currentPosition, p.duration, p.playbackState == Player.STATE_ENDED)
        MainActivity.progressPing()   // la page envoie l'avancement sur le compte (historique commun téléphone / télé)
    }
    /** Pendant la lecture : avancement enregistré et envoyé au compte toutes les 30 s. */
    private val progTick = object : Runnable {
        override fun run() { if (player?.isPlaying == true) saveResume(); subCheck.postDelayed(this, 30_000) }
    }

    // ------------------------------------------------------------------ sous-titres
    /** Comme OnlinePlayerService de LibreTube : piste de sous-titres chargée à part, seulement si elle est choisie. */
    private fun subtitleSource(ds: DataSource.Factory, uri: Uri, sub: Subtitle): MediaSource {
        val label = (sub.name?.takeIf { it.isNotEmpty() } ?: sub.code ?: "?") + if (sub.autoGenerated == true) " (auto)" else ""
        val format = Format.Builder()
            .setSampleMimeType(sub.mimeType?.takeIf { it.isNotEmpty() } ?: MimeTypes.APPLICATION_TTML)
            .setLanguage(sub.code)
            .setLabel(label)
            .setRoleFlags(if (sub.autoGenerated == true) 0 else C.ROLE_FLAG_CAPTION)
            .build()
        val parsers = DefaultSubtitleParserFactory()
        val extractors = ExtractorsFactory { arrayOf(SubtitleExtractor(parsers.create(format), format)) }
        val factory = ProgressiveMediaSource.Factory(ds, extractors).setLoadOnlySelectedTracks(true)
        try {
            // `enableLazyLoadingWithSingleTrack` est privée (même astuce que LibreTube)
            val m = ProgressiveMediaSource.Factory::class.java.getDeclaredMethod("enableLazyLoadingWithSingleTrack", Int::class.java, Format::class.java)
            m.isAccessible = true
            m.invoke(factory, SubtitleExtractor.TRACK_ID, format.buildUpon().setSampleMimeType(MimeTypes.APPLICATION_MEDIA3_CUES)
                .setCodecs(format.sampleMimeType).setCueReplacementBehavior(parsers.getCueReplacementBehavior(format)).build())
        } catch (e: Exception) {
            android.util.Log.w("MyCertifPlayer", "subtitle lazy-loading: $e")
        }
        return factory.createMediaSource(MediaItem.fromUri(uri))
    }

    /** Choix de la piste de sous-titres (aussi à la télécommande : le bouton CC de Media3 est petit et loin sur la télé). */
    private fun subsDialog() {
        val p = player ?: return
        val labels = mutableListOf("Désactivés")
        val refs = mutableListOf<Pair<Tracks.Group, Int>?>(null)
        var cur = 0
        for (g in p.currentTracks.groups) {
            if (g.type != C.TRACK_TYPE_TEXT) continue
            for (k in 0 until g.length) {
                if (!g.isTrackSupported(k)) continue
                val f = g.getTrackFormat(k)
                labels.add(f.label?.takeIf { it.isNotEmpty() } ?: f.language ?: "Piste ${refs.size}")
                refs.add(g to k)
                if (g.isTrackSelected(k)) cur = refs.size - 1
            }
        }
        if (refs.size == 1) { Toast.makeText(this, "Aucun sous-titre pour cette vidéo.", Toast.LENGTH_LONG).show(); return }
        android.app.AlertDialog.Builder(this).setTitle("Sous-titres")
            .setSingleChoiceItems(labels.toTypedArray(), cur) { d, w ->
                d.dismiss()
                val r = refs[w]
                val b = p.trackSelectionParameters.buildUpon()
                userTextOff = r == null
                if (r == null) b.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, true)
                else b.setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false).setOverrideForType(TrackSelectionOverride(r.first.mediaTrackGroup, r.second))
                p.trackSelectionParameters = b.build()
                saveSubPref(p.trackSelectionParameters)
            }.setNegativeButton("Fermer", null).show()
    }

    /** Touche Menu de la télécommande : voix, sous-titres, vitesse et style au même endroit. */
    private fun optionsDialog() {
        val items = arrayOf(voiceChip.text.toString(), "CC Sous-titres", speedChip.text.toString(), "Aa Style des sous-titres")
        android.app.AlertDialog.Builder(this).setTitle("Options de lecture")
            .setItems(items) { _, w -> when (w) { 0 -> voiceDialog(); 1 -> subsDialog(); 2 -> speedDialog(); else -> subStyleDialog() } }
            .setNegativeButton("Fermer", null).show()
    }

    override fun dispatchKeyEvent(event: android.view.KeyEvent): Boolean {
        if (event.action == android.view.KeyEvent.ACTION_DOWN && ::view.isInitialized) {
            when (event.keyCode) {
                android.view.KeyEvent.KEYCODE_MENU, android.view.KeyEvent.KEYCODE_SETTINGS, android.view.KeyEvent.KEYCODE_INFO -> { optionsDialog(); return true }
                android.view.KeyEvent.KEYCODE_CAPTIONS -> { subsDialog(); return true }
                android.view.KeyEvent.KEYCODE_DPAD_UP, android.view.KeyEvent.KEYCODE_DPAD_DOWN, android.view.KeyEvent.KEYCODE_DPAD_LEFT,
                android.view.KeyEvent.KEYCODE_DPAD_RIGHT, android.view.KeyEvent.KEYCODE_DPAD_CENTER, android.view.KeyEvent.KEYCODE_ENTER -> {
                    // commandes cachées : la première touche les affiche (et les boutons du haut avec)
                    if (!view.isControllerFullyVisible) { view.showController(); if (event.keyCode != android.view.KeyEvent.KEYCODE_DPAD_CENTER && event.keyCode != android.view.KeyEvent.KEYCODE_ENTER) return true }
                    // flèche haut depuis les commandes du bas : on monte aux boutons Voix / Sous-titres / Vitesse
                    if (event.keyCode == android.view.KeyEvent.KEYCODE_DPAD_UP && tv && !bar.hasFocus() && bar.visibility == View.VISIBLE) {
                        val f = currentFocus
                        if (f == null || f.focusSearch(View.FOCUS_UP) == null) { speedChip.requestFocus(); return true }
                    }
                }
            }
        }
        return super.dispatchKeyEvent(event)
    }

    /** Langue de sous-titres choisie la dernière fois (vide = sous-titres désactivés). */
    private fun subPref(): String = getSharedPreferences("mycertif_player", MODE_PRIVATE).getString("sub", "").orEmpty()
    /** Sous-titres coupés par l'utilisateur dans cette vidéo (la suivante repart en français). */
    private var userTextOff = false
    /** HB : sous-titres par défaut dans la langue de l'appli (français), sinon anglais, sinon le dernier choix, sinon la langue parlée. */
    private fun textWant(codes: List<String>, pref: String, spoken: String): String? =
        (prefLangs() + listOf(pref, spoken)).firstOrNull { it.isNotEmpty() && it in codes } ?: codes.firstOrNull()

    private fun saveSubPref(p: TrackSelectionParameters) {
        val lang = when {
            p.disabledTrackTypes.contains(C.TRACK_TYPE_TEXT) -> ""
            else -> p.overrides.values.firstOrNull { it.type == C.TRACK_TYPE_TEXT }?.mediaTrackGroup?.getFormat(0)?.language
                ?: p.preferredTextLanguages.firstOrNull() ?: return
        }
        getSharedPreferences("mycertif_player", MODE_PRIVATE).edit().putString("sub", lang).apply()
    }

    private fun setFull(full: Boolean) {
        requestedOrientation = if (full) ActivityInfo.SCREEN_ORIENTATION_SENSOR_LANDSCAPE else ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED
        window.decorView.systemUiVisibility = if (full)
            View.SYSTEM_UI_FLAG_FULLSCREEN or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY or
                View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        else View.SYSTEM_UI_FLAG_VISIBLE
    }

    private fun load() {
        scope.launch {
            // 1. copie téléchargée sur ce téléphone
            val m = withContext(Dispatchers.IO) { OfflineVideos.meta(this@PlayerActivity, id) }
            if (m != null) {
                if (title.isEmpty()) title = m.optString("title")
                try { playOffline(m, offlineSubs(m)); return@launch } catch (e: Throwable) { android.util.Log.w("MyCertifPlayer", "offline: $e"); dropPlayer() }
            }
            loadRemote()
        }
    }

    private fun dropPlayer() {
        offline = false
        player?.let { view.player = null; it.release() }
        player = null
    }

    /** Copie hors ligne illisible : on passe à la sauvegarde GitHub, sinon à YouTube (au lieu de rester sur un écran noir). */
    private fun offlineFailed(why: String) {
        if (offlineGaveUp) return
        offlineGaveUp = true
        android.util.Log.w("MyCertifPlayer", "offline play: $why")
        val pos = player?.currentPosition ?: 0L
        dropPlayer()
        if (pos > 10_000) start = (pos / 1000).toInt()
        Toast.makeText(this, "Copie du téléphone illisible ($why) : lecture depuis GitHub ou YouTube.", Toast.LENGTH_LONG).show()
        spinner.visibility = View.VISIBLE
        scope.launch { loadRemote() }
    }
    private var offlineGaveUp = false

    private suspend fun loadRemote() {
        run {
            // 2. sauvegarde GitHub (dépôt privé) : lue directement, sans passer par YouTube
            if (GhBackup.configured(this@PlayerActivity)) {
                val gh = try { withContext(Dispatchers.IO) { GhBackup.remote(this@PlayerActivity, id) } } catch (e: Throwable) { android.util.Log.w("MyCertifPlayer", "github: $e"); null }
                if (gh != null) {
                    try { playGitHub(gh.first, gh.second); return }
                    catch (e: Throwable) { android.util.Log.w("MyCertifPlayer", "github play: $e"); player?.release(); player = null }
                }
            }
            val streams = try {
                withContext(Dispatchers.IO) { fetch(id) }
            } catch (e: Throwable) {
                return fallback("extraction : " + (e.message ?: e.javaClass.simpleName))
            }
            if (title.isEmpty()) title = streams.title
            // sous-titres téléchargés et vérifiés d'abord : une piste vide (réponse YouTube sans texte) n'est pas proposée
            status.text = (if (queue.size > 1) "${qi + 1}/${queue.size} · " else "") + "Sous-titres…"
            val local = try { withContext(Dispatchers.IO) { prefetchSubs(streams.subtitles) } } catch (e: Throwable) { null }
            if (local != null && local.isEmpty() && streams.subtitles.isNotEmpty())
                Toast.makeText(this@PlayerActivity, "YouTube n'a renvoyé aucun sous-titre lisible pour cette vidéo.", Toast.LENGTH_LONG).show()
            try { play(if (local == null) streams else streams.copy(subtitles = local)) } catch (e: Throwable) { fallback("lecture : " + (e.message ?: e.javaClass.simpleName)) }
        }
    }

    /** Chaque piste récupérée en parallèle (10 s max) et gardée dans le cache de l'appli ; renvoie les pistes lisibles (adresse file://). */
    private suspend fun prefetchSubs(list: List<Subtitle>): List<Subtitle> = kotlinx.coroutines.coroutineScope {
        val dir = File(cacheDir, "subs/$id").apply { deleteRecursively(); mkdirs() }
        list.filter { !it.url.isNullOrEmpty() }.mapIndexed { n, sub ->
            async(Dispatchers.IO) {
                kotlinx.coroutines.withTimeoutOrNull(10_000) {
                    val got = SubFetch.text(sub.url!!, sub.mimeType) ?: return@withTimeoutOrNull null
                    // sous-titres auto « déroulants » réécrits en blocs de deux lignes (SubPager)
                    val paged = SubPager.page(got.first)
                    val mime = if (paged != null) "text/vtt" else got.second
                    val f = File(dir, "s$n." + if (mime.contains("vtt")) "vtt" else "ttml")
                    f.writeText(paged ?: got.first)
                    sub.copy(url = Uri.fromFile(f).toString(), mimeType = mime)
                }
            }
        }.awaitAll().filterNotNull()
    }

    private fun newPlayer(): ExoPlayer {
        val audio = AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build()
        val tee = androidx.media3.exoplayer.audio.TeeAudioProcessor(captions)
        val rf = object : androidx.media3.exoplayer.DefaultRenderersFactory(this) {
            override fun buildAudioSink(context: android.content.Context, enableFloatOutput: Boolean, enableAudioOutputPlaybackParams: Boolean): androidx.media3.exoplayer.audio.AudioSink? =
                androidx.media3.exoplayer.audio.DefaultAudioSink.Builder(context)
                    .setEnableFloatOutput(enableFloatOutput)
                    .setEnableAudioOutputPlaybackParameters(enableAudioOutputPlaybackParams)
                    .setAudioProcessors(arrayOf(tee))
                    .build()
        }
        val p = ExoPlayer.Builder(this, rf)
            .setMediaSourceFactory(DefaultMediaSourceFactory(DefaultDataSource.Factory(this)))
            .setHandleAudioBecomingNoisy(true)
            .setAudioAttributes(audio, true)
            .build()
        player = p
        view.player = p
        p.setPlaybackSpeed(prefs.getFloat("speed", 1f))
        p.addListener(object : Player.Listener {
            override fun onPlaybackParametersChanged(pp: androidx.media3.common.PlaybackParameters) {
                if (Math.abs(pp.speed - prefs.getFloat("speed", 1f)) > 0.001f) prefs.edit().putFloat("speed", pp.speed).apply()
                if (::speedChip.isInitialized) speedChip.text = speedLabel(pp.speed)
            }
            override fun onPlaybackStateChanged(state: Int) {
                if (state == Player.STATE_READY) { spinner.visibility = View.GONE; status.visibility = View.GONE }
                if (state == Player.STATE_ENDED) { saveResume(); if (qi < queue.size - 1) goQueue(qi + 1) }
            }
            override fun onPlayerError(error: PlaybackException) {
                if (offline) return offlineFailed(error.errorCodeName)
                fallback("lecture : " + error.errorCodeName)
            }
            override fun onTrackSelectionParametersChanged(parameters: TrackSelectionParameters) { saveSubPref(parameters) }
            // après la mise à jour faite par PlayerView (écouteur ajouté avant) : position choisie
            override fun onCues(cueGroup: CueGroup) {
                if (cueGroup.cues.isNotEmpty()) cueSeen = true
                view.subtitleView?.setCues(placeCues(cueGroup.cues))
            }
            override fun onTracksChanged(tracks: Tracks) {
                // nouvelle piste de sous-titres : on la vérifie à son tour
                val g = tracks.groups.firstOrNull { it.type == C.TRACK_TYPE_TEXT && it.isSelected }
                val k = g?.let { textKey(it) }
                if (k != curText) { curText = k; cueSeen = false; silentMs = 0 }
                // une vraie piste de sous-titres s'affiche : plus besoin de la transcription
                if (g != null && captions.active && cueSeen) { captions.stop(); capPaint() }
                // plusieurs voix (hors ligne / GitHub) : bouton 🔊 et voix par défaut dans la langue de l'appli, sinon anglais
                val ag = tracks.groups.filter { it.type == C.TRACK_TYPE_AUDIO }
                if (ag.size == 1 && audioNames.size == 1) voiceChip.text = "🔊 " + audioNames[0]
                if (ag.size > 1 && !audioApplied && audioLangs.size == ag.size) {
                    audioApplied = true
                    val idx = prefLangs().firstNotNullOfOrNull { l -> audioLangs.indexOf(l).takeIf { it >= 0 } } ?: 0
                    selectVoice(idx)
                }
            }
            override fun onIsPlayingChanged(isPlaying: Boolean) { if (!isPlaying) saveResume() }
        })
        // HB : chaque vidéo (aussi les suivantes d'une playlist) démarre en français, voix et sous-titres, sinon en anglais
        val sub = subPref().substringBefore('-').lowercase()
        val texts = (prefLangs() + listOf(sub)).filter { it.isNotEmpty() }.distinct()
        p.trackSelectionParameters = p.trackSelectionParameters.buildUpon()
            .setTrackTypeDisabled(C.TRACK_TYPE_TEXT, false)
            .setPreferredTextLanguages(*texts.toTypedArray())
            .setPreferredAudioLanguages(*prefLangs().toTypedArray())
            .build()
        return p
    }

    private fun startPlayback(p: ExoPlayer) {
        // reprise là où la vidéo s'était arrêtée (si c'est après le début référencé)
        val last = resumeAt()
        if (last > start * 1000L + 5_000) {
            p.seekTo(last)
            val sec = last / 1000
            Toast.makeText(this, "Reprise à " + (if (sec >= 3600) "%d:%02d:%02d".format(sec / 3600, sec / 60 % 60, sec % 60) else "%d:%02d".format(sec / 60, sec % 60)), Toast.LENGTH_SHORT).show()
        } else if (start > 0) p.seekTo(start * 1000L)
        resumed = true
        p.playWhenReady = true
        p.prepare()
        subCheck.removeCallbacksAndMessages(null)
        subCheck.postDelayed(checkSubs, 4000)
        subCheck.postDelayed(progTick, 30_000)
    }

    private fun play(streams: Streams) {
        val p = newPlayer()
        val web: DataSource.Factory = DefaultDataSource.Factory(this)
        val subs = streams.subtitles.filter { !it.url.isNullOrEmpty() }.map { subtitleSource(web, it.url!!.toUri(), it) }
        fun withSubs(main: MediaSource) = if (subs.isEmpty()) main else MergingMediaSource(main, *subs.toTypedArray())
        when {
            // SABR, comme LibreTube (pas pour les directs)
            !streams.isLive && streams.serverAbrStreamingUrl != null && streams.videoPlaybackUstreamerConfig != null -> {
                val item = MediaItem.Builder().setUri(streams.serverAbrStreamingUrl.toUri())
                    .setMimeType("application/vnd.yt-ump").build()
                p.setMediaSource(withSubs(SabrMediaSource.Factory(SabrManifest(id, streams)).createMediaSource(item)))
            }
            streams.hls != null -> {
                val item = MediaItem.Builder().setUri(streams.hls.toUri()).build()
                p.setMediaSource(withSubs(HlsMediaSource.Factory(web).createMediaSource(item)))
            }
            else -> throw IllegalStateException("aucun flux lisible")
        }
        startPlayback(p)
    }

    /** Lecteur YouTube intégré (VideoActivity) quand le lecteur LibreTube n'y arrive pas. */
    private fun fallback(why: String) {
        if (fellBack || isFinishing) return
        fellBack = true
        android.util.Log.w("MyCertifPlayer", why)
        Toast.makeText(this, "Lecteur LibreTube indisponible ($why). Lecteur YouTube.", Toast.LENGTH_LONG).show()
        startActivity(Intent(this, VideoActivity::class.java).putExtra("id", id).putExtra("start", start).putExtra("title", title))
        finish()
    }

    override fun onPause() { super.onPause(); player?.pause(); saveResume() }
    override fun onDestroy() {
        saveResume()
        scope.cancel()
        ticker.removeCallbacksAndMessages(null)
        subCheck.removeCallbacksAndMessages(null)
        captions.stop()
        player?.release(); player = null
        super.onDestroy()
    }

    companion object {
        @Volatile private var ready = false

        @Synchronized
        fun initEngine(ctx: android.content.Context) {
            if (ready) return
            LibreTubeApp.instance = ctx
            NewPipe.init(NewPipeDownloaderImpl(), Localization("fr", "FR"), ContentCountry("FR"))
            YoutubeStreamExtractor.setPoTokenProvider(PoTokenGenerator())
            ready = true
        }

        /** Extraction avec NewPipeExtractor, convertie comme dans NewPipeMediaServiceRepository de LibreTube. */
        fun fetch(id: String): Streams {
            val r = StreamInfo.getInfo("https://www.youtube.com/watch?v=$id")
            return Streams(
                title = r.name.orEmpty(),
                duration = r.duration,
                isLive = r.streamType == StreamType.LIVE_STREAM || r.streamType == StreamType.AUDIO_LIVE_STREAM || r.duration <= 0,
                hls = r.hlsUrl?.takeIf { it.isNotEmpty() },
                dash = r.dashMpdUrl?.takeIf { it.isNotEmpty() },
                audioStreams = r.audioStreams.map { it.toPiped() },
                videoStreams = r.videoOnlyStreams.map { it.toPiped().copy(videoOnly = true) },
                muxedStreams = r.videoStreams.map { it.toPiped() },
                serverAbrStreamingUrl = r.serverAbrStreamingUrl,
                videoPlaybackUstreamerConfig = r.ustreamerConfig,
                subtitles = withTranslated(r.subtitles.map { Subtitle(it.content, it.format?.mimeType, it.displayLanguageName, it.languageTag, it.isAutoGenerated) }),
            )
        }

        /**
         * Pas de sous-titres en français : piste « Français traduit » générée par YouTube (traduction automatique, paramètre tlang)
         * à partir des sous-titres automatiques de la vidéo. Mise en premier pour être aussi téléchargée hors ligne.
         */
        fun withTranslated(subs: List<Subtitle>, lang: String = "fr", name: String = "Français traduit"): List<Subtitle> {
            if (subs.isEmpty() || subs.any { it.code?.lowercase()?.startsWith(lang) == true }) return subs
            val base = subs.firstOrNull { it.autoGenerated == true && !it.url.isNullOrEmpty() } ?: subs.firstOrNull { !it.url.isNullOrEmpty() } ?: return subs
            val u = base.url!!
            if (u.contains("tlang=")) return subs
            return listOf(Subtitle(u + (if (u.contains('?')) "&" else "?") + "tlang=" + lang, base.mimeType, name, lang, true)) + subs
        }

        private fun VideoStream.toPiped() = PipedStream(
            url = content, codec = codec, format = format?.toString(), height = height, width = width,
            quality = getResolution(), mimeType = format?.mimeType, bitrate = bitrate,
            initStart = initStart, initEnd = initEnd, indexStart = indexStart, indexEnd = indexEnd, fps = fps,
            durationMs = itagItem?.approxDurationMs, contentLength = itagItem?.contentLength ?: 0L,
            itag = itagItem?.id, lastModified = itagItem?.lastModified, xtags = itagItem?.xtags,
        )

        private fun AudioStream.toPiped() = PipedStream(
            url = content, format = format?.toString(), quality = "$averageBitrate bits", bitrate = bitrate,
            mimeType = format?.mimeType, initStart = initStart, initEnd = initEnd, indexStart = indexStart, indexEnd = indexEnd,
            durationMs = itagItem?.approxDurationMs, contentLength = itagItem?.contentLength ?: 0L, codec = codec,
            audioTrackId = audioTrackId, audioTrackName = audioTrackName, audioTrackLocale = audioLocale?.toLanguageTag(),
            audioTrackType = audioTrackType?.name, videoOnly = false, itag = itagItem?.id,
            lastModified = itagItem?.lastModified, isDrc = itagItem?.isDrc, xtags = itagItem?.xtags,
        )
    }
}
