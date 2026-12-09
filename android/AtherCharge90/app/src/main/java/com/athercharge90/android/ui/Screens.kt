package com.athercharge90.android.ui

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.AssistChip
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Switch
import androidx.compose.material3.Tab
import androidx.compose.material3.TabRow
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.athercharge90.android.data.ChargingSettingsData

@Composable
fun LoginScreen(state: AppUiState, onAuth: (String, String, String, String, Boolean) -> Unit) {
    var isRegister by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var displayName by remember { mutableStateOf("") }
    var serverUrl by remember(state.baseUrl) { mutableStateOf(state.baseUrl) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(24.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Spacer(Modifier.height(16.dp))
        Text("AtherCharge 90", style = MaterialTheme.typography.headlineLarge, fontWeight = FontWeight.Bold)
        Text(
            "Smart EV charging cutoff for Ather Rizta Z",
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
        )

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            FilterChip(selected = !isRegister, onClick = { isRegister = false }, label = { Text("Sign In") })
            FilterChip(selected = isRegister, onClick = { isRegister = true }, label = { Text("Create Account") })
        }

        if (isRegister) {
            OutlinedTextField(
                value = displayName,
                onValueChange = { displayName = it },
                label = { Text("Display Name") },
                modifier = Modifier.fillMaxWidth(),
                singleLine = true,
            )
        }
        OutlinedTextField(
            value = email,
            onValueChange = { email = it },
            label = { Text("Email") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true,
        )
        OutlinedTextField(
            value = password,
            onValueChange = { password = it },
            label = { Text("Password (8+ chars)") },
            visualTransformation = PasswordVisualTransformation(),
            modifier = Modifier.fillMaxWidth(),
            singleLine = true,
        )
        OutlinedTextField(
            value = serverUrl,
            onValueChange = { serverUrl = it },
            label = { Text("Backend URL") },
            modifier = Modifier.fillMaxWidth(),
            singleLine = true,
        )

        state.error?.let {
            Text(it, color = MaterialTheme.colorScheme.error, style = MaterialTheme.typography.bodySmall)
        }

        Button(
            onClick = { onAuth(email, password, displayName, serverUrl, isRegister) },
            enabled = !state.isBusy,
            modifier = Modifier.fillMaxWidth().height(50.dp),
        ) {
            if (state.isBusy) CircularProgressIndicator(modifier = Modifier.padding(end = 8.dp))
            Text(if (isRegister) "Create Account" else "Sign In")
        }
    }
}

@Composable
fun DashboardScreen(state: AppUiState, vm: AppViewModel) {
    val o = state.overview
    var confirmAction by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        if (o?.isStale == true || o?.backendConnected == false) {
            BannerCard(
                title = "Offline / Stale Telemetry",
                message = "Last known reading: ${o.lastUpdatedIso ?: "Unknown"}",
                color = Color(0xFFF59E0B),
            )
        }
        state.banner?.let { BannerCard("Success", it, Color(0xFF00B050)) }
        state.error?.let { BannerCard("Error", it, Color(0xFFEF4444)) }

        Card(shape = RoundedCornerShape(20.dp), modifier = Modifier.fillMaxWidth()) {
            Column(
                modifier = Modifier.padding(16.dp).fillMaxWidth(),
                horizontalAlignment = Alignment.CenterHorizontally,
            ) {
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Column {
                        Text(o?.name ?: "Ather Rizta Z", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                        Text(o?.model ?: "Rizta Z", style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                    if (o?.providerMode == "mock") {
                        AssistChip(onClick = {}, label = { Text("Mock Mode") })
                    }
                }
                Spacer(Modifier.height(8.dp))
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    AssistChip(onClick = {}, label = { Text(if (o?.scooterConnected == true) "Scooter Online" else "Scooter Offline") })
                    AssistChip(onClick = {}, label = { Text(if (o?.backendConnected == true) "Backend Online" else "Backend Offline") })
                }
                Spacer(Modifier.height(12.dp))
                BatteryRing(
                    percentage = o?.batteryPercent ?: 0,
                    targetPercent = o?.targetPercent ?: 90,
                    isCharging = o?.isCharging == true,
                    isStale = o?.isStale == true,
                )
            }
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            MetricBox("Charging", if (o?.isCharging == true) "Active" else "Stopped", Modifier.weight(1f))
            MetricBox("Target", "${o?.targetPercent ?: 90}%", Modifier.weight(1f))
        }
        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            MetricBox("Automation", if (o?.autoCutoffEnabled == true) "Enabled" else "Disabled", Modifier.weight(1f))
            MetricBox("Last Sync", o?.lastUpdatedIso?.take(19)?.replace("T", " ") ?: "—", Modifier.weight(1f))
        }

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
            Button(
                onClick = { if (o?.confirmManualActions != false) confirmAction = "start" else vm.startCharging() },
                enabled = o?.isCharging != true && !state.isBusy,
                modifier = Modifier.weight(1f),
            ) { Text("Start Charging") }
            Button(
                onClick = { if (o?.confirmManualActions != false) confirmAction = "stop" else vm.stopCharging() },
                enabled = o?.isCharging == true && !state.isBusy,
                colors = ButtonDefaults.buttonColors(containerColor = MaterialTheme.colorScheme.error),
                modifier = Modifier.weight(1f),
            ) { Text("Stop Charging") }
        }
    }

    confirmAction?.let { action ->
        AlertDialog(
            onDismissRequest = { confirmAction = null },
            title = { Text(if (action == "start") "Start Charging?" else "Stop Charging?") },
            text = { Text("Send remote ${action.uppercase()} command to ${o?.name ?: "scooter"}?") },
            confirmButton = {
                TextButton(onClick = {
                    confirmAction = null
                    if (action == "start") vm.startCharging() else vm.stopCharging()
                }) { Text("Confirm") }
            },
            dismissButton = { TextButton(onClick = { confirmAction = null }) { Text("Cancel") } },
        )
    }
}

