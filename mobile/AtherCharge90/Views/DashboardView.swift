import SwiftUI
import SwiftData

public struct DashboardView: View {
    @ObservedObject var viewModel: DashboardViewModel
    @Environment(\.modelContext) private var modelContext

    @State private var pendingAction: PendingAction?
    private enum PendingAction: Identifiable {
        case start, stop
        var id: Int { hashValue }
    }

    public init(viewModel: DashboardViewModel) {
        self.viewModel = viewModel
    }

    public var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 20) {
                    if viewModel.isStaleData || !viewModel.backendConnected {
                        StaleWarningBanner(
                            message: viewModel.staleReason ?? "Backend unreachable. Showing cached telemetry.",
                            lastUpdated: viewModel.lastUpdated
                        )
                    }

                    // Header & Status Pills
                    VStack(spacing: 10) {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(viewModel.scooterName)
                                    .font(.title2.bold())
                                Text(viewModel.scooterModel)
                                    .font(.subheadline)
                                    .foregroundStyle(.secondary)
                            }
                            Spacer()
                            if viewModel.providerMode == "mock" {
                                StatusPill(title: "Mock Mode", systemImage: "flask.fill", color: .purple)
                            }
                        }

                        HStack(spacing: 8) {
                            StatusPill(
                                title: viewModel.scooterConnected ? "Scooter Online" : "Scooter Offline",
                                systemImage: viewModel.scooterConnected ? "antenna.radiowaves.left.and.right" : "wifi.slash",
                                color: viewModel.scooterConnected ? .green : .red
                            )
                            StatusPill(
                                title: viewModel.backendConnected ? "Backend Connected" : "Backend Offline",
                                systemImage: viewModel.backendConnected ? "server.rack" : "exclamationmark.icloud",
                                color: viewModel.backendConnected ? .blue : .orange
                            )
                            Spacer()
                        }
                    }

                    // Animated Circular Battery Indicator
                    VStack(spacing: 12) {
                        BatteryRingView(
                            percentage: viewModel.batteryPercent,
                            targetPercent: viewModel.targetPercent,
                            isCharging: viewModel.isCharging,
                            isStale: viewModel.isStaleData
                        )

                        Text(viewModel.statusDescription)
                            .font(.subheadline.weight(.medium))
                            .foregroundStyle(.secondary)
                            .multilineTextAlignment(.center)
                    }
                    .padding(.vertical, 8)

                    // Key Metrics Grid
                    LazyVGrid(columns: [GridItem(.flexible()), GridItem(.flexible())], spacing: 12) {
                        MetricCard(
                            title: "Charging",
                            value: viewModel.chargingStateText,
                            icon: "bolt.fill",
                            tint: viewModel.isCharging ? .green : .secondary
                        )
                        MetricCard(
                            title: "Target Limit",
                            value: "\(viewModel.targetPercent)%",
                            icon: "gauge.with.needle",
                            tint: Color("AccentColor")
                        )
                        MetricCard(
                            title: "Automation",
                            value: viewModel.autoCutoffEnabled ? "Enabled" : "Disabled",
                            icon: "checkmark.shield.fill",
                            tint: viewModel.autoCutoffEnabled ? .green : .orange
                        )
                        MetricCard(
                            title: "Last Updated",
                            value: viewModel.lastUpdated?.formatted(date: .omitted, time: .shortened) ?? "—",
                            icon: "clock.fill",
                            tint: .blue
                        )
                    }

                    if let banner = viewModel.statusBannerMessage {
                        Text(banner)
                            .font(.footnote.weight(.medium))
                            .foregroundStyle(.green)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(12)
                            .background(Color.green.opacity(0.12), in: RoundedRectangle(cornerRadius: 12))
                    }

                    if let error = viewModel.errorMessage {
                        Text(error)
                            .font(.footnote)
                            .foregroundStyle(.red)
                            .frame(maxWidth: .infinity, alignment: .leading)
                    }

                    // Remote Charging Controls
                    HStack(spacing: 12) {
                        Button {
                            if viewModel.confirmManualActions {
                                pendingAction = .start
                            } else {
                                Task { await viewModel.startCharging() }
                            }
                        } label: {
                            Label("Start Charging", systemImage: "bolt.circle.fill")
                                .font(.headline)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 14)
                        }
                        .buttonStyle(.borderedProminent)
                        .disabled(viewModel.isSendingCommand || viewModel.isCharging)

                        Button(role: .destructive) {
                            if viewModel.confirmManualActions {
                                pendingAction = .stop
                            } else {
                                Task { await viewModel.stopCharging() }
                            }
                        } label: {
                            Label("Stop Charging", systemImage: "stop.circle.fill")
                                .font(.headline)
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 14)
                        }
                        .buttonStyle(.bordered)
                        .disabled(viewModel.isSendingCommand || !viewModel.isCharging)
                    }
                }
                .padding()
            }
            .navigationTitle("AtherCharge 90")
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button {
                        Task { await viewModel.refresh() }
                    } label: {
                        if viewModel.isLoading {
                            ProgressView()
                        } else {
                            Image(systemName: "arrow.clockwise")
                        }
                    }
                    .accessibilityLabel("Refresh scooter telemetry")
                }
            }
            .refreshable {
                await viewModel.refresh()
            }
            .alert(item: $pendingAction) { action in
                switch action {
                case .start:
                    return Alert(
                        title: Text("Start Remote Charging?"),
                        message: Text("This sends a remote charging START command to \(viewModel.scooterName)."),
                        primaryButton: .default(Text("Start")) {
                            Task { await viewModel.startCharging() }
                        },
                        secondaryButton: .cancel()
                    )
                case .stop:
                    return Alert(
                        title: Text("Stop Remote Charging?"),
                        message: Text("This sends a remote charging STOP command and verifies charging stops."),
                        primaryButton: .destructive(Text("Stop Charging")) {
                            Task { await viewModel.stopCharging() }
                        },
                        secondaryButton: .cancel()
                    )
                }
            }
            .task {
                viewModel.attachModelContext(modelContext)
                await viewModel.refresh()
            }
        }
    }
}

private struct MetricCard: View {
    let title: String
    let value: String
    let icon: String
    let tint: Color

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            Label(title, systemImage: icon)
                .font(.caption.weight(.semibold))
                .foregroundStyle(.secondary)
            Text(value)
                .font(.title3.bold())
                .foregroundStyle(tint == .secondary ? .primary : tint)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(14)
        .background(Color(.secondarySystemBackground), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
    }
}
