package com.hamzabenazouz.splunk;

import android.media.AudioAttributes;
import android.media.AudioFormat;
import android.media.AudioTrack;
import java.util.HashSet;
import java.util.Set;

/**
 * Silence joué par l'appli pendant la lecture d'un livre.
 * La voix du téléphone (synthèse vocale) sort du processus du moteur vocal, pas de l'appli : Android croit alors
 * que MyCertif ne joue rien et envoie les boutons du casque ou du kit mains libres (⏯, ⏭) à une autre appli.
 * Ce silence montre à Android que c'est bien MyCertif qui joue : les boutons arrivent à son lecteur.
 */
final class Silence {
    private static final Set<Object> owners = new HashSet<>();
    private static Thread worker = null;
    private static volatile int gen = 0;

    private Silence() { }

    static synchronized void hold(Object owner, boolean on) {
        if (on) owners.add(owner); else owners.remove(owner);
        if (!owners.isEmpty() && worker == null) start();
        else if (owners.isEmpty() && worker != null) { gen++; worker = null; }
    }

    private static void start() {
        final int my = ++gen;
        worker = new Thread(new Runnable() { @Override public void run() {
            AudioTrack t = null;
            try {
                int rate = 8000, min = AudioTrack.getMinBufferSize(rate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT);
                int size = Math.max(min, rate / 5 * 2);
                t = new AudioTrack.Builder()
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                    .setAudioFormat(new AudioFormat.Builder().setSampleRate(rate).setEncoding(AudioFormat.ENCODING_PCM_16BIT)
                        .setChannelMask(AudioFormat.CHANNEL_OUT_MONO).build())
                    .setBufferSizeInBytes(size).setTransferMode(AudioTrack.MODE_STREAM).build();
                byte[] zero = new byte[size];
                t.play();
                while (my == gen) { if (t.write(zero, 0, zero.length) < 0) break; }
            } catch (Throwable ignored) {
            } finally {
                if (t != null) { try { t.stop(); } catch (Throwable ignored) { } t.release(); }
            }
        } }, "mycertif-silence");
        worker.setDaemon(true);
        worker.start();
    }
}
