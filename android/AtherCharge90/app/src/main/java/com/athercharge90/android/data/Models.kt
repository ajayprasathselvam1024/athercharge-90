package com.athercharge90.android.data

import org.json.JSONObject

data class AuthTokens(
    val accessToken: String,
    val refreshToken: String,
    val displayName: String,
)

data class ScooterOverview(
    val scooterId: String,
    val name: String,
    val model: String,
    val batteryPercent: Int,
    val isCharging: Boolean,
    val chargingState: String,
    val scooterConnected: Boolean,
    val backendConnected: Boolean,
    val isStale: Boolean,
    val targetPercent: Int,
    val autoCutoffEnabled: Boolean,
    val confirmManualActions: Boolean,
    val providerMode: String,
    val lastUpdatedIso: String?,
)

data class ChargingSettingsData(
    val targetPercent: Int = 90,
    val autoCutoffEnabled: Boolean = true,
    val notificationsEnabled: Boolean = true,
    val notifyOnStart: Boolean = true,
    val notifyOnThreshold: Boolean = true,
    val notifyOnStopVerified: Boolean = true,
    val notifyOnFailure: Boolean = true,
    val confirmManualActions: Boolean = true,
)

data class ChargingSessionItem(
    val id: String,
    val status: String,
    val stopReason: String?,
    val targetPercent: Int,
    val startBatteryPercent: Int,
    val finalBatteryPercent: Int?,
    val startedAt: String,
    val durationSeconds: Int?,
    val cutoffVerified: Boolean,
)

data class AutomationLogItem(
    val id: String,
    val eventType: String,
    val level: String,
    val message: String,
    val createdAt: String,
)

data class NotificationItem(
    val id: String,
    val title: String,
    val body: String,
    val deliveryChannel: String,
    val deliveryStatus: String,
    val createdAt: String,
)

data class IntegrationStatusItem(
    val providerName: String,
    val authStatus: String,
    val isMock: Boolean,
    val lastSuccessSyncAt: String?,
    val lastErrorMessage: String?,
)

object JsonParsers {
    fun parseSettings(obj: JSONObject): ChargingSettingsData =
        ChargingSettingsData(
            targetPercent = obj.optInt("targetPercent", 90),
            autoCutoffEnabled = obj.optBoolean("autoCutoffEnabled", true),
            notificationsEnabled = obj.optBoolean("notificationsEnabled", true),
            notifyOnStart = obj.optBoolean("notifyOnStart", true),
            notifyOnThreshold = obj.optBoolean("notifyOnThreshold", true),
            notifyOnStopVerified = obj.optBoolean("notifyOnStopVerified", true),
            notifyOnFailure = obj.optBoolean("notifyOnFailure", true),
            confirmManualActions = obj.optBoolean("confirmManualActions", true),
        )

    fun parseSession(obj: JSONObject): ChargingSessionItem =
        ChargingSessionItem(
            id = obj.optString("id"),
            status = obj.optString("status", "UNKNOWN"),
            stopReason = if (obj.isNull("stopReason")) null else obj.optString("stopReason"),
            targetPercent = obj.optInt("targetPercent", 90),
            startBatteryPercent = obj.optInt("startBatteryPercent", 0),
            finalBatteryPercent = if (obj.isNull("finalBatteryPercent")) null else obj.optInt("finalBatteryPercent"),
            startedAt = obj.optString("startedAt"),
            durationSeconds = if (obj.isNull("durationSeconds")) null else obj.optInt("durationSeconds"),
            cutoffVerified = obj.optBoolean("cutoffVerified", false),
        )
}
