package com.step11kk.mood

import android.content.Context
import org.json.JSONObject
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.format.DateTimeParseException
import java.util.Locale

/** Снимок данных из веб-слоя: язык, настройки напоминания и активные оценки по датам. */
data class MoodSnapshot(
    val language: String,
    val reminderEnabled: Boolean,
    val reminderTime: String,
    val entries: Map<String, Int>,
) {
    val russian: Boolean get() = language == "ru"
}

data class MoodLevel(val score: Int, val emoji: String, val ru: String, val en: String) {
    fun label(russian: Boolean): String = if (russian) ru else en
}

/** Общее хранилище снимка и форматирование для виджета, уведомлений и планировщика. */
object MoodData {
    const val PREFS = "mood_native"
    const val DEFAULT_REMINDER_TIME = "23:00"
    private const val KEY_SNAPSHOT = "snapshot"
    private const val KEY_LAST_REMINDER_DAY = "last_reminder_day"

    private val LEVELS = listOf(
        MoodLevel(1, "😭", "Очень тяжело", "Terrible"),
        MoodLevel(2, "😢", "Тяжело", "Very hard"),
        MoodLevel(3, "😞", "Плохо", "Bad"),
        MoodLevel(4, "😕", "Так себе", "Meh"),
        MoodLevel(5, "😐", "Нейтрально", "Neutral"),
        MoodLevel(6, "🙂", "Неплохо", "Okay"),
        MoodLevel(7, "😊", "Хорошо", "Good"),
        MoodLevel(8, "😄", "Очень хорошо", "Very good"),
        MoodLevel(9, "😁", "Отлично", "Great"),
        MoodLevel(10, "🤩", "Лучший день", "Best day"),
    )

    private val TIME_RE = Regex("^([01]\\d|2[0-3]):[0-5]\\d$")
    private val RU_WEEKDAYS = arrayOf("Пн", "Вт", "Ср", "Чт", "Пт", "Сб", "Вс")
    private val EN_WEEKDAYS = arrayOf("Mo", "Tu", "We", "Th", "Fr", "Sa", "Su")

    private val EMPTY = MoodSnapshot("ru", false, DEFAULT_REMINDER_TIME, emptyMap())

    fun read(context: Context): MoodSnapshot {
        val raw = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_SNAPSHOT, null)
        return parse(raw)
    }

    fun save(context: Context, raw: String) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY_SNAPSHOT, raw).apply()
    }

    /** День, за который уже показывали ежедневное напоминание (защита от дублей). */
    fun lastReminderDay(context: Context): String? =
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY_LAST_REMINDER_DAY, null)

    fun markReminderShown(context: Context, isoDate: String) {
        context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
            .putString(KEY_LAST_REMINDER_DAY, isoDate).apply()
    }

    fun parse(raw: String?): MoodSnapshot {
        if (raw.isNullOrBlank()) return EMPTY
        return try {
            val json = JSONObject(raw)
            val rawLang = json.optString("language", "ru").lowercase(Locale.ROOT)
            val language = if (rawLang == "en") "en" else "ru"
            val rawTime = json.optString("reminderTime", DEFAULT_REMINDER_TIME)
            val reminderTime = if (TIME_RE.matches(rawTime)) rawTime else DEFAULT_REMINDER_TIME
            val entries = LinkedHashMap<String, Int>()
            json.optJSONObject("entries")?.let { obj ->
                val keys = obj.keys()
                while (keys.hasNext()) {
                    val key = keys.next()
                    val score = obj.optInt(key, -1)
                    if (score !in 1..10) continue
                    try {
                        LocalDate.parse(key)
                        entries[key] = score
                    } catch (_: DateTimeParseException) {
                        // Некорректная дата — пропускаем.
                    }
                }
            }
            MoodSnapshot(
                language = language,
                reminderEnabled = json.optBoolean("reminderEnabled", false),
                reminderTime = reminderTime,
                entries = entries,
            )
        } catch (_: Exception) {
            EMPTY
        }
    }

    fun level(score: Int): MoodLevel = LEVELS[score.coerceIn(1, 10) - 1]

    fun weekdayShort(day: DayOfWeek, russian: Boolean): String {
        val index = day.value - 1
        return if (russian) RU_WEEKDAYS[index] else EN_WEEKDAYS[index]
    }

    fun formatScore(score: Int, russian: Boolean, compact: Boolean = false): String = when {
        compact -> "$score/10"
        russian -> "$score из 10"
        else -> "$score / 10"
    }

    fun formatMean(value: Double?, russian: Boolean): String {
        if (value == null) return "—"
        val text = String.format(Locale.US, "%.1f", value)
        return if (russian) text.replace('.', ',') else text
    }

    /** Последние 7 дней по порядку (6 дней назад → сегодня). */
    fun lastSevenDays(today: LocalDate, entries: Map<String, Int>): List<Pair<LocalDate, Int?>> =
        (6 downTo 0).map { offset ->
            val date = today.minusDays(offset.toLong())
            date to entries[date.toString()]
        }

    fun weeklyAverage(today: LocalDate, entries: Map<String, Int>): Double? {
        val scores = lastSevenDays(today, entries).mapNotNull { it.second }
        return if (scores.isEmpty()) null else scores.average()
    }
}
