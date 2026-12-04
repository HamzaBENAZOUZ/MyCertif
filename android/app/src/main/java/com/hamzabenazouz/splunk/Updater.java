package com.hamzabenazouz.splunk;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.net.Uri;
import android.os.Build;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * Mise à jour de l'appli depuis l'alerte « Nouvelle version » : l'APK est téléchargé dans l'appli
 * (adresse GitHub, puis GitHub Pages en secours), vérifié (même appli, version plus récente), puis
 * l'installateur d'Android s'ouvre directement (PackageInstaller) : l'utilisateur n'a qu'à confirmer.
 * La première fois, Android demande d'autoriser l'appli à installer des applications.
 * Progression rendue à la page par window.__updState(étape, pourcentage, erreur).
 */
final class Updater {
    static final String ACTION = "com.hamzabenazouz.splunk.INSTALL_STATUS";
    /** APK téléchargé et vérifié, en attente de l'autorisation « installer des applis inconnues ». */
    static volatile File ready = null;
    static volatile boolean busy = false;

    private Updater() { }

    interface Report { void at(String step, int pct, String err); }

    static void start(final Context c, final String[] urls, final int minVc, final Report r) {
        if (busy) return;
        busy = true;
        new Thread(new Runnable() { @Override public void run() {
            try {
                File f = new File(c.getCacheDir(), "update.apk");
                String err = "download";
                for (String u : urls) {
                    if (u == null || !u.startsWith("https://")) continue;
                    if (!download(u, f, r)) { err = "download"; continue; }
                    PackageInfo pi = c.getPackageManager().getPackageArchiveInfo(f.getAbsolutePath(), 0);
                    if (pi == null || !c.getPackageName().equals(pi.packageName)) { err = "invalid"; continue; }
                    if (pi.versionCode < minVc) { err = "old"; continue; }
                    ready = f;
                    err = null;
                    break;
                }
                if (err != null) { r.at("error", 0, err); return; }
                r.at("downloaded", 100, null);
            } catch (Exception e) {
                r.at("error", 0, e.getMessage() == null ? e.toString() : e.getMessage());
            } finally { busy = false; }
        } }).start();
    }

    private static boolean download(String u, File f, Report r) {
        HttpURLConnection c = null;
        try {
            for (int hop = 0; hop < 5; hop++) {          // redirections (github.com → raw.githubusercontent.com)
                c = (HttpURLConnection) new URL(u).openConnection();
                c.setConnectTimeout(15000); c.setReadTimeout(30000);
                c.setUseCaches(false); c.setInstanceFollowRedirects(false);
                c.setRequestProperty("Cache-Control", "no-cache");
                int code = c.getResponseCode();
                if (code / 100 == 3) {
                    String loc = c.getHeaderField("Location"); c.disconnect();
                    if (loc == null) return false;
                    u = new URL(new URL(u), loc).toString();
                    if (!u.startsWith("https://")) return false;
                    continue;
                }
                if (code != 200) return false;
                long len = c.getContentLength();
                InputStream in = c.getInputStream();
                OutputStream out = new FileOutputStream(f);
                byte[] b = new byte[65536]; long got = 0; int n, last = -1;
                while ((n = in.read(b)) > 0) {
                    out.write(b, 0, n); got += n;
                    int pct = len > 0 ? (int) (got * 100 / len) : -1;
                    if (pct != last && pct % 5 == 0) { last = pct; r.at("download", pct, null); }
                }
                in.close(); out.close();
                return got > 1000 && (len <= 0 || got == len);
            }
            return false;
        } catch (Exception e) {
            return false;
        } finally { if (c != null) c.disconnect(); }
    }

    /** Android 8+ : l'appli a-t-elle le droit d'installer des applications ? */
    static boolean allowed(Context c) {
        return Build.VERSION.SDK_INT < 26 || c.getPackageManager().canRequestPackageInstalls();
    }

    /** Ouvre le réglage « Installer des applis inconnues » pour cette appli. */
    static void askPermission(Context c) {
        Intent i = new Intent("android.settings.MANAGE_UNKNOWN_APP_SOURCES", Uri.parse("package:" + c.getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        c.startActivity(i);
    }

    /** Lance l'installation de l'APK prêt : Android affiche sa fenêtre « Mettre à jour cette application ? ». */
    static void install(Context c) throws Exception {
        File f = ready;
        if (f == null || !f.isFile()) throw new Exception("no apk");
        PackageInstaller pi = c.getPackageManager().getPackageInstaller();
        PackageInstaller.SessionParams p = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL);
        p.setAppPackageName(c.getPackageName());
        p.setSize(f.length());
        int id = pi.createSession(p);
        PackageInstaller.Session s = pi.openSession(id);
        try {
            OutputStream out = s.openWrite("base.apk", 0, f.length());
            InputStream in = new FileInputStream(f);
            byte[] b = new byte[65536]; int n;
            while ((n = in.read(b)) > 0) out.write(b, 0, n);
            in.close();
            s.fsync(out);
            out.close();
            Intent done = new Intent(c, InstallReceiver.class).setAction(ACTION);
            int flags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0);
            s.commit(PendingIntent.getBroadcast(c, id, done, flags).getIntentSender());
        } finally { s.close(); }
    }
}
