package com.hamzabenazouz.splunk;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.AudioFocusRequest;
import android.media.AudioManager;
import android.media.MediaMetadata;
import android.media.session.MediaSession;
import android.media.session.PlaybackState;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;

/**
 * Écoute d'un livre en arrière-plan (téléphone verrouillé, en voiture) :
 *  - service au premier plan avec une notification « lecture en cours » (lecture/pause, phrase précédente/suivante) ;
 *  - session média : boutons du casque, du volant (Bluetooth), de l'écran verrouillé et de la télécommande,
 *    titre du chapitre affiché sur l'écran de la voiture ;
 *  - verrou de veille partiel pour que la lecture continue écran éteint ;
 *  - focus audio : la musique d'une autre appli se coupe, un appel met la lecture en pause.
 * La lecture elle-même reste pilotée par la page (js/books.js) : les commandes lui sont renvoyées via MainActivity.
 */
public class ListenService extends Service {
    static final String CH = "listen";
    static final int NOTIF = 7;
    static final String A_UPDATE = "update", A_END = "end", A_CMD = "cmd";

    /** Dernier état connu, pour reconstruire la notification. */
    private boolean playing = false;
    private String title = "", sub = "";
    private MediaSession session;
    private PowerManager.WakeLock wake;
    private AudioManager am;
    private AudioFocusRequest focusReq;
    private boolean hasFocus = false, shown = false;
    /** Lecture coupée par une annonce courte (GPS, appel) : elle reprend toute seule ensuite. */
    private boolean resumeOnGain = false;
    private final Handler h = new Handler(Looper.getMainLooper());
    private final Runnable stopper = new Runnable() { @Override public void run() { stopSelf(); } };

    /** Service en cours (même processus) : les mises à jour lui sont passées directement, sans startService
     *  (interdit depuis l'arrière-plan sur Android 8+). Seul le premier démarrage passe par un Intent. */
    static ListenService running = null;

    static Intent update(Context c, boolean playing, String title, String sub) {
        return new Intent(c, ListenService.class).setAction(A_UPDATE)
            .putExtra("playing", playing).putExtra("title", title).putExtra("sub", sub);
    }

    /** Appelé sur le fil principal. */
    void apply(boolean playing, String title, String sub) {
        h.removeCallbacks(stopper);
        title = nz(title); sub = nz(sub);
        boolean same = shown && playing == this.playing && title.equals(this.title) && sub.equals(this.sub);
        this.playing = playing; this.title = title; this.sub = sub;
        if (playing) resumeOnGain = false;
        if (!same) refresh();          // la page signale chaque phrase : on ne refait la notification qu'en cas de changement
    }

    void end() {
        // petit délai : au passage au chapitre suivant, la page arrête puis relance la lecture
        playing = false;
        refresh();
        h.removeCallbacks(stopper);
        h.postDelayed(stopper, 30000);   // chargement du chapitre suivant (réseau lent, écran éteint) : le service reste prêt
    }

