import SwiftUI
import SwiftData

public struct ChargingHistoryView: View {
    @ObservedObject var viewModel: ChargingHistoryViewModel
    @Environment(\.modelContext) private var modelContext

    public init(viewModel: ChargingHistoryViewModel) {
        self.viewModel = viewModel
    }

    public var body: some View {
        NavigationStack {
            Group {
                if viewModel.isLoading && viewModel.sessions.isEmpty {
                    ProgressView("Loading charging history...")
                } else if viewModel.sessions.isEmpty {
                    ContentUnavailableView(
                        "No Charging Sessions Yet",
                        systemImage: "clock.arrow.circlepath",
                        description: Text("Completed and active charging sessions will appear here.")
                    )
                } else {
                    List {
                        if let error = viewModel.errorMessage {
                            Text("Showing cached history (\(error))")
                                .font(.caption)
                                .foregroundStyle(.orange)
                        }

                        ForEach(viewModel.sessions) { session in
                            SessionRowView(session: session)
                        }
                    }
                }
            }
            .navigationTitle("Charging History")
            .refreshable {
                await viewModel.load()
            }
            .task {
                viewModel.attachModelContext(modelContext)
                await viewModel.load()
            }
        }
    }
}

private struct SessionRowView: View {
    let session: ChargingSessionModel

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            HStack {
                Text(session.startedAt.formatted(date: .abbreviated, time: .shortened))
                    .font(.headline)
                Spacer()
                StatusPill(
                    title: session.cutoffVerified ? "Verified Stop" : session.status,
                    systemImage: session.cutoffVerified ? "checkmark.seal.fill" : "bolt.fill",
                    color: session.cutoffVerified ? .green : (session.status == "FAILED" ? .red : .blue)
                )
            }

            HStack(spacing: 16) {
                Label("\(session.startBatteryPercent)% → \(session.finalBatteryPercent.map { "\($0)%" } ?? "…")", systemImage: "battery.75")
                Label("Target \(session.targetPercent)%", systemImage: "target")
            }
            .font(.subheadline)
            .foregroundStyle(.secondary)

            HStack {
                Text("Stop: \(formatStopReason(session.stopReason))")
                Spacer()
                if let sec = session.durationSeconds {
                    Text(formatDuration(sec))
                }
            }
            .font(.caption)
            .foregroundStyle(.secondary)
        }
        .padding(.vertical, 4)
    }

    private func formatStopReason(_ reason: String?) -> String {
        switch reason {
        case "AUTO_CUTOFF": return "Automatic Cutoff"
        case "MANUAL_APP": return "Manual Stop"
        case "EXTERNAL_UNPLUG": return "Unplugged"
        case "FULL_CHARGE": return "100% Full"
        case "ERROR": return "Error"
        default: return "In Progress"
        }
    }

    private func formatDuration(_ seconds: Int) -> String {
        let h = seconds / 3600
        let m = (seconds % 3600) / 60
        return h > 0 ? "\(h)h \(m)m" : "\(m)m"
    }
}
