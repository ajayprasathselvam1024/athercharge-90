import Foundation
import SwiftData

@MainActor
public final class ChargingHistoryViewModel: ObservableObject {
    @Published public var sessions: [ChargingSessionModel] = []
    @Published public var isLoading: Bool = false
    @Published public var errorMessage: String?

    private let backendService: BackendServiceProtocol
    private var modelContext: ModelContext?

    public init(backendService: BackendServiceProtocol = BackendService()) {
        self.backendService = backendService
    }

    public func attachModelContext(_ context: ModelContext) {
        self.modelContext = context
        loadCached()
    }

    public func load() async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }

        do {
            let response = try await backendService.getChargingHistory(page: 1)
            self.sessions = response.items
            cache(response.items)
        } catch {
            self.errorMessage = error.localizedDescription
            loadCached()
        }
    }

    private func cache(_ items: [ChargingSessionModel]) {
        guard let modelContext else { return }
        for s in items {
            let id = s.id
            let descriptor = FetchDescriptor<CachedChargingSession>(
                predicate: #Predicate { $0.sessionId == id }
            )
            if let existing = try? modelContext.fetch(descriptor).first {
                existing.status = s.status
                existing.stopReason = s.stopReason
                existing.finalBatteryPercent = s.finalBatteryPercent
                existing.endedAt = s.endedAt
                existing.durationSeconds = s.durationSeconds
                existing.cutoffVerified = s.cutoffVerified
            } else {
                modelContext.insert(
                    CachedChargingSession(
                        sessionId: s.id,
                        status: s.status,
                        stopReason: s.stopReason,
                        targetPercent: s.targetPercent,
                        startBatteryPercent: s.startBatteryPercent,
                        finalBatteryPercent: s.finalBatteryPercent,
                        startedAt: s.startedAt,
                        endedAt: s.endedAt,
                        durationSeconds: s.durationSeconds,
                        cutoffVerified: s.cutoffVerified
                    )
                )
            }
        }
        try? modelContext.save()
    }

    private func loadCached() {
        guard let modelContext else { return }
        let descriptor = FetchDescriptor<CachedChargingSession>(
            sortBy: [SortDescriptor(\.startedAt, order: .reverse)]
        )
        if let cached = try? modelContext.fetch(descriptor), !cached.isEmpty {
            self.sessions = cached.map {
                ChargingSessionModel(
                    id: $0.sessionId,
                    scooterId: "",
                    status: $0.status,
                    stopReason: $0.stopReason,
                    targetPercent: $0.targetPercent,
                    startBatteryPercent: $0.startBatteryPercent,
                    finalBatteryPercent: $0.finalBatteryPercent,
                    startedAt: $0.startedAt,
                    endedAt: $0.endedAt,
                    durationSeconds: $0.durationSeconds,
                    cutoffCommandIssued: false,
                    cutoffVerified: $0.cutoffVerified
                )
            }
        }
    }
}
