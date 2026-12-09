package com.athercharge90.android.ui

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.athercharge90.android.data.AutomationLogItem
import com.athercharge90.android.data.ChargingSessionItem
import com.athercharge90.android.data.ChargingSettingsData
import com.athercharge90.android.data.IntegrationStatusItem
import com.athercharge90.android.data.JsonParsers
import com.athercharge90.android.data.NotificationItem
import com.athercharge90.android.data.ScooterOverview
import com.athercharge90.android.data.TokenStore
import com.athercharge90.android.network.ApiClient
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import org.json.JSONObject

data class AppUiState(
    val isAuthenticated: Boolean = false,
    val baseUrl: String = TokenStore.DEFAULT_BASE_URL,
    val selectedTab: Int = 0,
    val isBusy: Boolean = false,
    val banner: String? = null,
    val error: String? = null,
    val overview: ScooterOverview? = null,
    val settings: ChargingSettingsData = ChargingSettingsData(),
    val sessions: List<ChargingSessionItem> = emptyList(),
    val logs: List<AutomationLogItem> = emptyList(),
    val notifications: List<NotificationItem> = emptyList(),
    val integration: IntegrationStatusItem? = null,
)

class AppViewModel(application: Application) : AndroidViewModel(application) {
    private val tokenStore = TokenStore(application)
    private val api = ApiClient(tokenStore)

    private val _ui = MutableStateFlow(
        AppUiState(
            isAuthenticated = tokenStore.getAccessToken() != null,
            baseUrl = tokenStore.baseUrl,
        ),
    )
    val ui: StateFlow<AppUiState> = _ui.asStateFlow()

    init {
        loadCachedOverview()
        if (_ui.value.isAuthenticated) {
            refreshAll()
        }
    }

    fun authenticate(
        email: String,
        password: String,
        displayName: String,
        serverUrl: String,
        isRegister: Boolean,
    ) {
        viewModelScope.launch {
            tokenStore.baseUrl = serverUrl
            _ui.update { it.copy(isBusy = true, error = null, banner = null, baseUrl = tokenStore.baseUrl) }
            runCatching {
                if (isRegister) api.register(email.trim(), password, displayName.trim())
                else api.login(email.trim(), password)
            }.onSuccess {
                _ui.update { it.copy(isAuthenticated = true, isBusy = false) }
                refreshAll()
            }.onFailure { err ->
                _ui.update { it.copy(isBusy = false, error = err.message ?: "Authentication failed") }
            }
        }
    }

    fun selectTab(index: Int) {
        _ui.update { it.copy(selectedTab = index, banner = null, error = null) }
        refreshAll()
    }

