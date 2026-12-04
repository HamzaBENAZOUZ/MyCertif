package com.hamzabenazouz.splunk;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Télé allumée : si un téléphone y est associé, la télé redevient joignable sans ouvrir l'appli. */
public class BootReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        if (!MainActivity.isTvDevice(c)) return;
        if (Cast.phoneList(c).length() == 0) return;
        CastService.start(c);
    }
}
