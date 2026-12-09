import SwiftUI

public struct DeviceSettingsView: View {
    @ObservedObject var viewModel: DeviceSettingsViewModel
    @ObservedObject var authViewModel: AuthViewModel
    @ObservedObject var notificationManager = NotificationManager.shared

    @State private var showDisconnectConfirm = false

    public init(viewModel: DeviceSettingsViewModel, authViewModel: AuthViewModel) {
        self.viewModel = viewModel
        self.authViewModel = authViewModel
    }

    public var body: some View {
        NavigationStack {
            Form {
                Section("Scooter Information") {
                    LabeledContent("Vehicle", value: viewModel.scooter?.name ?? "Ather Rizta Z")
                    LabeledContent("Model", value: viewModel.scooter?.model ?? "Rizta Z")
                    LabeledContent("Registration", value: viewModel.scooter?.registrationNumber ?? "Not set")
                }

                Section("Integration Status") {
                    LabeledContent("Provider", value: viewModel.integration?.providerName ?? "—")
                    LabeledContent("Connection", value: (viewModel.scooter?.isConnected ?? false) ? "Connected" : "Disconnected")
                    LabeledContent("Auth Status", value: viewModel.integration?.authStatus ?? "—")
                    LabeledContent(
                        "Last Sync",
                        value: viewModel.integration?.lastSuccessSyncAt?.formatted(date: .abbreviated, time: .shortened) ?? "Never"
                    )

                    Button {
                        Task { await viewModel.testConnection() }
                    } label: {
                        HStack {
                            Label("Test Connection", systemImage: "network")
                            Spacer()
                            if viewModel.isTesting {
                                ProgressView()
                            }
                        }
                    }
                    .disabled(viewModel.isTesting)
                }

                Section("iPhone Notifications") {
                    LabeledContent("Permission", value: permissionLabel)
                    Button("Enable / Refresh Push Permissions") {
                        Task { await notificationManager.requestPermissionAndRegister() }
                    }
                }

                if let status = viewModel.statusMessage {
                    Section {
                        Text(status)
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
                    Button(role: .destructive) {
                        showDisconnectConfirm = true
                    } label: {
                        Label("Disconnect Integration", systemImage: "link.badge.plus")
                    }

                    Button(role: .destructive) {
                        Task { await authViewModel.signOut() }
                    } label: {
                        Label("Sign Out", systemImage: "rectangle.portrait.and.arrow.right")
                    }
                }
            }
            .navigationTitle("Device Settings")
            .task {
                await viewModel.load()
                await notificationManager.refreshStatus()
            }
            .alert("Disconnect Scooter Integration?", isPresented: $showDisconnectConfirm) {
                Button("Disconnect", role: .destructive) {
                    Task { await viewModel.disconnectIntegration() }
                }
                Button("Cancel", role: .cancel) {}
            } message: {
                Text("Automated monitoring and remote charging cutoff will pause until reconnected.")
            }
        }
    }

    private var permissionLabel: String {
        switch notificationManager.authorizationStatus {
        case .authorized, .provisional, .ephemeral: return "Enabled"
        case .denied: return "Denied (Open Settings)"
        case .notDetermined: return "Not Configured"
        @unknown default: return "Unknown"
        }
    }
}
