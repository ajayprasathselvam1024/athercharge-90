package com.athercharge90.android

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.padding
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bolt
import androidx.compose.material.icons.filled.DirectionsBike
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.List
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.lifecycle.viewmodel.compose.viewModel
import com.athercharge90.android.ui.AppViewModel
import com.athercharge90.android.ui.DashboardScreen
import com.athercharge90.android.ui.DeviceScreen
import com.athercharge90.android.ui.HistoryScreen
import com.athercharge90.android.ui.LoginScreen
import com.athercharge90.android.ui.LogsScreen
import com.athercharge90.android.ui.SettingsScreen

class MainActivity : ComponentActivity() {
    @OptIn(ExperimentalMaterial3Api::class)
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            val isDark = isSystemInDarkTheme()
            val scheme = if (isDark) {
                darkColorScheme(primary = Color(0xFF16E07A), background = Color(0xFF07110D))
            } else {
                lightColorScheme(primary = Color(0xFF00B050))
            }

            MaterialTheme(colorScheme = scheme) {
                val vm: AppViewModel = viewModel()
                val state by vm.ui.collectAsState()

                if (!state.isAuthenticated) {
                    LoginScreen(state = state) { email, pass, name, url, isReg ->
                        vm.authenticate(email, pass, name, url, isReg)
                    }
                } else {
                    val titles = listOf("AtherCharge 90", "Charging Settings", "Charging History", "Automation Logs", "Device Settings")
                    Scaffold(
                        topBar = {
                            TopAppBar(
                                title = { Text(titles.getOrElse(state.selectedTab) { "AtherCharge 90" }) },
                                actions = {
                                    IconButton(onClick = { vm.refreshAll() }) {
                                        Icon(Icons.Default.Refresh, contentDescription = "Refresh")
                                    }
                                },
                            )
                        },
                        bottomBar = {
                            NavigationBar {
                                NavigationBarItem(
                                    selected = state.selectedTab == 0,
                                    onClick = { vm.selectTab(0) },
                                    icon = { Icon(Icons.Default.Bolt, null) },
                                    label = { Text("Dashboard") },
                                )
                                NavigationBarItem(
                                    selected = state.selectedTab == 1,
                                    onClick = { vm.selectTab(1) },
                                    icon = { Icon(Icons.Default.Settings, null) },
                                    label = { Text("Settings") },
                                )
                                NavigationBarItem(
                                    selected = state.selectedTab == 2,
                                    onClick = { vm.selectTab(2) },
                                    icon = { Icon(Icons.Default.History, null) },
                                    label = { Text("History") },
                                )
                                NavigationBarItem(
                                    selected = state.selectedTab == 3,
                                    onClick = { vm.selectTab(3) },
                                    icon = { Icon(Icons.Default.List, null) },
                                    label = { Text("Logs") },
                                )
                                NavigationBarItem(
                                    selected = state.selectedTab == 4,
                                    onClick = { vm.selectTab(4) },
                                    icon = { Icon(Icons.Default.DirectionsBike, null) },
                                    label = { Text("Device") },
                                )
                            }
                        },
                    ) { padding ->
                        Box(modifier = Modifier.padding(padding)) {
                            when (state.selectedTab) {
                                0 -> DashboardScreen(state, vm)
                                1 -> SettingsScreen(state, vm)
                                2 -> HistoryScreen(state)
                                3 -> LogsScreen(state)
                                else -> DeviceScreen(state, vm)
                            }
                        }
                    }
                }
            }
        }
    }
}
