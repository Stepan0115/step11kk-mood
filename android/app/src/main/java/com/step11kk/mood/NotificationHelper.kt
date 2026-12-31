package com.step11kk.mood

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.pm.PackageManager
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/** Канал уведомлений, умное напоминание и тестовое уведомление. */
object NotificationHelper {
    const val CHANNEL_ID = "mood_reminders"
    private const val NOTIF_REMINDER = 4201
    private const val NOTIF_TEST = 4202
    private const val REQ_CONTENT = 4301
    private const val REQ_ACTION_RATE = 4302
    private const val REQ_ACTION_SNOOZE = 4303

    private fun ensureChannel(context: Context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
        val manager = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        val channel = NotificationChannel(
            CHANNEL_ID,
            context.getString(R.string.notification_channel_name),
            NotificationManager.IMPORTANCE_HIGH,
        ).apply {
            description = context.getString(R.string.notification_channel_description)
            enableVibration(true)
            setShowBadge(true)
            lockscreenVisibility = Notification.VISIBILITY_PRIVATE
        }
        manager.createNotificationChannel(channel)
    }

    /** Разрешены ли уведомления (учитывает и системный переключатель, и POST_NOTIFICATIONS). */
    fun hasPermission(context: Context): Boolean {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            val granted = ContextCompat.checkSelfPermission(
                context,
                Manifest.permission.POST_NOTIFICATIONS,
            ) == PackageManager.PERMISSION_GRANTED
            if (!granted) return false
        }
        return NotificationManagerCompat.from(context).areNotificationsEnabled()
    }

    fun showReminder(context: Context, language: String) {
        if (!hasPermission(context)) return
        ensureChannel(context)
        val russian = language == "ru"
        val body = if (russian) {
            "Как прошёл день? Оцените его от 1 до 10."
        } else {
            "How was your day? Rate it from 1 to 10."
        }
        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_mood)
            .setContentTitle(context.getString(R.string.app_name))
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setColor(ContextCompat.getColor(context, R.color.notification_accent))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setAutoCancel(true)
            .setContentIntent(MoodIntents.rateIntent(context, REQ_CONTENT))
            .addAction(
                R.drawable.ic_stat_mood,
                if (russian) "Оценить" else "Rate",
                MoodIntents.rateIntent(context, REQ_ACTION_RATE),
            )
            .addAction(
                R.drawable.ic_stat_mood,
                if (russian) "Через 30 минут" else "In 30 minutes",
                MoodIntents.snoozeIntent(context, REQ_ACTION_SNOOZE),
            )
        NotificationManagerCompat.from(context).notify(NOTIF_REMINDER, builder.build())
    }

    fun showTest(context: Context, title: String, body: String, language: String): Boolean {
        if (!hasPermission(context)) return false
        ensureChannel(context)
        val russian = language == "ru"
        val builder = NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.drawable.ic_stat_mood)
            .setContentTitle(title.ifBlank { context.getString(R.string.app_name) })
            .setContentText(body)
            .setStyle(NotificationCompat.BigTextStyle().bigText(body))
            .setColor(ContextCompat.getColor(context, R.color.notification_accent))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setCategory(NotificationCompat.CATEGORY_REMINDER)
            .setAutoCancel(true)
            .setContentIntent(MoodIntents.rateIntent(context, REQ_CONTENT))
            .addAction(
                R.drawable.ic_stat_mood,
                if (russian) "Оценить" else "Rate",
                MoodIntents.rateIntent(context, REQ_ACTION_RATE),
            )
        NotificationManagerCompat.from(context).notify(NOTIF_TEST, builder.build())
        return true
    }
}
