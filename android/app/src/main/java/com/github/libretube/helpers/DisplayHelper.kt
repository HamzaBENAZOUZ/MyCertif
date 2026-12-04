// MyCertif : partie utile de helpers/DisplayHelper.kt de LibreTube (GPL-3.0).
package com.github.libretube.helpers

import android.content.Context
import android.hardware.display.DisplayManager
import android.view.Display

object DisplayHelper {
    fun supportsHdr(context: Context): Boolean = runCatching {
        val dm = context.getSystemService(Context.DISPLAY_SERVICE) as DisplayManager
        dm.getDisplay(Display.DEFAULT_DISPLAY)?.isHdr ?: false
    }.getOrDefault(false)
}
