package com.hamzabenazouz.splunk

import java.io.File

/**
 * HB : les sous-titres automatiques de YouTube « déroulent » (une ligne apparaît, l'autre disparaît à chaque fois).
 * On les réécrit en blocs fixes de deux lignes nouvelles, affichées ensemble et remplacées ensemble par les deux suivantes.
 * Les sous-titres normaux (sans chevauchement ni répétition de lignes) sont laissés tels quels.
 * Entrée WebVTT ou TTML ; sortie WebVTT, ou null si rien à changer.
 */
object SubPager {
    private class Cue(val a: Long, val b: Long, val lines: List<String>)
    private class Line(val t: String, val a: Long, var b: Long)

    private val CLOCK = Regex("""^(?:(\d+):)?(\d{1,2}):(\d{1,2}(?:[.,]\d+)?)$""")
    // expressions compilées une fois : sur Android, en compiler 4 par ligne bloquait l'écran ~20 s pour 7 500 lignes (vidéo de 4 h)
    private val TAG = Regex("<[^>]*>")
    private val BR = Regex("<br\\s*/?>")
    private val P_TAG = Regex("""<p\b([^>]*)>(.*?)</p>""", RegexOption.DOT_MATCHES_ALL)
    private val ATTR = listOf("begin", "end", "dur").associateWith { Regex("""\b$it="([^"]*)"""") }
    private val BLANKS = Regex("\n{2,}")
    private val UNIT = Regex("""^([\d.]+)(h|m|s|ms|t|f)$""")

    private fun ms(raw: String?, tick: Double = 1e7): Long? {
        val v = raw?.trim()?.substringBefore(' ') ?: return null
        CLOCK.find(v)?.let { m ->
            val h = m.groupValues[1].ifEmpty { "0" }.toDouble()
            return ((h * 3600 + m.groupValues[2].toDouble() * 60 + m.groupValues[3].replace(',', '.').toDouble()) * 1000).toLong()
        }
        UNIT.find(v)?.let { m ->
            val x = m.groupValues[1].toDouble()
            return when (m.groupValues[2]) { "h" -> x * 3600e3; "m" -> x * 60e3; "s" -> x * 1000; "ms" -> x; "t" -> x * 1000 / tick; else -> x * 1000 / 30 }.toLong()
        }
        return v.toDoubleOrNull()?.let { (it * 1000).toLong() }
    }

    private fun vttCues(txt: String): List<Cue> {
        val out = mutableListOf<Cue>()
        for (block in txt.replace("\r\n", "\n").split(BLANKS)) {
            val ls = block.split("\n")
            val i = ls.indexOfFirst { it.contains("-->") }
            if (i < 0) continue
            val parts = ls[i].split("-->")
            val a = ms(parts[0]) ?: continue
            val b = ms(parts.getOrNull(1)) ?: continue
            val text = ls.drop(i + 1).map { it.replace(TAG, "").replace("&lt;", "<").replace("&gt;", ">").replace("&nbsp;", " ").replace("&amp;", "&").trim() }.filter { it.isNotEmpty() }
            if (text.isNotEmpty() && b > a) out += Cue(a, b, text)
        }
        return out
    }

    private fun ttmlCues(txt: String): List<Cue> {
        val tick = Regex("""ttp:tickRate="(\d+)"""").find(txt)?.groupValues?.get(1)?.toDoubleOrNull() ?: 1e7
        val out = mutableListOf<Cue>()
        for (m in P_TAG.findAll(txt)) {
            val at = m.groupValues[1]
            fun attr(n: String) = ATTR[n]!!.find(at)?.groupValues?.get(1)
            val a = ms(attr("begin"), tick) ?: continue
            val b = ms(attr("end"), tick) ?: ms(attr("dur"), tick)?.let { a + it } ?: continue
            val text = m.groupValues[2].replace(BR, "\n").replace(TAG, "")
                .replace("&quot;", "\"").replace("&apos;", "'").replace("&#39;", "'").replace("&lt;", "<").replace("&gt;", ">").replace("&nbsp;", " ").replace("&amp;", "&")
                .split("\n").map { it.trim() }.filter { it.isNotEmpty() }
            if (text.isNotEmpty() && b > a) out += Cue(a, b, text)
        }
        return out
    }

    private fun ts(ms: Long): String {
        val x = ms.coerceAtLeast(0)
        return "%02d:%02d:%02d.%03d".format(x / 3_600_000, x / 60_000 % 60, x / 1000 % 60, x % 1000)
    }

    fun page(txt: String): String? {
        val t = txt.trimStart('﻿').trimStart()
        val cues = (if (t.startsWith("WEBVTT")) vttCues(t) else if (t.contains("<tt")) ttmlCues(t) else return null).sortedBy { it.a }
        if (cues.size < 4) return null
        // déroulant = la 1re ligne reprend la dernière du précédent, ou les sous-titres se chevauchent
        var roll = 0
        for (j in 1 until cues.size) {
            val p = cues[j - 1]; val c = cues[j]
            if ((c.lines.size > 1 && c.lines.first() == p.lines.last()) || c.a < p.b - 200) roll++
        }
        if (roll * 4 < cues.size) return null
        // suite des lignes distinctes, chacune avec son début et sa fin
        val out = mutableListOf<Line>()
        for (c in cues) for (l in c.lines) {
            val hit = out.takeLast(3).lastOrNull { it.t == l }
            if (hit != null) hit.b = maxOf(hit.b, c.b) else out += Line(l, c.a, c.b)
        }
        val sb = StringBuilder("WEBVTT\n\n")
        var i = 0
        while (i < out.size) {
            val f = out[i]
            val s = out.getOrNull(i + 1)
            val pair = s != null && s.a - f.a < 7000
            val n = if (pair) 2 else 1
            val next = out.getOrNull(i + n)
            val endMax = maxOf(f.b, if (pair) s!!.b else 0L, f.a + 1000)
            val end = if (next != null) minOf(endMax, next.a).coerceAtLeast(f.a + 300) else endMax
            sb.append(ts(f.a)).append(" --> ").append(ts(end)).append('\n').append(f.t)
            if (pair) sb.append('\n').append(s!!.t)
            sb.append("\n\n")
            i += n
        }
        return sb.toString()
    }

    /** SubRip (.srt) pour un autre lecteur (VLC…) : les sous-titres auto « déroulants » d'abord mis en blocs de deux lignes. */
    fun srt(txt: String): String? {
        val src = (page(txt) ?: txt).trimStart('\uFEFF').trimStart()
        val cues = (if (src.startsWith("WEBVTT")) vttCues(src) else if (src.contains("<tt")) ttmlCues(src) else return null).sortedBy { it.a }
        if (cues.isEmpty()) return null
        val sb = StringBuilder()
        cues.forEachIndexed { n, c ->
            sb.append(n + 1).append('\n').append(ts(c.a).replace('.', ',')).append(" --> ").append(ts(c.b).replace('.', ','))
                .append('\n').append(c.lines.joinToString("\n")).append("\n\n")
        }
        return sb.toString()
    }

    /** Fichier local : version en blocs dans le cache (ou le fichier tel quel s'il n'y a rien à changer). */
    fun file(src: File, cache: File): File = try {
        val p = page(src.readText())
        if (p == null) src else File(cache, "paged").apply { mkdirs() }.let { d ->
            File(d, src.parentFile?.name.orEmpty() + "_" + src.nameWithoutExtension + ".vtt").apply { writeText(p) }
        }
    } catch (_: Exception) { src }
}
