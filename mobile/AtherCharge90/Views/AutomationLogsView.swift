import SwiftUI

public struct AutomationLogsView: View {
    @ObservedObject var viewModel: AutomationLogsViewModel
    @State private var selectedSegment = 0

    public init(viewModel: AutomationLogsViewModel) {
        self.viewModel = viewModel
    }

    public var body: some View {
        NavigationStack {
            VStack(spacing: 0) {
                Picker("Log Type", selection: $selectedSegment) {
                    Text("Automation Events").tag(0)
                    Text("Notifications").tag(1)
                }
                .pickerStyle(.segmented)
                .padding()

                if viewModel.isLoading && viewModel.logs.isEmpty && viewModel.notifications.isEmpty {
                    Spacer()
                    ProgressView("Loading logs...")
                    Spacer()
                } else if selectedSegment == 0 {
                    List(viewModel.logs) { log in
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Label(log.eventType.replacingOccurrences(of: "_", with: " "), systemImage: iconForLevel(log.level))
                                    .font(.caption.bold())
                                    .foregroundStyle(colorForLevel(log.level))
                                Spacer()
                                Text(log.createdAt.formatted(date: .omitted, time: .standard))
                                    .font(.caption2)
                                    .foregroundStyle(.secondary)
                            }
                            Text(log.message)
                                .font(.subheadline)
                        }
                        .padding(.vertical, 2)
                    }
                    .overlay {
                        if viewModel.logs.isEmpty {
                            ContentUnavailableView("No Automation Logs", systemImage: "list.bullet.rectangle")
                        }
                    }
                } else {
                    List(viewModel.notifications) { item in
                        VStack(alignment: .leading, spacing: 6) {
                            HStack {
                                Text(item.title)
                                    .font(.headline)
                                Spacer()
                                StatusPill(
                                    title: item.deliveryChannel,
                                    systemImage: "bell.fill",
                                    color: item.deliveryStatus == "FAILED" ? .red : .blue
                                )
                            }
                            Text(item.body)
                                .font(.subheadline)
                                .foregroundStyle(.secondary)
                            Text(item.createdAt.formatted(date: .abbreviated, time: .shortened))
                                .font(.caption2)
                                .foregroundStyle(.secondary)
                        }
                        .padding(.vertical, 2)
                    }
                    .overlay {
                        if viewModel.notifications.isEmpty {
                            ContentUnavailableView("No Notifications Yet", systemImage: "bell.slash")
                        }
                    }
                }
            }
            .navigationTitle("Automation Logs")
            .refreshable {
                await viewModel.load()
            }
            .task {
                await viewModel.load()
            }
        }
    }

    private func iconForLevel(_ level: String) -> String {
        switch level {
        case "ERROR": return "xmark.octagon.fill"
        case "WARN": return "exclamationmark.triangle.fill"
        default: return "checkmark.circle.fill"
        }
    }

    private func colorForLevel(_ level: String) -> Color {
        switch level {
        case "ERROR": return .red
        case "WARN": return .orange
        default: return .green
        }
    }
}
