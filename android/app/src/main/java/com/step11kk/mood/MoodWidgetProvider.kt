package com.step11kk.mood

import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.Context
import android.os.Bundle

/** Провайдер домашнего виджета «Step11kk Mood». */
class MoodWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, appWidgetManager: AppWidgetManager, appWidgetIds: IntArray) {
        for (id in appWidgetIds) {
            MoodWidgetRenderer.updateWidget(context.applicationContext, appWidgetManager, id)
        }
    }

    override fun onAppWidgetOptionsChanged(
        context: Context,
        appWidgetManager: AppWidgetManager,
        appWidgetId: Int,
        newOptions: Bundle,
    ) {
        super.onAppWidgetOptionsChanged(context, appWidgetManager, appWidgetId, newOptions)
        MoodWidgetRenderer.updateWidget(context.applicationContext, appWidgetManager, appWidgetId)
    }

    override fun onEnabled(context: Context) {
        super.onEnabled(context)
        val app = context.applicationContext
        ReminderScheduler.scheduleWidgetTick(app)
        MoodWidgetRenderer.updateAll(app)
    }

    override fun onDisabled(context: Context) {
        super.onDisabled(context)
        // Последний виджет удалён — будильник полуночного обновления больше не нужен.
        // (Планировщик напоминаний продолжает работать независимо.)
        ReminderScheduler.scheduleWidgetTick(context.applicationContext)
    }
}
