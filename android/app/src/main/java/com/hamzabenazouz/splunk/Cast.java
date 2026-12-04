package com.hamzabenazouz.splunk;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.nsd.NsdManager;
import android.net.nsd.NsdServiceInfo;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.Socket;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Enumeration;
import java.util.LinkedList;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/**
 * Module Google TV : le téléphone s'associe à la télé (même appli installée sur la télé) sur le Wi-Fi de la maison,
 * puis lui envoie un livre à lire à voix haute et la pilote comme une télécommande.
 *
 *  - Télé : un petit serveur HTTP (CastService) annoncé sur le réseau local (mDNS / NSD, type _splunktv._tcp).
 *  - Téléphone : trouve les télés (NSD), s'associe avec le code à 4 chiffres affiché sur la télé, puis garde
 *    l'association (jeton) dans ses préférences : elle survit aux redémarrages, jusqu'à « Dissocier ».
 *  - L'adresse de la télé peut changer (box) : le téléphone la retrouve par son identifiant, annoncé sur le réseau.
 *
 * Le client HTTP du téléphone utilise un Socket brut : l'appli interdit le trafic HTTP en clair
 * (usesCleartextTraffic="false") pour le reste, et ces échanges restent sur le réseau local.
 */
final class Cast {
    static final String TYPE = "_splunktv._tcp.";
    static final int PORT = 47815;
    static final SecureRandom RND = new SecureRandom();

