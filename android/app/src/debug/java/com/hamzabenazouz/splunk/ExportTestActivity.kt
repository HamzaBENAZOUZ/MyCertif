package com.hamzabenazouz.splunk

import android.app.Activity
import android.os.Bundle

/** Version de test seulement (src/debug) : lance l'enregistrement de la vidéo complète et écrit son état dans le journal. */
class ExportTestActivity : Activity() {
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        val id = intent.getStringExtra("id").orEmpty()
        FullExport.start(this, id)
        val h = android.os.Handler(mainLooper)
        h.post(object : Runnable {
            override fun run() {
                val s = FullExport.state(id)
                android.util.Log.i("MyCertifExportTest", s)
                if (s.contains("\"run\"")) h.postDelayed(this, 2000) else finish()
            }
        })
    }
}
