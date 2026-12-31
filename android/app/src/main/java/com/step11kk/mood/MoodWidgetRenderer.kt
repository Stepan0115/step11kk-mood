package com.step11kk.mood

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.os.Bundle
import android.widget.RemoteViews
import androidx.core.content.ContextCompat
import java.time.LocalDate

/**
 * Рисует виджет настроения в одной из пяти адаптивных раскладок:
 * 2×2 (small), 3×2 (medium), 4×2 (wide short), 3×3+ (tall), 4×3+ (wide).
 */
object MoodWidgetRenderer {
    private const val KIND_SMALL = 0
    private const val KIND_MEDIUM = 1
    private const val KIND_WIDE_SHORT = 2
    private const val KIND_TALL = 3
    private const val KIND_WIDE = 4
    private const val WIDGET_CLICK_REQUEST = 4401

    private val DAY_COL_IDS = intArrayOf(
        R.id.widget_day_col_0, R.id.widget_day_col_1, R.id.widget_day_col_2,
        R.id.widget_day_col_3, R.id.widget_day_col_4, R.id.widget_day_col_5,
        R.id.widget_day_col_6,
    )
    private val DAY_EMOJI_IDS = intArrayOf(
        R.id.widget_day_emoji_0, R.id.widget_day_emoji_1, R.id.widget_day_emoji_2,
        R.id.widget_day_emoji_3, R.id.widget_day_emoji_4, R.id.widget_day_emoji_5,
        R.id.widget_day_emoji_6,
    )
    private val DAY_LABEL_IDS = intArrayOf(
        R.id.widget_day_label_0, R.id.widget_day_label_1, R.id.widget_day_label_2,
        R.id.widget_day_label_3, R.id.widget_day_label_4, R.id.widget_day_label_5,
        R.id.widget_day_label_6,
    )

    fun updateAll(context: Context) {
        val app = context.applicationContext
        val manager = AppWidgetManager.getInstance(app) ?: return
        val ids = manager.getAppWidgetIds(ComponentName(app, MoodWidgetProvider::class.java))
        if (ids == null || ids.isEmpty()) return
        for (id in ids) updateWidget(app, manager, id)
    }

    fun updateWidget(context: Context, manager: AppWidgetManager, widgetId: Int) {
        val options = manager.getAppWidgetOptions(widgetId)
        manager.updateAppWidget(widgetId, build(context, pickKind(options)))
    }

    private fun pickKind(options: Bundle): Int {
        val width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 180)
        val height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT, 110)
        return when {
            width >= 250 && height >= 180 -> KIND_WIDE
            width >= 250 -> KIND_WIDE_SHORT
            height >= 180 -> KIND_TALL
            width < 175 -> KIND_SMALL
            else -> KIND_MEDIUM
        }
    }

    private fun build(context: Context, kind: Int): RemoteViews {
        val snapshot = MoodData.read(context)
        val russian = snapshot.russian
        val today = LocalDate.now()
        val todayScore = snapshot.entries[today.toString()]

        val layoutId = when (kind) {
            KIND_SMALL -> R.layout.widget_small
            KIND_WIDE_SHORT -> R.layout.widget_wide_short
            KIND_TALL -> R.layout.widget_tall
            KIND_WIDE -> R.layout.widget_wide
            else -> R.layout.widget_medium
        }
        val views = RemoteViews(context.packageName, layoutId)
        views.setOnClickPendingIntent(
            R.id.widget_root,
            MoodIntents.rateIntent(context, WIDGET_CLICK_REQUEST),
        )

        val emoji = if (todayScore != null) MoodData.level(todayScore).emoji else "📝"
        val scoreText: String
        val statusText: String
        if (todayScore != null) {
            scoreText = MoodData.formatScore(todayScore, russian, compact = kind == KIND_SMALL)
            statusText = MoodData.level(todayScore).label(russian)
        } else {
            scoreText = "?"
            statusText = if (russian) "Оценить день" else "Rate the day"
        }
        views.setTextViewText(R.id.widget_emoji, emoji)
        views.setTextViewText(R.id.widget_score, scoreText)
        views.setTextViewText(R.id.widget_status, statusText)

        if (kind == KIND_WIDE) {
            val hint = when {
                todayScore != null && russian -> "Нажмите, чтобы изменить"
                todayScore != null -> "Tap to edit"
                russian -> "Нажмите, чтобы оценить"
                else -> "Tap to rate"
            }
            views.setTextViewText(R.id.widget_hint, hint)
        }

        if (kind != KIND_SMALL) {
            bindStrip(context, views, snapshot, today, russian)
        }

        if (kind == KIND_WIDE_SHORT || kind == KIND_TALL || kind == KIND_WIDE) {
            val average = MoodData.weeklyAverage(today, snapshot.entries)
            val formatted = MoodData.formatMean(average, russian)
            val label = when {
                kind == KIND_WIDE && russian -> "Среднее за 7 дней: $formatted"
                kind == KIND_WIDE -> "7-day avg: $formatted"
                russian -> "Среднее: $formatted"
                else -> "Avg: $formatted"
            }
            views.setTextViewText(R.id.widget_avg, label)
        }
        return views
    }

    private fun bindStrip(
        context: Context,
        views: RemoteViews,
        snapshot: MoodSnapshot,
        today: LocalDate,
        russian: Boolean,
    ) {
        val days = MoodData.lastSevenDays(today, snapshot.entries)
        val accent = ContextCompat.getColor(context, R.color.widget_accent)
        val muted = ContextCompat.getColor(context, R.color.widget_muted)
        val text = ContextCompat.getColor(context, R.color.widget_text)
        for (index in 0 until 7) {
            val (date, score) = days[index]
            val isToday = date == today
            views.setTextViewText(
                DAY_EMOJI_IDS[index],
                if (score != null) MoodData.level(score).emoji else "·",
            )
            views.setTextColor(DAY_EMOJI_IDS[index], if (score != null) text else muted)
            views.setTextViewText(DAY_LABEL_IDS[index], MoodData.weekdayShort(date.dayOfWeek, russian))
            views.setTextColor(DAY_LABEL_IDS[index], if (isToday) accent else muted)
            views.setInt(
                DAY_COL_IDS[index],
                "setBackgroundResource",
                if (isToday) R.drawable.widget_day_today else 0,
            )
        }
    }
}
