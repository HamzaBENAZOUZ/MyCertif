package com.hamzabenazouz.splunk;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInstaller;

/** Réponse de l'installateur d'Android : confirmation à demander à l'utilisateur, ou échec à signaler à la page. */
public class InstallReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, PackageInstaller.STATUS_FAILURE);
        if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
            Intent confirm = i.getParcelableExtra(Intent.EXTRA_INTENT);
            if (confirm != null) {
                confirm.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                try { c.startActivity(confirm); } catch (Exception e) { MainActivity.updState("error", 0, "confirm"); }
            }
            return;
        }
        if (st == PackageInstaller.STATUS_SUCCESS) return;            // l'appli est remplacée et redémarre
        String msg = i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE);
        MainActivity.updState(st == PackageInstaller.STATUS_FAILURE_ABORTED ? "cancel" : "error", 0, msg == null ? "install " + st : msg);
    }
}