    fun refreshAll() {
        if (!_ui.value.isAuthenticated) return
        viewModelScope.launch {
            _ui.update { it.copy(isBusy = true, error = null) }
            runCatching {
                coroutineScope {
                    val healthD = async { api.requestData("/health", requiresAuth = false) }
                    val scooterD = async { api.requestData("/scooter") }
                    val batteryD = async { api.requestData("/scooter/battery") }
                    val chargingD = async { api.requestData("/scooter/charging-status") }
                    val settingsD = async { api.requestData("/charging/settings") }
                    val historyD = async { api.requestData("/charging/history?page=1&limit=25") }
                    val logsD = async { api.requestData("/charging/automation-logs?page=1&limit=40") }
                    val notifD = async { api.requestData("/notifications?page=1&limit=30") }
                    val intD = async { api.requestData("/integration/status") }

                    val health = healthD.await()
                    val scooter = scooterD.await()
                    val battery = batteryD.await()
                    val charging = chargingD.await()
                    val settingsObj = settingsD.await()
                    val settings = JsonParsers.parseSettings(settingsObj)

                    val overview = ScooterOverview(
                        scooterId = scooter.optString("id"),
                        name = scooter.optString("name", "Ather Rizta Z"),
                        model = scooter.optString("model", "Rizta Z"),
                        batteryPercent = battery.optInt("batteryPercent", 0),
                        isCharging = charging.optBoolean("isCharging", false),
                        chargingState = charging.optString("chargingState", "UNKNOWN"),
                        scooterConnected = battery.optBoolean("isConnected", false) && charging.optBoolean("isConnected", false),
                        backendConnected = health.optString("status") == "ok",
                        isStale = battery.optBoolean("isStale", false) || charging.optBoolean("isStale", false),
                        targetPercent = settings.targetPercent,
                        autoCutoffEnabled = settings.autoCutoffEnabled,
                        confirmManualActions = settings.confirmManualActions,
                        providerMode = scooter.optString("providerMode", "mock"),
                        lastUpdatedIso = battery.optString("sourceTimestamp").ifBlank { null },
                    )
                    cacheOverview(overview)

                    val sessionsArr = historyD.await().optJSONArray("items")
                    val sessions = buildList {
                        if (sessionsArr != null) {
                            for (i in 0 until sessionsArr.length()) {
                                add(JsonParsers.parseSession(sessionsArr.getJSONObject(i)))
                            }
                        }
                    }

                    val logsArr = logsD.await().optJSONArray("items")
                    val logs = buildList {
                        if (logsArr != null) {
                            for (i in 0 until logsArr.length()) {
                                val o = logsArr.getJSONObject(i)
                                add(
                                    AutomationLogItem(
                                        id = o.optString("id"),
                                        eventType = o.optString("eventType"),
                                        level = o.optString("level"),
                                        message = o.optString("message"),
                                        createdAt = o.optString("createdAt"),
                                    ),
                                )
                            }
                        }
                    }

                    val notifArr = notifD.await().optJSONArray("items")
                    val notifications = buildList {
                        if (notifArr != null) {
                            for (i in 0 until notifArr.length()) {
                                val o = notifArr.getJSONObject(i)
                                add(
                                    NotificationItem(
                                        id = o.optString("id"),
                                        title = o.optString("title"),
                                        body = o.optString("body"),
                                        deliveryChannel = o.optString("deliveryChannel"),
                                        deliveryStatus = o.optString("deliveryStatus"),
                                        createdAt = o.optString("createdAt"),
                                    ),
                                )
                            }
                        }
                    }

                    val intObj = intD.await()
                    val integration = IntegrationStatusItem(
                        providerName = intObj.optString("providerName"),
                        authStatus = intObj.optString("authStatus"),
                        isMock = intObj.optBoolean("isMock", true),
                        lastSuccessSyncAt = if (intObj.isNull("lastSuccessSyncAt")) null else intObj.optString("lastSuccessSyncAt"),
                        lastErrorMessage = if (intObj.isNull("lastErrorMessage")) null else intObj.optString("lastErrorMessage"),
                    )

                    _ui.update {
                        it.copy(
                            isBusy = false,
                            isAuthenticated = tokenStore.getAccessToken() != null,
                            overview = overview,
                            settings = settings,
                            sessions = sessions,
                            logs = logs,
                            notifications = notifications,
                            integration = integration,
                        )
                    }
                }
            }.onFailure { err ->
                _ui.update { state ->
                    state.copy(
                        isBusy = false,
                        isAuthenticated = tokenStore.getAccessToken() != null,
                        error = err.message ?: "Unable to reach backend",
                        overview = state.overview?.copy(backendConnected = false, isStale = true),
                    )
                }
            }
        }
    }

    fun startCharging() = sendCommand("/charging/start")
    fun stopCharging() = sendCommand("/charging/stop")

    private fun sendCommand(path: String) {
        viewModelScope.launch {
            _ui.update { it.copy(isBusy = true, banner = null, error = null) }
            runCatching { api.requestData(path, method = "POST") }
                .onSuccess { data ->
                    _ui.update { it.copy(banner = data.optString("message", "Command completed")) }
                    refreshAll()
                }
                .onFailure { err ->
                    _ui.update { it.copy(isBusy = false, error = err.message) }
                }
        }
    }

