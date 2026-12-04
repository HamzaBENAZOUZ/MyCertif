package com.hamzabenazouz.splunk;

import android.content.Context;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;

/**
 * Livres « mis dans la voiture » : copie locale lue par Android Auto (AutoService), sans la page ni le réseau.
 *  files/car/books.json            [{id, title, author, version, cover, chapters:[{n, title}]}]
 *  files/car/<id>/<n>.json          {n, title, lang, segs:[phrases…]}
 *  files/car/settings.json          {rate, voice:{fr, en}, chain}
 *  files/car/progress.json          [{book, n, at}] chapitres écoutés jusqu'au bout, repris par la page
 * Le texte est préparé (découpé en phrases) par js/books.js, avec le même découpage que le lecteur de la page.
 */
final class CarStore {
    static final Object LOCK = new Object();

    private CarStore() { }

    static boolean validId(String id) { return id != null && id.matches("[a-z0-9][a-z0-9-]{0,80}"); }

    static File dir(Context c) { File d = new File(c.getFilesDir(), "car"); if (!d.isDirectory()) d.mkdirs(); return d; }

    static String read(File f) {
        if (!f.isFile()) return null;
        try {
            InputStream in = new FileInputStream(f);
            ByteArrayOutputStream b = new ByteArrayOutputStream();
            byte[] buf = new byte[16384]; int n;
            while ((n = in.read(buf)) > 0) b.write(buf, 0, n);
            in.close();
            return b.toString("UTF-8");
        } catch (Exception e) { return null; }
    }

    /** Écriture atomique (fichier temporaire puis renommage). */
    static boolean write(File f, String s) {
        try {
            File p = f.getParentFile(); if (p != null && !p.isDirectory()) p.mkdirs();
            File tmp = new File(f.getPath() + ".tmp");
            FileOutputStream o = new FileOutputStream(tmp);
            o.write(s.getBytes("UTF-8")); o.close();
            return tmp.renameTo(f);
        } catch (Exception e) { return false; }
    }

    static JSONArray books(Context c) {
        synchronized (LOCK) {
            try { String s = read(new File(dir(c), "books.json")); return s == null ? new JSONArray() : new JSONArray(s); }
            catch (Exception e) { return new JSONArray(); }
        }
    }

    static JSONObject book(Context c, String id) {
        JSONArray a = books(c);
        for (int i = 0; i < a.length(); i++) { JSONObject b = a.optJSONObject(i); if (b != null && id.equals(b.optString("id"))) return b; }
        return null;
    }

    static boolean saveBook(Context c, String json) {
        synchronized (LOCK) {
            try {
                JSONObject b = new JSONObject(json);
                String id = b.optString("id");
                if (!validId(id)) return false;
                JSONArray a = books(c), out = new JSONArray();
                boolean put = false;
                for (int i = 0; i < a.length(); i++) {
                    JSONObject x = a.optJSONObject(i); if (x == null) continue;
                    if (id.equals(x.optString("id"))) { out.put(b); put = true; } else out.put(x);
                }
                if (!put) out.put(b);
                // chapitres qui n'existent plus dans le livre
                File d = new File(dir(c), id);
                java.util.HashSet<String> keep = new java.util.HashSet<>();
                JSONArray chs = b.optJSONArray("chapters");
                if (chs != null) for (int i = 0; i < chs.length(); i++) { keep.add(chs.getJSONObject(i).optInt("n") + ".json"); keep.add(chs.getJSONObject(i).optInt("n") + ".fr"); }
                File[] fs = d.listFiles();
                if (fs != null) for (File f : fs) if (!keep.contains(f.getName())) f.delete();
                return write(new File(dir(c), "books.json"), out.toString());
            } catch (Exception e) { return false; }
        }
    }

    static boolean saveChapter(Context c, String id, int n, String json) {
        if (!validId(id)) return false;
        try { new JSONObject(json); } catch (Exception e) { return false; }
        synchronized (LOCK) { return write(new File(new File(dir(c), id), n + ".json"), json); }
    }

    static JSONObject chapter(Context c, String id, int n) {
        if (!validId(id)) return null;
        try { String s = read(new File(new File(dir(c), id), n + ".json")); return s == null ? null : new JSONObject(s); }
        catch (Exception e) { return null; }
    }

    static void removeBook(Context c, String id) {
        if (!validId(id)) return;
        synchronized (LOCK) {
            JSONArray a = books(c), out = new JSONArray();
            for (int i = 0; i < a.length(); i++) { JSONObject x = a.optJSONObject(i); if (x != null && !id.equals(x.optString("id"))) out.put(x); }
            write(new File(dir(c), "books.json"), out.toString());
            File d = new File(dir(c), id);
            File[] fs = d.listFiles();
            if (fs != null) for (File f : fs) f.delete();
            d.delete();
        }
    }

    static JSONObject settings(Context c) {
        try { String s = read(new File(dir(c), "settings.json")); return s == null ? new JSONObject() : new JSONObject(s); }
        catch (Exception e) { return new JSONObject(); }
    }

    static void saveSettings(Context c, String json) {
        try { new JSONObject(json); } catch (Exception e) { return; }
        synchronized (LOCK) { write(new File(dir(c), "settings.json"), json); }
    }

    static void addProgress(Context c, String id, int n) {
        synchronized (LOCK) {
            try {
                File f = new File(dir(c), "progress.json");
                String s = read(f);
                JSONArray a = s == null ? new JSONArray() : new JSONArray(s);
                a.put(new JSONObject().put("book", id).put("n", n).put("at", System.currentTimeMillis()));
                write(f, a.toString());
            } catch (Exception ignored) { }
        }
    }

    /** Rend et efface la liste des chapitres écoutés en voiture. */
    static String takeProgress(Context c) {
        synchronized (LOCK) {
            File f = new File(dir(c), "progress.json");
            String s = read(f);
            f.delete();
            return s == null ? "[]" : s;
        }
    }
}
