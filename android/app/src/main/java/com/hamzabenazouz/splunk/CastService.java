package com.hamzabenazouz.splunk;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.os.Build;
import android.os.IBinder;

import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.ServerSocket;
import java.net.Socket;
import java.util.Locale;

/**
 * Télé (Google TV / Android TV) : reste joignable par le téléphone associé, même appli fermée.
 * Service au premier plan qui fait tourner un petit serveur HTTP sur le réseau local, annoncé par NSD (mDNS).
 *
 *   GET  /hello            → {id, name, vc, paired}
 *   POST /pair/start       → affiche un code à 4 chiffres sur la télé
 *   POST /pair/finish      → {code, phone} : si le code est bon, renvoie un jeton gardé des deux côtés
 *   POST /unpair           → le téléphone se dissocie
 *   POST /play             → livre à lire (chapitres en texte + phrases), lu par la page de la télé
 *   POST /cmd              → {c, v} : lecture, pause, phrase / chapitre suivant…, vitesse
 *   GET  /state            → où en est la lecture sur la télé
 * Toutes les requêtes sauf /hello et /pair/* exigent l'en-tête X-Splunk-Token d'un téléphone associé.
 */
public class CastService extends Service {
    static final String CH = "cast";
    static final int NOTIF = 9;
    static final int MAX_BODY = 24 * 1024 * 1024;

    static volatile CastService running = null;
    /** Livre envoyé par le téléphone, en attente d'être pris par la page (appli à ouvrir). */
    static volatile String pending = null;
    /** Connexion envoyée par le téléphone associé : jeton à usage unique, échangé par la page contre la session de la télé. */
    static volatile String login = null;
    /** Compte connecté sur la télé (annoncé par la page) : le téléphone n'envoie la connexion que si besoin. */
    static volatile boolean signed = false;
    static volatile String signedUid = "";
    /** Chapitres mis à jour (traduits après coup par le téléphone), en attente d'être pris par la page. */
    static final java.util.concurrent.ConcurrentLinkedQueue<String> chapters = new java.util.concurrent.ConcurrentLinkedQueue<>();
    /** Dernier état de la lecture, publié par la page de la télé. */
    static volatile String state = "{}";
    /** Code d'association en cours (vide sinon), téléphone qui le demande, expiration, essais restants. */
    static volatile String code = "", codePhone = "";
    static volatile long codeUntil = 0;
    static volatile int codeTries = 0;

    private ServerSocket server;
    private NsdManager nsd;
    private NsdManager.RegistrationListener reg;
    private volatile boolean alive = true;
    int port = 0;

    static void start(Context c) {
        if (running != null) return;
        Intent i = new Intent(c, CastService.class);
        try {
            if (Build.VERSION.SDK_INT >= 26) c.startForegroundService(i); else c.startService(i);
        } catch (Exception ignored) { }
    }

    @Override
    public void onCreate() {
        super.onCreate();
        running = this;
        showNotif();
        new Thread(new Runnable() { @Override public void run() { serve(); } }, "cast-server").start();
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) { return START_STICKY; }

    @Override
    public IBinder onBind(Intent i) { return null; }

    @Override
    public void onDestroy() {
        alive = false;
        if (running == this) running = null;
        try { if (reg != null) nsd.unregisterService(reg); } catch (Exception ignored) { }
        try { if (server != null) server.close(); } catch (Exception ignored) { }
        super.onDestroy();
    }

