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
import androidx.media3.common.AudioAttributes
import androidx.media3.common.C
import androidx.media3.common.MediaItem
import androidx.media3.common.PlaybackException
import androidx.media3.common.Player
import androidx.media3.common.util.UnstableApi
import androidx.media3.datasource.DefaultDataSource
import androidx.media3.exoplayer.ExoPlayer
import androidx.media3.exoplayer.hls.HlsMediaSource
import androidx.media3.exoplayer.source.DefaultMediaSourceFactory
import androidx.media3.ui.PlayerView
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

    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        id = intent.getStringExtra("id").orEmpty()
        start = maxOf(0, intent.getIntExtra("start", 0))
        title = intent.getStringExtra("title").orEmpty()
        if (!VideoActivity.validId(id)) { finish(); return }
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)
        initEngine(applicationContext)

        root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        view = PlayerView(this).apply {
            setBackgroundColor(Color.BLACK)
            setShowNextButton(false)
            setShowPreviousButton(false)
            setFullscreenButtonClickListener { full -> setFull(full) }
        }
        root.addView(view, FrameLayout.LayoutParams(-1, -1))
        spinner = ProgressBar(this)
        root.addView(spinner, FrameLayout.LayoutParams(-2, -2, Gravity.CENTER))
        status = TextView(this).apply {
            setTextColor(Color.WHITE); textSize = 15f; setPadding(32, 32, 32, 32)
            text = if (title.isNotEmpty()) title else "Chargement de la vidéo…"
        }
        root.addView(status, FrameLayout.LayoutParams(-1, -2, Gravity.TOP))
        setContentView(root)
        load()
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
            val streams = try {
                withContext(Dispatchers.IO) { fetch(id) }
            } catch (e: Throwable) {
                return@launch fallback("extraction : " + (e.message ?: e.javaClass.simpleName))
            }
            if (title.isEmpty()) title = streams.title
            try { play(streams) } catch (e: Throwable) { fallback("lecture : " + (e.message ?: e.javaClass.simpleName)) }
        }
    }

    private fun play(streams: Streams) {
        val audio = AudioAttributes.Builder().setUsage(C.USAGE_MEDIA).setContentType(C.AUDIO_CONTENT_TYPE_MOVIE).build()
        val p = ExoPlayer.Builder(this)
            .setMediaSourceFactory(DefaultMediaSourceFactory(DefaultDataSource.Factory(this)))
            .setHandleAudioBecomingNoisy(true)
            .setAudioAttributes(audio, true)
            .build()
        player = p
        view.player = p
        p.addListener(object : Player.Listener {
            override fun onPlaybackStateChanged(state: Int) {
                if (state == Player.STATE_READY) { spinner.visibility = View.GONE; status.visibility = View.GONE }
            }
            override fun onPlayerError(error: PlaybackException) {
                fallback("lecture : " + error.errorCodeName)
            }
        })
        when {
            // SABR, comme LibreTube (pas pour les directs)
            !streams.isLive && streams.serverAbrStreamingUrl != null && streams.videoPlaybackUstreamerConfig != null -> {
                val item = MediaItem.Builder().setUri(streams.serverAbrStreamingUrl.toUri())
                    .setMimeType("application/vnd.yt-ump").build()
                p.setMediaSource(SabrMediaSource.Factory(SabrManifest(id, streams)).createMediaSource(item))
            }
            streams.hls != null -> {
                val item = MediaItem.Builder().setUri(streams.hls.toUri()).build()
                p.setMediaSource(HlsMediaSource.Factory(DefaultDataSource.Factory(this)).createMediaSource(item))
            }
            else -> throw IllegalStateException("aucun flux lisible")
        }
        if (start > 0) p.seekTo(start * 1000L)
        p.playWhenReady = true
        p.prepare()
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

    override fun onPause() { super.onPause(); player?.pause() }
    override fun onDestroy() {
        scope.cancel()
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
            )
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
