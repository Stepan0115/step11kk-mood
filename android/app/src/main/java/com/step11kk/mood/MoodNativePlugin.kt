package com.step11kk.mood

import android.content.Context
import com.getcapacitor.JSObject
import com.getcapacitor.PermissionState
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import com.getcapacitor.annotation.Permission
import com.getcapacitor.annotation.PermissionCallback
import android.Manifest
import android.os.Build
import org.json.JSONObject

/**
 * Мост между веб-частью и Android:
 * снимок данных (для виджета и напоминаний), разрешение на уведомления, тест уведомления.
 */
@CapacitorPlugin(
    name = "MoodNative",
    permissions = [
        Permission(
            alias = "notifications",
            strings = [Manifest.permission.POST_NOTIFICATIONS],
        ),
    ],
)
class MoodNativePlugin : Plugin() {
    private val appContext: Context get() = context.applicationContext

    private fun permissionResult(): JSObject = JSObject().put("granted", NotificationHelper.hasPermission(appContext))

    @PluginMethod
    fun setSnapshot(call: PluginCall) {
        val raw = call.getString("snapshot")
        if (raw == null) {
            call.reject("snapshot is required")
            return
        }
        try {
            JSONObject(raw)
            MoodData.save(appContext, raw)
            ReminderScheduler.rescheduleAll(appContext)
            MoodWidgetRenderer.updateAll(appContext)
            call.resolve()
        } catch (error: Exception) {
            call.reject("invalid_snapshot", error)
        }
    }

    @PluginMethod
    fun getNotificationPermission(call: PluginCall) {
        call.resolve(permissionResult())
    }

    @PluginMethod
    fun requestNotificationPermission(call: PluginCall) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.TIRAMISU) {
            call.resolve(permissionResult())
            return
        }
        val state = getPermissionState("notifications")
        if (state == PermissionState.GRANTED || NotificationHelper.hasPermission(appContext)) {
            call.resolve(permissionResult())
            return
        }
        requestPermissionForAlias("notifications", call, "notificationPermissionCallback")
    }

    @PermissionCallback
    fun notificationPermissionCallback(call: PluginCall) {
        call.resolve(permissionResult())
    }

    @PluginMethod
    fun showTestNotification(call: PluginCall) {
        val title = call.getString("title") ?: "Step11kk Mood"
        val body = call.getString("body") ?: ""
        val snapshot = MoodData.read(appContext)
        val shown = NotificationHelper.showTest(appContext, title, body, snapshot.language)
        call.resolve(JSObject().put("shown", shown))
    }
}
