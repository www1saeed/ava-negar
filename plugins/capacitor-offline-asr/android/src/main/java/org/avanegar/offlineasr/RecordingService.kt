package org.avanegar.offlineasr

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log

/**
 * Keeps the microphone while the screen is locked or another app is open: Android gives an app in
 * the background no audio unless such a service runs, started while the app was visible. It records
 * nothing itself; [Pcm16Recorder] does. Its notification can stop the recording.
 */
class RecordingService : Service() {

    companion object {
        private const val TAG = "OfflineAsr"
        private const val CHANNEL = "offline-asr-recording"
        private const val NOTIFICATION_ID = 7301
        private const val ACTION_STOP = "org.avanegar.offlineasr.STOP_RECORDING"

        /** The stop button of the notification was pressed. */
        @Volatile private var onStopPressed: (() -> Unit)? = null

        /** A recording goes on without the service, only not in the background: failures are logged. */
        fun start(context: Context, onStop: () -> Unit) {
            onStopPressed = onStop
            // Not startForegroundService(): the app is visible, and with that call a recording that
            // ends before the service is up would crash the app.
            runCatching { context.startService(Intent(context, RecordingService::class.java)) }
                .onFailure { Log.w(TAG, "No recording in the background", it) }
        }

        fun stop(context: Context) {
            onStopPressed = null
            context.stopService(Intent(context, RecordingService::class.java))
        }
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP) {
            // Pressed too late, or the app was restarted: there is nothing to stop but this service.
            onStopPressed?.invoke() ?: stopSelf()
            return START_NOT_STICKY
        }
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                startForeground(NOTIFICATION_ID, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_MICROPHONE)
            } else {
                startForeground(NOTIFICATION_ID, notification())
            }
        } catch (e: Exception) {
            Log.w(TAG, "No recording in the background", e)
            stopSelf()
        }
        return START_NOT_STICKY
    }

    private fun notification(): Notification {
        getSystemService(NotificationManager::class.java).createNotificationChannel(
            // Low: visible, but without a sound that would end up in the recording.
            NotificationChannel(CHANNEL, getString(R.string.offline_asr_channel), NotificationManager.IMPORTANCE_LOW),
        )
        val open = packageManager.getLaunchIntentForPackage(packageName)?.let {
            PendingIntent.getActivity(this, 0, it, PendingIntent.FLAG_IMMUTABLE)
        }
        val stop = PendingIntent.getService(
            this,
            0,
            Intent(this, RecordingService::class.java).setAction(ACTION_STOP),
            PendingIntent.FLAG_IMMUTABLE,
        )
        return Notification.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.offline_asr_recording)
            .setContentTitle(getString(R.string.offline_asr_recording))
            .setContentIntent(open)
            .setOngoing(true)
            .setCategory(Notification.CATEGORY_SERVICE)
            .setUsesChronometer(true)
            .addAction(Notification.Action.Builder(null, getString(R.string.offline_asr_stop), stop).build())
            .apply {
                // At once, not after the ten seconds newer versions may wait.
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                    setForegroundServiceBehavior(Notification.FOREGROUND_SERVICE_IMMEDIATE)
                }
            }
            .build()
    }
}
