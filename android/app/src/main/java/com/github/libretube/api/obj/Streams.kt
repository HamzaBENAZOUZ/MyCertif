// MyCertif : partie utile de api/obj/Streams.kt de LibreTube (GPL-3.0).
package com.github.libretube.api.obj

data class Streams(
    val title: String = "",
    val duration: Long = 0,
    val isLive: Boolean = false,
    val hls: String? = null,
    val dash: String? = null,
    val audioStreams: List<PipedStream> = emptyList(),
    val videoStreams: List<PipedStream> = emptyList(),
    val muxedStreams: List<PipedStream> = emptyList(),
    val serverAbrStreamingUrl: String? = null,
    val videoPlaybackUstreamerConfig: String? = null,
    val subtitles: List<Subtitle> = emptyList(),
)
