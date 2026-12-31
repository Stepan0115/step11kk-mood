package com.step11kk.mood

import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.net.Uri

/** Общие PendingIntent для виджета, уведомлений и действий напоминания. */
object MoodIntents {
    const val DEEP_LINK = "step11kk-mood://rate"

    /** Открывает приложение на экране «Сегодня», чтобы оценить день. */
    fun rateIntent(context: Context, requestCode: Int): PendingIntent {
        val intent = Intent(Intent.ACTION_VIEW, Uri.parse(DEEP_LINK), context, MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        return PendingIntent.getActivity(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }

    /** Кнопка «Через 30 минут» в уведомлении. */
    fun snoozeIntent(context: Context, requestCode: Int): PendingIntent {
        val intent = Intent(context, ReminderReceiver::class.java).setAction(ReminderScheduler.ACTION_SNOOZE)
        return PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
    }
}