    @Override
    public void onCreate() {
        super.onCreate();
        running = this;
        am = (AudioManager) getSystemService(AUDIO_SERVICE);
        PowerManager pm = (PowerManager) getSystemService(POWER_SERVICE);
        wake = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "splunk:listen");
        wake.setReferenceCounted(false);
        session = new MediaSession(this, "SplunkTraining");
        session.setFlags(MediaSession.FLAG_HANDLES_MEDIA_BUTTONS | MediaSession.FLAG_HANDLES_TRANSPORT_CONTROLS);
        session.setCallback(new MediaSession.Callback() {
            @Override public void onPlay() { cmd("play"); }
            @Override public void onPause() { cmd("pause"); }
            @Override public void onStop() { cmd("pause"); }
            @Override public void onSkipToNext() { cmd("next"); }
            @Override public void onSkipToPrevious() { cmd("prev"); }
        });
        Intent open = new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP);
        session.setSessionActivity(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
        session.setActive(true);
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationChannel ch = new NotificationChannel(CH, getString(R.string.listen_channel), NotificationManager.IMPORTANCE_LOW);
            ch.setShowBadge(false);
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).createNotificationChannel(ch);
        }
    }

    @Override
    public int onStartCommand(Intent i, int flags, int startId) {
        String a = i == null ? null : i.getAction();
        if (A_UPDATE.equals(a)) {
            apply(i.getBooleanExtra("playing", false), i.getStringExtra("title"), i.getStringExtra("sub"));
        } else if (A_CMD.equals(a)) {
            cmd(i.getStringExtra("cmd"));
        } else if (A_END.equals(a)) {
            end();
        } else {
            refresh();
        }
        return START_NOT_STICKY;
    }

    private static String nz(String s) { return s == null ? "" : s; }

    private void cmd(String c) {
        if (c == null) return;
        if ("toggle".equals(c)) c = playing ? "pause" : "play";
        MainActivity.mediaCommand(c);
    }

    private void refresh() {
        session.setMetadata(new MediaMetadata.Builder()
            .putString(MediaMetadata.METADATA_KEY_TITLE, title)
            .putString(MediaMetadata.METADATA_KEY_ARTIST, sub)
            .putString(MediaMetadata.METADATA_KEY_ALBUM, getString(R.string.app_name))
            .build());
        long acts = PlaybackState.ACTION_PLAY | PlaybackState.ACTION_PAUSE | PlaybackState.ACTION_PLAY_PAUSE
            | PlaybackState.ACTION_SKIP_TO_NEXT | PlaybackState.ACTION_SKIP_TO_PREVIOUS | PlaybackState.ACTION_STOP;
        session.setPlaybackState(new PlaybackState.Builder().setActions(acts)
            .setState(playing ? PlaybackState.STATE_PLAYING : PlaybackState.STATE_PAUSED, PlaybackState.PLAYBACK_POSITION_UNKNOWN, 1f)
            .build());
        if (playing) { session.setActive(true); focus(true); if (!wake.isHeld()) wake.acquire(4 * 60 * 60 * 1000L); }
        else if (wake.isHeld()) wake.release();
        Silence.hold(this, playing);     // boutons du casque / des écouteurs Bluetooth : envoyés à ce lecteur

        Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(this, CH) : new Notification.Builder(this);
        b.setSmallIcon(R.drawable.ic_stat_listen)
            .setContentTitle(title.isEmpty() ? getString(R.string.app_name) : title)
            .setContentText(sub)
            .setContentIntent(session.getController().getSessionActivity())
            .setOngoing(playing)
            .setShowWhen(false)
            .setVisibility(Notification.VISIBILITY_PUBLIC)
            .addAction(action(android.R.drawable.ic_media_previous, R.string.listen_prev, "prev"))
            .addAction(playing ? action(android.R.drawable.ic_media_pause, R.string.listen_pause, "pause")
                               : action(android.R.drawable.ic_media_play, R.string.listen_play, "play"))
            .addAction(action(android.R.drawable.ic_media_next, R.string.listen_next, "next"))
            .setStyle(new Notification.MediaStyle().setMediaSession(session.getSessionToken()).setShowActionsInCompactView(0, 1, 2));
        Notification n = b.build();
        shown = true;
        try {
            if (Build.VERSION.SDK_INT >= 29) startForeground(NOTIF, n, android.content.pm.ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK);
            else startForeground(NOTIF, n);
        } catch (Exception e) {
            // démarrage au premier plan refusé (rare) : la lecture continue tant que l'appli est ouverte
            ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).notify(NOTIF, n);
        }
    }

    private Notification.Action action(int icon, int label, String c) {
        Intent i = new Intent(this, ListenService.class).setAction(A_CMD).putExtra("cmd", c);
        PendingIntent pi = PendingIntent.getService(this, c.hashCode(), i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        return new Notification.Action.Builder(icon, getString(label), pi).build();
    }

    private final AudioManager.OnAudioFocusChangeListener onFocus = new AudioManager.OnAudioFocusChangeListener() {
        @Override public void onAudioFocusChange(int change) {
            if (change == AudioManager.AUDIOFOCUS_LOSS) { hasFocus = false; resumeOnGain = false; if (playing) cmd("pause"); }
            // alerte (GPS, message, appel) : pause au lieu de baisser le son, reprise ensuite
            else if (change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT || change == AudioManager.AUDIOFOCUS_LOSS_TRANSIENT_CAN_DUCK) { if (playing) { resumeOnGain = true; cmd("pause"); } }
            else if (change == AudioManager.AUDIOFOCUS_GAIN) { hasFocus = true; if (resumeOnGain && !playing) { resumeOnGain = false; cmd("play"); } }
        }
    };

    private void focus(boolean want) {
        if (am == null) return;
        if (want && !hasFocus) {
            int r;
            if (Build.VERSION.SDK_INT >= 26) {
                if (focusReq == null) focusReq = new AudioFocusRequest.Builder(AudioManager.AUDIOFOCUS_GAIN)
                    .setAudioAttributes(new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_MEDIA)
                        .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH).build())
                    .setWillPauseWhenDucked(true)
                    .setOnAudioFocusChangeListener(onFocus).build();
                r = am.requestAudioFocus(focusReq);
            } else r = am.requestAudioFocus(onFocus, AudioManager.STREAM_MUSIC, AudioManager.AUDIOFOCUS_GAIN);
            hasFocus = r == AudioManager.AUDIOFOCUS_REQUEST_GRANTED;
        } else if (!want && hasFocus) {
            if (Build.VERSION.SDK_INT >= 26 && focusReq != null) am.abandonAudioFocusRequest(focusReq);
            else am.abandonAudioFocus(onFocus);
            hasFocus = false;
        }
    }

    @Override
    public void onDestroy() {
        if (running == this) running = null;
        h.removeCallbacks(stopper);
        focus(false);
        Silence.hold(this, false);
        if (wake.isHeld()) wake.release();
        session.setActive(false);
        session.release();
        stopForeground(true);
        super.onDestroy();
    }

    @Override public IBinder onBind(Intent i) { return null; }
}