    private Cast() { }

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("cast", Context.MODE_PRIVATE); }

    static String hex(int bytes) {
        byte[] b = new byte[bytes]; RND.nextBytes(b);
        StringBuilder sb = new StringBuilder();
        for (byte x : b) sb.append(String.format(Locale.ROOT, "%02x", x));
        return sb.toString();
    }

    /** Nom de l'appareil (« Salon », « Chromecast »…), sinon son modèle. */
    static String deviceName(Context c) {
        String n = null;
        try { n = android.provider.Settings.Global.getString(c.getContentResolver(), "device_name"); } catch (Exception ignored) { }
        if (n == null || n.trim().isEmpty()) n = Build.MODEL;
        return n == null ? "Android" : n.trim();
    }

    /** Adresse IPv4 de l'appareil sur le réseau local (affichée sur la télé pour l'association manuelle). */
    static String localIp() {
        try {
            for (Enumeration<NetworkInterface> e = NetworkInterface.getNetworkInterfaces(); e.hasMoreElements(); ) {
                NetworkInterface ni = e.nextElement();
                if (!ni.isUp() || ni.isLoopback()) continue;
                for (Enumeration<InetAddress> a = ni.getInetAddresses(); a.hasMoreElements(); ) {
                    InetAddress x = a.nextElement();
                    if (x instanceof Inet4Address && x.isSiteLocalAddress()) return x.getHostAddress();
                }
            }
        } catch (Exception ignored) { }
        return "";
    }

    // ------------------------------------------------------------------ côté télé : identité et téléphones associés
    static String tvId(Context c) {
        SharedPreferences p = prefs(c);
        String id = p.getString("tvId", null);
        if (id == null) { id = hex(6); p.edit().putString("tvId", id).apply(); }
        return id;
    }

    /** Téléphones associés : { jeton: {id, name, at} } (id = début du jeton, montré à l'écran). */
    static synchronized JSONObject phones(Context c) {
        try { return new JSONObject(prefs(c).getString("phones", "{}")); } catch (Exception e) { return new JSONObject(); }
    }

    static synchronized void savePhones(Context c, JSONObject o) { prefs(c).edit().putString("phones", o.toString()).commit(); }

    static boolean validToken(Context c, String tok) { return tok != null && tok.length() >= 32 && phones(c).has(tok); }

    static synchronized String addPhone(Context c, String name) {
        String tok = hex(24);
        JSONObject all = phones(c);
        try { all.put(tok, new JSONObject().put("id", tok.substring(0, 8)).put("name", name).put("at", System.currentTimeMillis())); }
        catch (Exception ignored) { }
        savePhones(c, all);
        return tok;
    }

    /** Dissocie un téléphone (par son id court, son jeton, ou tous avec "*"). */
    static synchronized void removePhone(Context c, String idOrTok) {
        JSONObject all = phones(c), keep = new JSONObject();
        java.util.Iterator<String> it = all.keys();
        while (it.hasNext()) {
            String k = it.next();
            JSONObject v = all.optJSONObject(k);
            boolean drop = "*".equals(idOrTok) || k.equals(idOrTok) || (v != null && v.optString("id").equals(idOrTok));
            if (!drop) try { keep.put(k, v); } catch (Exception ignored) { }
        }
        savePhones(c, keep);
    }

    static JSONArray phoneList(Context c) {
        JSONArray out = new JSONArray();
        JSONObject all = phones(c);
        java.util.Iterator<String> it = all.keys();
        while (it.hasNext()) { JSONObject v = all.optJSONObject(it.next()); if (v != null) out.put(v); }
        return out;
    }

    // ------------------------------------------------------------------ côté téléphone : télé associée
    /** Télé associée : {id, name, token, host, port}, ou null. */
    static JSONObject tv(Context c) {
        String s = prefs(c).getString("tv", null);
        if (s == null) return null;
        try { JSONObject o = new JSONObject(s); return o.optString("token").isEmpty() ? null : o; } catch (Exception e) { return null; }
    }

    static void saveTv(Context c, JSONObject o) {
        if (o == null) prefs(c).edit().remove("tv").commit();
        else prefs(c).edit().putString("tv", o.toString()).commit();
    }

    // ------------------------------------------------------------------ client HTTP (Socket brut, réseau local)
    static final class Res {
        final int status; final String body;
        Res(int s, String b) { status = s; body = b == null ? "" : b; }
        JSONObject json() { try { return new JSONObject(body); } catch (Exception e) { return new JSONObject(); } }
    }

    static Res http(String host, int port, String method, String path, String token, String body, int timeoutMs) {
        Socket s = new Socket();
        try {
            s.connect(new InetSocketAddress(host, port), Math.min(timeoutMs, 4000));
            s.setSoTimeout(timeoutMs);
            byte[] b = body == null ? new byte[0] : body.getBytes("UTF-8");
            StringBuilder h = new StringBuilder();
            h.append(method).append(' ').append(path).append(" HTTP/1.1\r\n")
             .append("Host: ").append(host).append(':').append(port).append("\r\n")
             .append("Connection: close\r\n")
             .append("Content-Type: application/json; charset=utf-8\r\n")
             .append("Content-Length: ").append(b.length).append("\r\n");
            if (token != null) h.append("X-Splunk-Token: ").append(token).append("\r\n");
            h.append("\r\n");
            OutputStream out = s.getOutputStream();
            out.write(h.toString().getBytes("ISO-8859-1"));
            out.write(b);
            out.flush();
            InputStream in = s.getInputStream();
            ByteArrayOutputStream buf = new ByteArrayOutputStream();
            byte[] x = new byte[16384]; int n;
            while ((n = in.read(x)) > 0) buf.write(x, 0, n);
            byte[] all = buf.toByteArray();
            int sep = indexOf(all, new byte[] { 13, 10, 13, 10 });
            if (sep < 0) return new Res(0, "");
            String head = new String(all, 0, sep, "ISO-8859-1");
            String[] first = head.split("\r\n", 2)[0].split(" ");
            int status = first.length > 1 ? Integer.parseInt(first[1].trim()) : 0;
            return new Res(status, new String(all, sep + 4, all.length - sep - 4, "UTF-8"));
        } catch (Exception e) {
            return new Res(0, "");
        } finally {
            try { s.close(); } catch (Exception ignored) { }
        }
    }

    static int indexOf(byte[] a, byte[] p) {
        outer:
        for (int i = 0; i + p.length <= a.length; i++) {
            for (int j = 0; j < p.length; j++) if (a[i + j] != p[j]) continue outer;
            return i;
        }
        return -1;
    }

    // ------------------------------------------------------------------ recherche des télés (NSD / mDNS)
    interface Found { void on(JSONObject tv); }

    /** Recherche des télés pendant `ms` millisecondes ; chaque télé trouvée est passée à `cb` (fil quelconque). */
    static final class Finder {
        private final NsdManager nsd;
        private NsdManager.DiscoveryListener disc;
        private final LinkedList<NsdServiceInfo> queue = new LinkedList<>();
        private boolean resolving = false, stopped = false;
        private final Found cb;
        private final Map<String, Boolean> seen = new ConcurrentHashMap<>();

        Finder(Context c, Found cb) { nsd = (NsdManager) c.getSystemService(Context.NSD_SERVICE); this.cb = cb; }

        void start() {
            if (nsd == null) return;
            disc = new NsdManager.DiscoveryListener() {
                @Override public void onDiscoveryStarted(String t) { }
                @Override public void onDiscoveryStopped(String t) { }
                @Override public void onStartDiscoveryFailed(String t, int e) { }
                @Override public void onStopDiscoveryFailed(String t, int e) { }
                @Override public void onServiceLost(NsdServiceInfo i) { }
                @Override public void onServiceFound(NsdServiceInfo i) {
                    if (i.getServiceType() == null || !i.getServiceType().toLowerCase(Locale.ROOT).contains("_splunktv")) return;
                    synchronized (queue) { queue.add(i); }
                    next();
                }
            };
            try { nsd.discoverServices(TYPE, NsdManager.PROTOCOL_DNS_SD, disc); } catch (Exception e) { disc = null; }
        }

        /** Une seule résolution à la fois (limite des anciennes versions d'Android). */
        private void next() {
            NsdServiceInfo i;
            synchronized (queue) {
                if (resolving || stopped || queue.isEmpty()) return;
                i = queue.removeFirst(); resolving = true;
            }
            try {
                nsd.resolveService(i, new NsdManager.ResolveListener() {
                    @Override public void onResolveFailed(NsdServiceInfo s, int e) { done(); }
                    @Override public void onServiceResolved(NsdServiceInfo s) {
                        try {
                            String host = s.getHost() == null ? "" : s.getHost().getHostAddress();
                            String id = attr(s, "id"), name = attr(s, "name");
                            if (name.isEmpty()) name = s.getServiceName();
                            String key = id + "@" + host;
                            if (!host.isEmpty() && seen.put(key, true) == null)
                                cb.on(new JSONObject().put("id", id).put("name", name).put("host", host).put("port", s.getPort()));
                        } catch (Exception ignored) { }
                        done();
                    }
                });
            } catch (Exception e) { done(); }
        }

        private void done() { synchronized (queue) { resolving = false; } next(); }

        void stop() {
            synchronized (queue) { stopped = true; queue.clear(); }
            if (disc != null) try { nsd.stopServiceDiscovery(disc); } catch (Exception ignored) { }
            disc = null;
        }
    }

    static String attr(NsdServiceInfo s, String k) {
        try {
            Map<String, byte[]> a = s.getAttributes();
            byte[] v = a == null ? null : a.get(k);
            return v == null ? "" : new String(v, "UTF-8");
        } catch (Exception e) { return ""; }
    }

    /** Retrouve l'adresse de la télé associée (elle peut changer) : dernière adresse connue, sinon recherche sur le réseau. */
    static JSONObject reach(Context c, final JSONObject tv) {
        String host = tv.optString("host"); int port = tv.optInt("port", PORT);
        if (!host.isEmpty() && sameTv(http(host, port, "GET", "/hello", tv.optString("token"), null, 2500), tv)) return tv;
        final List<JSONObject> hit = new ArrayList<>();
        final CountDownLatch latch = new CountDownLatch(1);
        Finder f = new Finder(c, new Found() { @Override public void on(JSONObject t) {
            if (!t.optString("id").equals(tv.optString("id"))) return;
            synchronized (hit) { hit.add(t); }
            latch.countDown();
        } });
        f.start();
        try { latch.await(8, TimeUnit.SECONDS); } catch (InterruptedException ignored) { }
        f.stop();
        synchronized (hit) {
            for (JSONObject t : hit) {
                if (!sameTv(http(t.optString("host"), t.optInt("port"), "GET", "/hello", tv.optString("token"), null, 2500), tv)) continue;
                try { tv.put("host", t.optString("host")).put("port", t.optInt("port")); } catch (Exception ignored) { }
                saveTv(c, tv);
                return tv;
            }
        }
        return null;
    }

    private static boolean sameTv(Res r, JSONObject tv) { return r.status == 200 && tv.optString("id").equals(r.json().optString("id")); }
}