@Composable
fun SettingsScreen(state: AppUiState, vm: AppViewModel) {
    var draft by remember(state.settings) { mutableStateOf(state.settings) }
    val limits = listOf(80, 85, 90, 95, 100)

    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        state.banner?.let { BannerCard("Saved", it, Color(0xFF00B050)) }
        state.error?.let { BannerCard("Error", it, Color(0xFFEF4444)) }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("Charging Limit", fontWeight = FontWeight.Bold)
                Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    limits.forEach { pct ->
                        FilterChip(
                            selected = draft.targetPercent == pct,
                            onClick = { draft = draft.copy(targetPercent = pct) },
                            label = { Text("$pct%") },
                        )
                    }
                }
                ToggleRow("Automatic Cutoff", draft.autoCutoffEnabled) { draft = draft.copy(autoCutoffEnabled = it) }
                ToggleRow("Confirm Remote Actions", draft.confirmManualActions) { draft = draft.copy(confirmManualActions = it) }
            }
        }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Notifications", fontWeight = FontWeight.Bold)
                ToggleRow("Enable Notifications", draft.notificationsEnabled) { draft = draft.copy(notificationsEnabled = it) }
                ToggleRow("Charging Started", draft.notifyOnStart) { draft = draft.copy(notifyOnStart = it) }
                ToggleRow("Threshold Reached", draft.notifyOnThreshold) { draft = draft.copy(notifyOnThreshold = it) }
                ToggleRow("Charging Stopped Verified", draft.notifyOnStopVerified) { draft = draft.copy(notifyOnStopVerified = it) }
                ToggleRow("Failure & Error Alerts", draft.notifyOnFailure) { draft = draft.copy(notifyOnFailure = it) }
            }
        }

        Button(
            onClick = { vm.updateSettings(draft) },
            enabled = !state.isBusy,
            modifier = Modifier.fillMaxWidth().height(50.dp),
        ) { Text("Save Settings") }
    }
}

@Composable
fun HistoryScreen(state: AppUiState) {
    if (state.sessions.isEmpty()) {
        Column(Modifier.fillMaxSize().padding(24.dp), verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally) {
            Text("No charging sessions recorded yet.")
        }
        return
    }
    LazyColumn(modifier = Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        items(state.sessions, key = { it.id }) { s ->
            Card(modifier = Modifier.fillMaxWidth()) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                        Text(s.startedAt.take(19).replace("T", " "), fontWeight = FontWeight.Bold)
                        Text(
                            if (s.cutoffVerified) "Verified Stop" else s.status,
                            color = if (s.cutoffVerified) Color(0xFF00B050) else MaterialTheme.colorScheme.primary,
                            fontWeight = FontWeight.SemiBold,
                        )
                    }
                    Text("${s.startBatteryPercent}% → ${s.finalBatteryPercent?.toString() ?: "…"}% • Target ${s.targetPercent}%")
                    Text("Reason: ${s.stopReason ?: "In progress"}", style = MaterialTheme.typography.bodySmall)
                }
            }
        }
    }
}