    fun updateSettings(next: ChargingSettingsData) {
        viewModelScope.launch {
            _ui.update { it.copy(isBusy = true, banner = null, error = null) }
            val body = JSONObject().apply {
                put("targetPercent", next.targetPercent)
                put("autoCutoffEnabled", next.autoCutoffEnabled)
                put("notificationsEnabled", next.notificationsEnabled)
                put("notifyOnStart", next.notifyOnStart)
                put("notifyOnThreshold", next.notifyOnThreshold)
                put("notifyOnStopVerified", next.notifyOnStopVerified)
                put("notifyOnFailure", next.notifyOnFailure)
                put("confirmManualActions", next.confirmManualActions)
            }
            runCatching { api.requestData("/charging/settings", method = "PATCH", body = body) }
                .onSuccess { data ->
                    val saved = JsonParsers.parseSettings(data)
                    _ui.update { it.copy(isBusy = false, settings = saved, banner = "Settings saved (${saved.targetPercent}% target).") }
                    refreshAll()
                }
                .onFailure { err ->
                    _ui.update { it.copy(isBusy = false, error = err.message) }
                }
        }
    }

    fun testConnection() {
        viewModelScope.launch {
            _ui.update { it.copy(isBusy = true, banner = null, error = null) }
            runCatching { api.requestData("/integration/test", method = "POST") }
                .onSuccess { res ->
                    _ui.update { it.copy(banner = res.optString("message", "Connection tested")) }
                    refreshAll()
                }
                .onFailure { err ->
                    _ui.update { it.copy(isBusy = false, error = err.message) }
                }
        }
    }

    fun disconnectIntegration() {
        viewModelScope.launch {
            _ui.update { it.copy(isBusy = true, banner = null, error = null) }
            runCatching { api.requestData("/integration/disconnect", method = "POST") }
                .onSuccess {
                    _ui.update { it.copy(banner = "Integration disconnected") }
                    refreshAll()
                }
                .onFailure { err ->
                    _ui.update { it.copy(isBusy = false, error = err.message) }
                }
        }
    }

    fun signOut() {
        viewModelScope.launch {
            api.logout()
            _ui.update { AppUiState(isAuthenticated = false, baseUrl = tokenStore.baseUrl) }
        }
    }

    private fun cacheOverview(o: ScooterOverview) {
        val json = JSONObject().apply {
            put("scooterId", o.scooterId)
            put("name", o.name)
            put("model", o.model)
            put("batteryPercent", o.batteryPercent)
            put("isCharging", o.isCharging)
            put("chargingState", o.chargingState)
            put("targetPercent", o.targetPercent)
            put("autoCutoffEnabled", o.autoCutoffEnabled)
            put("providerMode", o.providerMode)
            put("lastUpdatedIso", o.lastUpdatedIso ?: "")
        }
        tokenStore.cachedSnapshotJson = json.toString()
    }

    private fun loadCachedOverview() {
        val raw = tokenStore.cachedSnapshotJson ?: return
        val o = runCatching { JSONObject(raw) }.getOrNull() ?: return
        _ui.update {
            it.copy(
                overview = ScooterOverview(
                    scooterId = o.optString("scooterId"),
                    name = o.optString("name", "Ather Rizta Z"),
                    model = o.optString("model", "Rizta Z"),
                    batteryPercent = o.optInt("batteryPercent", 0),
                    isCharging = o.optBoolean("isCharging", false),
                    chargingState = o.optString("chargingState", "UNKNOWN"),
                    scooterConnected = false,
                    backendConnected = false,
                    isStale = true,
                    targetPercent = o.optInt("targetPercent", 90),
                    autoCutoffEnabled = o.optBoolean("autoCutoffEnabled", true),
                    confirmManualActions = true,
                    providerMode = o.optString("providerMode", "mock"),
                    lastUpdatedIso = o.optString("lastUpdatedIso").ifBlank { null },
                ),
            )
        }
    }
}
