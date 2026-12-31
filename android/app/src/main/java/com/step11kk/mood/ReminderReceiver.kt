package com.step11kk.mood

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import java.time.LocalDate

/**
 * Принимает будильники напоминаний, кнопку «+30 минут» и системные события
 * (перезагрузка, смена времени/часового пояса, обновление приложения).
 */
class ReminderReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val app = context.applicationContext
        when (intent.action) {
            ReminderScheduler.ACTION_REMIND -> handleDailyReminder(app)
            ReminderScheduler.ACTION_SNOOZE_TRIGGER -> handleSnoozeTrigger(app)
            ReminderScheduler.ACTION_SNOOZE -> ReminderScheduler.scheduleSnooze(app)
            ReminderScheduler.ACTION_WIDGET_TICK -> {
                MoodWidgetRenderer.updateAll(app)
                ReminderScheduler.scheduleWidgetTick(app)
            }
            Intent.ACTION_BOOT_COMPLETED,
            Intent.ACTION_TIME_CHANGED,
            Intent.ACTION_TIMEZONE_CHANGED,
            Intent.ACTION_MY_PACKAGE_REPLACED,
            Intent.ACTION_LOCALE_CHANGED,
            -> {
                ReminderScheduler.rescheduleAll(app)
                MoodWidgetRenderer.updateAll(app)
            }
        }
    }

    private fun handleDailyReminder(context: Context) {
        val snapshot = MoodData.read(context)
        if (!snapshot.reminderEnabled) {
            ReminderScheduler.scheduleNextReminder(context, cancelSnooze = true)
            return
        }
        val today = LocalDate.now()
        val filledToday = snapshot.entries.containsKey(today.toString())
        val alreadyShown = MoodData.lastReminderDay(context) == today.toString()
        if (!filledToday && !alreadyShown) {
            MoodData.markReminderShown(context, today.toString())
            NotificationHelper.showReminder(context, snapshot.language)
        }
        // Следующее ежедневное напоминание; отложенное «+30 минут» не трогаем.
        ReminderScheduler.scheduleNextReminder(context, cancelSnooze = false)
    }

    private fun handleSnoozeTrigger(context: Context) {
        val snapshot = MoodData.read(context)
        if (!snapshot.reminderEnabled) return
        val today = LocalDate.now().toString()
        if (snapshot.entries.containsKey(today)) return
        NotificationHelper.showReminder(context, snapshot.language)
    }
}
