package com.hamzabenazouz.splunk

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import org.schabi.newpipe.extractor.Page
import org.schabi.newpipe.extractor.ServiceList
import org.schabi.newpipe.extractor.playlist.PlaylistInfo
import org.schabi.newpipe.extractor.stream.StreamInfoItem

/**
 * Contenu d'une playlist YouTube (js/videos.js, section « Vidéos de formation » de l'onglet Projets),
 * lu avec NewPipeExtractor comme le lecteur intégré : titre, auteur et vidéos [{ y: id, t: titre, d: durée (s) }].
 */
object PlaylistFetch {
    private val VID = Regex("[?&]v=([A-Za-z0-9_-]{11})")
    val LIST = Regex("[A-Za-z0-9_-]{10,64}")

    fun fetch(ctx: Context, list: String, max: Int): String {
        require(LIST.matches(list)) { "playlist invalide" }
        PlayerActivity.initEngine(ctx.applicationContext)
        val url = "https://www.youtube.com/playlist?list=$list"
        val info = PlaylistInfo.getInfo(url)
        val items = JSONArray()
        val seen = HashSet<String>()
        fun add(xs: List<StreamInfoItem>) {
            for (s in xs) {
                if (items.length() >= max) return
                val id = VID.find(s.url.orEmpty())?.groupValues?.get(1) ?: continue
                if (!seen.add(id)) continue
                items.put(JSONObject().put("y", id).put("t", s.name.orEmpty().take(200)).put("d", maxOf(0L, s.duration)))
            }
        }
        add(info.relatedItems)
        var page: Page? = info.nextPage
        var guard = 0
        while (items.length() < max && Page.isValid(page) && guard++ < 60) {
            val more = PlaylistInfo.getMoreItems(ServiceList.YouTube, url, page)
            add(more.items)
            page = more.nextPage
        }
        return JSONObject().put("ok", true).put("t", info.name.orEmpty().take(200)).put("by", info.uploaderName.orEmpty().take(120))
            .put("n", info.streamCount).put("it", items).toString()
    }
}
