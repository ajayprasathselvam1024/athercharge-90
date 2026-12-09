import SwiftUI

public struct ContentView: View {
    @ObservedObject var authViewModel: AuthViewModel
    @ObservedObject var dashboardViewModel: DashboardViewModel
    @ObservedObject var settingsViewModel: ChargingSettingsViewModel
    @ObservedObject var historyViewModel: ChargingHistoryViewModel
    @ObservedObject var logsViewModel: AutomationLogsViewModel
    @ObservedObject var deviceViewModel: DeviceSettingsViewModel

    public init(
        authViewModel: AuthViewModel,
        dashboardViewModel: DashboardViewModel,
        settingsViewModel: ChargingSettingsViewModel,
        historyViewModel: ChargingHistoryViewModel,
        logsViewModel: AutomationLogsViewModel,
        deviceViewModel: DeviceSettingsViewModel
    ) {
        self.authViewModel = authViewModel
        self.dashboardViewModel = dashboardViewModel
        self.settingsViewModel = settingsViewModel
        self.historyViewModel = historyViewModel
        self.logsViewModel = logsViewModel
        self.deviceViewModel = deviceViewModel
    }

    public var body: some View {
        Group {
            if authViewModel.isAuthenticated {
                TabView {
                    DashboardView(viewModel: dashboardViewModel)
                        .tabItem {
                            Label("Dashboard", systemImage: "bolt.batteryblock.fill")
                        }

                    ChargingSettingsView(
                        viewModel: settingsViewModel,
                        dashboardViewModel: dashboardViewModel
                    )
                    .tabItem {
                        Label("Settings", systemImage: "slider.horizontal.3")
                    }

                    ChargingHistoryView(viewModel: historyViewModel)
                        .tabItem {
                            Label("History", systemImage: "clock.arrow.circlepath")
                        }

                    AutomationLogsView(viewModel: logsViewModel)
                        .tabItem {
                            Label("Logs", systemImage: "list.bullet.rectangle")
                        }

                    DeviceSettingsView(
                        viewModel: deviceViewModel,
                        authViewModel: authViewModel
                    )
                    .tabItem {
                        Label("Device", systemImage: "scooter")
                    }
                }
            } else {
                LoginView(viewModel: authViewModel)
            }
        }
    }
}
