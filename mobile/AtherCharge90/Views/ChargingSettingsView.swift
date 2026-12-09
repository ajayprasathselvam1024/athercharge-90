import SwiftUI

public struct ChargingSettingsView: View {
    @ObservedObject var viewModel: ChargingSettingsViewModel
    @ObservedObject var dashboardViewModel: DashboardViewModel

    @State private var confirmRemoteAction: RemoteAction?
    private enum RemoteAction: Identifiable {
        case start, stop
        var id: Int { hashValue }
    }

    public init(viewModel: ChargingSettingsViewModel, dashboardViewModel: DashboardViewModel) {
        self.viewModel = viewModel
        self.dashboardViewModel = dashboardViewModel
    }

    public var body: some View {
        NavigationStack {
            Form {
                Section("Charging Cutoff Limit") {
                    Picker("Target Battery Limit", selection: $viewModel.targetPercent) {
                        ForEach(viewModel.allowedLimits, id: \.self) { limit in
                            Text("\(limit)%").tag(limit)
                        }
                    }
                    .pickerStyle(.segmented)

                    Toggle("Automatic Cutoff Enabled", isOn: $viewModel.autoCutoffEnabled)
                    Toggle("Confirm Sensitive Remote Actions", isOn: $viewModel.confirmManualActions)
                }

                Section("Battery Monitoring Status") {
                    LabeledContent("Monitoring State", value: dashboardViewModel.statusDescription)
                    LabeledContent("Scooter Connection", value: dashboardViewModel.scooterConnected ? "Online" : "Offline")
                    LabeledContent("Backend Connection", value: dashboardViewModel.backendConnected ? "Connected" : "Offline")
                }

                Section("Remote Charging Controls") {
                    Button {
                        if viewModel.confirmManualActions {
                            confirmRemoteAction = .start
                        } else {
                            Task { await dashboardViewModel.startCharging() }
                        }
                    } label: {
                        Label("Start Charging Remotely", systemImage: "bolt.fill")
                    }
                    .disabled(dashboardViewModel.isSendingCommand)

                    Button(role: .destructive) {
                        if viewModel.confirmManualActions {
                            confirmRemoteAction = .stop
                        } else {
                            Task { await dashboardViewModel.stopCharging() }
                        }
                    } label: {
                        Label("Stop Charging Remotely", systemImage: "stop.fill")
                    }
                    .disabled(dashboardViewModel.isSendingCommand)
                }

                Section("Notification Preferences") {
                    Toggle("Enable Notifications", isOn: $viewModel.notificationsEnabled)
                    if viewModel.notificationsEnabled {
                        Toggle("Charging Started", isOn: $viewModel.notifyOnStart)
                        Toggle("Threshold Reached", isOn: $viewModel.notifyOnThreshold)
                        Toggle("Charging Stopped Verified", isOn: $viewModel.notifyOnStopVerified)
                        Toggle("Cutoff Failures & Alerts", isOn: $viewModel.notifyOnFailure)
                    }
                }

                if let feedback = viewModel.feedbackMessage {
                    Section {
                        Text(feedback)
                            .foregroundStyle(.green)
                    }
                }

                if let error = viewModel.errorMessage {
                    Section {
                        Text(error)
                            .foregroundStyle(.red)
                    }
                }

                Section {
                    Button {
                        Task {
                            await viewModel.saveSettings()
                            await dashboardViewModel.refresh()
                        }
                    } label: {
                        HStack {
                            Spacer()
                            if viewModel.isSaving {
                                ProgressView()
                            } else {
                                Text("Save Settings").bold()
                            }
                            Spacer()
                        }
                    }
                    .disabled(viewModel.isSaving)
                }
            }
            .navigationTitle("Charging Settings")
            .task {
                await viewModel.load()
            }
            .alert(item: $confirmRemoteAction) { action in
                switch action {
                case .start:
                    return Alert(
                        title: Text("Confirm Start Charging"),
                        message: Text("Send remote START command to \(dashboardViewModel.scooterName)?"),
                        primaryButton: .default(Text("Start")) {
                            Task { await dashboardViewModel.startCharging() }
                        },
                        secondaryButton: .cancel()
                    )
                case .stop:
                    return Alert(
                        title: Text("Confirm Stop Charging"),
                        message: Text("Send remote STOP command and verify charging stops?"),
                        primaryButton: .destructive(Text("Stop")) {
                            Task { await dashboardViewModel.stopCharging() }
                        },
                        secondaryButton: .cancel()
                    )
                }
            }
        }
    }
}
