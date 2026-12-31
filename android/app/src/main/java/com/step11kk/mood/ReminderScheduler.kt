package com.step11kk.mood

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import java.time.Instant
import java.time.LocalDate
import java.time.LocalTime
import java.time.ZoneId
import java.time.ZonedDateTime

/**
 * Планирует умные напоминания и ежедневное обновление виджета.
 * Один будильник — ежедневное напоминание, один — отложенное «+30 минут»,
 * один — обновление виджета после полуночи.
 */
object ReminderScheduler {
    const val ACTION_REMIND = "com.step11kk.mood.action.REMIND"
    const val ACTION_SNOOZE_TRIGGER = "com.step11kk.mood.action.SNOOZE_TRIGGER"
    const val ACTION_SNOOZE = "com.step11kk.mood.action.SNOOZE"
    const val ACTION_WIDGET_TICK = "com.step11kk.mood.action.WIDGET_TICK"

    const val SNOOZE_MINUTES = 30L

    private const val REQ_DAILY = 4101
    private const val REQ_SNOOZE = 4102
    private const val REQ_WIDGET = 4103

    private fun parseTime(raw: String): LocalTime? = try {
        LocalTime.parse(raw)
    } catch (_: Exception) {
        null
    }

    /** Пересчитывает все будильники после изменения снимка (настройки, оценки, язык). */
    fun rescheduleAll(context: Context) {
        scheduleNextReminder(context, cancelSnooze = true)
        scheduleWidgetTick(context)
    }

    /** Ставит следующее ежедневное напоминание; если сегодня уже заполнено или время прошло — на завтра. */
    fun scheduleNextReminder(context: Context, cancelSnooze: Boolean) {
        val app = context.applicationContext
        val alarmManager = app.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        cancel(alarmManager, app, REQ_DAILY, ACTION_REMIND)
        if (cancelSnooze) cancel(alarmManager, app, REQ_SNOOZE, ACTION_SNOOZE_TRIGGER)

        val snapshot = MoodData.read(app)
        if (!snapshot.reminderEnabled) return
        val time = parseTime(snapshot.reminderTime) ?: return

        val zone = ZoneId.systemDefault()
        val now = ZonedDateTime.now(zone)
        val today = now.toLocalDate()
        var next = ZonedDateTime.of(today, time, zone)
        val filledToday = snapshot.entries.containsKey(today.toString())
        if (filledToday || !next.isAfter(now)) {
            next = next.plusDays(1)
        }
        setAlarm(
            alarmManager,
            app,
            REQ_DAILY,
            ACTION_REMIND,
            next.toInstant().toEpochMilli(),
        )
    }

    /** Откладывает напоминание на 30 минут, если день ещё не заполнен. */
    fun scheduleSnooze(context: Context) {
        val app = context.applicationContext
        val snapshot = MoodData.read(app)
        val today = LocalDate.now().toString()
        if (!snapshot.reminderEnabled || snapshot.entries.containsKey(today)) return

        val alarmManager = app.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        cancel(alarmManager, app, REQ_SNOOZE, ACTION_SNOOZE_TRIGGER)
        val triggerAt = System.currentTimeMillis() + SNOOZE_MINUTES * 60_000L
        setAlarm(alarmManager, app, REQ_SNOOZE, ACTION_SNOOZE_TRIGGER, triggerAt)
    }

    /** Обновление виджета в начале новых суток. */
    fun scheduleWidgetTick(context: Context) {
        val app = context.applicationContext
        val alarmManager = app.getSystemService(Context.ALARM_SERVICE) as AlarmManager
        cancel(alarmManager, app, REQ_WIDGET, ACTION_WIDGET_TICK)
        val zone = ZoneId.systemDefault()
        val next = LocalDate.now().plusDays(1).atStartOfDay(zone).plusMinutes(1)
        setAlarm(alarmManager, app, REQ_WIDGET, ACTION_WIDGET_TICK, next.toInstant().toEpochMilli())
    }

    private fun setAlarm(
        alarmManager: AlarmManager,
        context: Context,
        requestCode: Int,
        action: String,
        triggerAtMillis: Long,
    ) {
        val intent = Intent(context, ReminderReceiver::class.java).setAction(action)
        val pending = PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
        )
        try {
            val exactAllowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.S || alarmManager.canScheduleExactAlarms()
            if (exactAllowed) {
                alarmManager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pending)
            } else {
                alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pending)
            }
        } catch (_: SecurityException) {
            alarmManager.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, triggerAtMillis, pending)
        }
    }

    private fun cancel(alarmManager: AlarmManager, context: Context, requestCode: Int, action: String) {
        val intent = Intent(context, ReminderReceiver::class.java).setAction(action)
        val pending = PendingIntent.getBroadcast(
            context,
            requestCode,
            intent,
            PendingIntent.FLAG_NO_CREATE or PendingIntent.FLAG_IMMUTABLE,
        ) ?: return
        alarmManager.cancel(pending)
        pending.cancel()
    }
}