    private void showNotif() {
        NotificationManager nm = (NotificationManager) getSystemService(NOTIFICATION_SERVICE);
        if (Build.VERSION.SDK_INT >= 26 && nm != null && nm.getNotificationChannel(CH) == null) {
            NotificationChannel ch = new NotificationChannel(CH, "Télé : téléphone associé", NotificationManager.IMPORTANCE_MIN);
            ch.setShowBadge(false);
            nm.createNotificationChannel(ch);
        }
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        PendingIntent pi = PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_stat_listen)
         .setContentTitle("MyCertif")
         .setContentText("Prête à lire les livres envoyés par le téléphone")
         .setContentIntent(pi)
         .setOngoing(true);
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIF, b.build(), android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NOTIF, b.build());
        } catch (Exception e) { /* refusé : le serveur tourne tant que l'appli est ouverte */ }
    }

    // ------------------------------------------------------------------ serveur
    private void serve() {
        try {
            server = new ServerSocket();
            server.setReuseAddress(true);
            try { server.bind(new InetSocketAddress(Cast.PORT)); }
            catch (Exception e) { server = new ServerSocket(); server.setReuseAddress(true); server.bind(new InetSocketAddress(0)); }
            port = server.getLocalPort();
            announce();
            while (alive) {
                final Socket s = server.accept();
                new Thread(new Runnable() { @Override public void run() { handle(s); } }, "cast-req").start();
            }
        } catch (Exception e) { /* serveur arrêté */ }
    }

    private void announce() {
        try {
            nsd = (NsdManager) getSystemService(Context.NSD_SERVICE);
            NsdServiceInfo info = new NsdServiceInfo();
            String name = Cast.deviceName(this);
            info.setServiceName("Splunk TV " + name);
            info.setServiceType(Cast.TYPE);
            info.setPort(port);
            info.setAttribute("id", Cast.tvId(this));
            info.setAttribute("name", name.length() > 60 ? name.substring(0, 60) : name);
            reg = new NsdManager.RegistrationListener() {
                @Override public void onServiceRegistered(NsdServiceInfo i) { }
                @Override public void onRegistrationFailed(NsdServiceInfo i, int e) { }
                @Override public void onServiceUnregistered(NsdServiceInfo i) { }
                @Override public void onUnregistrationFailed(NsdServiceInfo i, int e) { }
            };
            nsd.registerService(info, NsdManager.PROTOCOL_DNS_SD, reg);
        } catch (Exception ignored) { /* reste joignable par son adresse IP */ }
    }

    private static String line(InputStream in) throws java.io.IOException {
        ByteArrayOutputStream b = new ByteArrayOutputStream();
        int c;
        while ((c = in.read()) >= 0) {
            if (c == '\n') break;
            if (c != '\r') b.write(c);
            if (b.size() > 8192) throw new java.io.IOException("line too long");
        }
        if (c < 0 && b.size() == 0) return null;
        return b.toString("ISO-8859-1");
    }

    private void handle(Socket s) {
        try {
            s.setSoTimeout(20000);
            InputStream in = new BufferedInputStream(s.getInputStream());
            String first = line(in);
            if (first == null) return;
            String[] rq = first.split(" ");
            if (rq.length < 2) return;
            String method = rq[0].toUpperCase(Locale.ROOT), path = rq[1];
            int q = path.indexOf('?'); if (q >= 0) path = path.substring(0, q);
            int len = 0; String token = null, h;
            while ((h = line(in)) != null && !h.isEmpty()) {
                int k = h.indexOf(':'); if (k < 0) continue;
                String name = h.substring(0, k).trim().toLowerCase(Locale.ROOT), val = h.substring(k + 1).trim();
                if (name.equals("content-length")) len = Integer.parseInt(val);
                else if (name.equals("x-splunk-token")) token = val;
            }
            if (len < 0 || len > MAX_BODY) { reply(s, 413, "{\"error\":\"too big\"}"); return; }
            byte[] body = new byte[len]; int got = 0;
            while (got < len) { int n = in.read(body, got, len - got); if (n < 0) break; got += n; }
            String text = new String(body, 0, got, "UTF-8");
            int[] st = new int[] { 200 };
            String out = route(method, path, token, text, st);
            reply(s, st[0], out);
        } catch (Exception e) {
            try { reply(s, 500, "{\"error\":\"server\"}"); } catch (Exception ignored) { }
        } finally {
            try { s.close(); } catch (Exception ignored) { }
        }
    }

    private static void reply(Socket s, int status, String json) throws java.io.IOException {
        byte[] b = json.getBytes("UTF-8");
        String head = "HTTP/1.1 " + status + (status == 200 ? " OK" : " Error") + "\r\n"
            + "Content-Type: application/json; charset=utf-8\r\nContent-Length: " + b.length + "\r\nConnection: close\r\n\r\n";
        OutputStream o = s.getOutputStream();
        o.write(head.getBytes("ISO-8859-1"));
        o.write(b);
        o.flush();
    }

    private String route(String method, String path, String token, String body, int[] st) throws Exception {
        boolean ok = Cast.validToken(this, token);
        if (path.equals("/hello")) {
            int vc = 0;
            try { vc = getPackageManager().getPackageInfo(getPackageName(), 0).versionCode; } catch (Exception ignored) { }
            return new JSONObject().put("id", Cast.tvId(this)).put("name", Cast.deviceName(this)).put("vc", vc).put("paired", ok).toString();
        }
        if (path.equals("/pair/start") && method.equals("POST")) {
            JSONObject in = parse(body);
            code = String.format(Locale.ROOT, "%04d", Cast.RND.nextInt(10000));
            codePhone = in.optString("phone", "Téléphone");
            codeUntil = System.currentTimeMillis() + 3 * 60 * 1000;
            codeTries = 5;
            MainActivity.castEvent(this, "code", new JSONObject().put("code", code).put("phone", codePhone).toString(), true);
            return new JSONObject().put("id", Cast.tvId(this)).put("name", Cast.deviceName(this)).put("open", MainActivity.isShown()).toString();
        }
        if (path.equals("/pair/finish") && method.equals("POST")) {
            JSONObject in = parse(body);
            if (code.isEmpty() || System.currentTimeMillis() > codeUntil) { st[0] = 410; return "{\"error\":\"expired\"}"; }
            if (!code.equals(in.optString("code").trim())) {
                if (--codeTries <= 0) { code = ""; MainActivity.castEvent(this, "codeEnd", "false", false); st[0] = 410; return "{\"error\":\"expired\"}"; }
                st[0] = 403; return new JSONObject().put("error", "code").put("left", codeTries).toString();
            }
            code = "";
            String name = in.optString("phone", codePhone);
            String tok = Cast.addPhone(this, name.isEmpty() ? "Téléphone" : name);
            MainActivity.castEvent(this, "codeEnd", new JSONObject().put("phone", name).toString(), false);
            return new JSONObject().put("token", tok).put("id", Cast.tvId(this)).put("name", Cast.deviceName(this)).toString();
        }
        if (!ok) { st[0] = 401; return "{\"error\":\"not paired\"}"; }
        if (path.equals("/unpair")) {
            Cast.removePhone(this, token);
            MainActivity.castEvent(this, "phones", "null", false);
            return "{\"ok\":true}";
        }
        if (path.equals("/play") && method.equals("POST")) {
            if (parse(body).optJSONArray("chapters") == null) { st[0] = 400; return "{\"error\":\"book\"}"; }
            pending = body;
            chapters.clear();
            state = "{\"loading\":true}";
            MainActivity.castEvent(this, "play", "null", true);
            return new JSONObject().put("ok", true).put("open", MainActivity.isShown()).toString();
        }
        if (path.equals("/chapter") && method.equals("POST")) {
            if (parse(body).optJSONObject("chapter") == null) { st[0] = 400; return "{\"error\":\"chapter\"}"; }
            while (chapters.size() > 60) chapters.poll();
            chapters.add(body);
            MainActivity.castEvent(this, "chapter", "null", false);
            return "{\"ok\":true}";
        }
        if (path.equals("/cmd") && method.equals("POST")) {
            JSONObject in = parse(body);
            String c = in.optString("c");
            if (!c.matches("[a-z]{2,12}")) { st[0] = 400; return "{\"error\":\"cmd\"}"; }
            MainActivity.castEvent(this, "cmd", new JSONObject().put("c", c).put("v", in.opt("v") == null ? JSONObject.NULL : in.opt("v")).toString(), c.equals("play") || c.equals("toggle"));
            return state(in);
        }
        if (path.equals("/voices")) {
            JSONObject chosen = null;
            try { chosen = new JSONObject(state).optJSONObject("voice"); } catch (Exception ignored) { }
            return new JSONObject().put("voices", new org.json.JSONArray(MainActivity.voicesJson()))
                .put("chosen", chosen == null ? new JSONObject() : chosen).toString();
        }
        if (path.equals("/video") && method.equals("POST")) {
            // vidéo ou playlist envoyée par le téléphone : lecteur intégré (LibreTube) en plein écran sur la télé
            JSONObject in = parse(body);
            org.json.JSONArray ids = in.optJSONArray("ids");
            if (ids == null || ids.length() == 0 || !VideoActivity.validId(ids.optString(0))) { st[0] = 400; return "{\"error\":\"video\"}"; }
            JSONObject prog = in.optJSONObject("prog");
            if (prog != null) VideoProgress.INSTANCE.merge(this, prog.toString());
            // sauvegarde GitHub du compte : la télé la lit d'abord (même si elle n'est pas connectée au compte)
            JSONObject gh = in.optJSONObject("gh");
            if (gh != null && !gh.optString("repo").isEmpty() && !gh.optString("token").isEmpty()) GhBackup.INSTANCE.set(this, gh.optString("repo"), gh.optString("token"));
            boolean open = MainActivity.castVideo(this, in);
            return new JSONObject().put("ok", true).put("open", open).toString();
        }
        if (path.equals("/acct")) return new JSONObject().put("signed", signed).put("uid", signedUid).put("v", 1).toString();
        if (path.equals("/login") && method.equals("POST")) {
            JSONObject in = parse(body);
            String th = in.optString("th");
            if (th.length() < 20 || th.length() > 200 || !th.matches("[A-Za-z0-9_-]+")) { st[0] = 400; return "{\"error\":\"token\"}"; }
            login = new JSONObject().put("th", th).put("uid", in.optString("uid")).put("email", in.optString("email")).toString();
            MainActivity.castEvent(this, "login", "null", false);
            return new JSONObject().put("ok", true).put("open", MainActivity.isShown()).toString();
        }
        if (path.equals("/vprog")) return VideoProgress.INSTANCE.all(this);
        if (path.equals("/state")) return state(null);
        st[0] = 404;
        return "{\"error\":\"not found\"}";
    }

    private static String state(JSONObject ignored) throws Exception {
        JSONObject o;
        try { o = new JSONObject(state); } catch (Exception e) { o = new JSONObject(); }
        return o.put("open", MainActivity.isShown()).toString();
    }

    private static JSONObject parse(String s) {
        try { return new JSONObject(s == null || s.isEmpty() ? "{}" : s); } catch (Exception e) { return new JSONObject(); }
    }
}