@Composable
fun LogsScreen(state: AppUiState) {
    var subTab by remember { mutableIntStateOf(0) }
    Column(modifier = Modifier.fillMaxSize()) {
        TabRow(selectedTabIndex = subTab) {
            Tab(selected = subTab == 0, onClick = { subTab = 0 }, text = { Text("Automation Events") })
            Tab(selected = subTab == 1, onClick = { subTab = 1 }, text = { Text("Notifications") })
        }
        LazyColumn(modifier = Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            if (subTab == 0) {
                items(state.logs, key = { it.id }) { l ->
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(12.dp)) {
                            Text(l.eventType.replace("_", " "), fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelMedium)
                            Text(l.message, style = MaterialTheme.typography.bodyMedium)
                        }
                    }
                }
            } else {
                items(state.notifications, key = { it.id }) { n ->
                    Card(modifier = Modifier.fillMaxWidth()) {
                        Column(modifier = Modifier.padding(12.dp)) {
                            Text("${n.title} (${n.deliveryChannel})", fontWeight = FontWeight.Bold)
                            Text(n.body, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun DeviceScreen(state: AppUiState, vm: AppViewModel) {
    var showDisconnect by remember { mutableStateOf(false) }
    Column(
        modifier = Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
    ) {
        state.banner?.let { BannerCard("Status", it, Color(0xFF00B050)) }
        state.error?.let { BannerCard("Error", it, Color(0xFFEF4444)) }

        Card(modifier = Modifier.fillMaxWidth()) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Scooter & Integration", fontWeight = FontWeight.Bold)
                Text("Vehicle: ${state.overview?.name ?: "Ather Rizta Z"}")
                Text("Provider: ${state.integration?.providerName ?: "—"}")
                Text("Auth Status: ${state.integration?.authStatus ?: "—"}")
                Text("Last Sync: ${state.integration?.lastSuccessSyncAt ?: "Never"}")
            }
        }

        Button(onClick = { vm.testConnection() }, enabled = !state.isBusy, modifier = Modifier.fillMaxWidth()) {
            Text("Test Connection")
        }
        OutlinedButton(
            onClick = { showDisconnect = true },
            enabled = !state.isBusy,
            modifier = Modifier.fillMaxWidth(),
        ) { Text("Disconnect Integration") }
        OutlinedButton(onClick = { vm.signOut() }, modifier = Modifier.fillMaxWidth()) {
            Text("Sign Out")
        }
    }

    if (showDisconnect) {
        AlertDialog(
            onDismissRequest = { showDisconnect = false },
            title = { Text("Disconnect Integration?") },
            text = { Text("Automatic cutoff will pause until reconnected.") },
            confirmButton = {
                TextButton(onClick = {
                    showDisconnect = false
                    vm.disconnectIntegration()
                }) { Text("Disconnect") }
            },
            dismissButton = { TextButton(onClick = { showDisconnect = false }) { Text("Cancel") } },
        )
    }
}

@Composable
private fun MetricBox(title: String, value: String, modifier: Modifier = Modifier) {
    Card(modifier = modifier, shape = RoundedCornerShape(16.dp)) {
        Column(modifier = Modifier.padding(14.dp)) {
            Text(title, style = MaterialTheme.typography.labelMedium, color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(4.dp))
            Text(value, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun ToggleRow(label: String, checked: Boolean, onCheckedChange: (Boolean) -> Unit) {
    Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
        Text(label, style = MaterialTheme.typography.bodyMedium)
        Switch(checked = checked, onCheckedChange = onCheckedChange)
    }
}

@Composable
private fun BannerCard(title: String, message: String, color: Color) {
    Card(
        colors = CardDefaults.cardColors(containerColor = color.copy(alpha = 0.14f)),
        modifier = Modifier.fillMaxWidth(),
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Text(title, color = color, fontWeight = FontWeight.Bold, style = MaterialTheme.typography.labelLarge)
            Text(message, style = MaterialTheme.typography.bodySmall)
        }
    }
}
