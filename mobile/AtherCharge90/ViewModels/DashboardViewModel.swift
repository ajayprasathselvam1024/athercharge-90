import Foundation
import SwiftData

@MainActor
public final class DashboardViewModel: ObservableObject {
    @Published public var scooterName: String = "Ather Rizta Z"
    @Published public var scooterModel: String = "Rizta Z"
    @Published public var batteryPercent: Int = 0
    @Published public var targetPercent: Int = 90
    @Published public var isCharging: Bool = false
    @Published public var chargingStateText: String = "Unknown"
    @Published public var autoCutoffEnabled: Bool = true
    @Published public var scooterConnected: Bool = false
    @Published public var backendConnected: Bool = false
    @Published public var isStaleData: Bool = false
    @Published public var staleReason: String?
    @Published public var lastUpdated: Date?
    @Published public var providerMode: String = "mock"
    @Published public var estimatedRangeKm: Double?
    @Published public var confirmManualActions: Bool = true

    @Published public var isLoading: Bool = false
    @Published public var isSendingCommand: Bool = false
    @Published public var statusBannerMessage: String?
    @Published public var errorMessage: String?

    private let backendService: BackendServiceProtocol
    private var modelContext: ModelContext?

    public init(backendService: BackendServiceProtocol = BackendService()) {
        self.backendService = backendService
    }

    public func attachModelContext(_ context: ModelContext) {
        self.modelContext = context
        loadCachedSnapshotIfAvailable()
    }

    public func refresh() async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }

        do {
            async let healthTask = backendService.checkHealth()
            async let scooterTask = backendService.getScooterSummary()
            async let batteryTask = backendService.getBatteryReading()
            async let chargingTask = backendService.getChargingStatus()
            async let settingsTask = backendService.getChargingSettings()

            let (health, scooter, battery, charging, settings) = try await (
                healthTask,
                scooterTask,
                batteryTask,
                chargingTask,
                settingsTask
            )

            self.backendConnected = (health.status == "ok")
            self.scooterName = scooter.name
            self.scooterModel = scooter.model
            self.providerMode = scooter.providerMode
            self.batteryPercent = battery.batteryPercent
            self.estimatedRangeKm = battery.estimatedRangeKm
            self.isCharging = charging.isCharging
            self.chargingStateText = Self.formatChargingState(charging.chargingState, isCharging: charging.isCharging)
            self.scooterConnected = battery.isConnected && charging.isConnected
            self.targetPercent = settings.targetPercent
            self.autoCutoffEnabled = settings.autoCutoffEnabled
            self.confirmManualActions = settings.confirmManualActions
            self.isStaleData = battery.isStale || charging.isStale
            self.lastUpdated = battery.sourceTimestamp ?? scooter.lastSyncedAt ?? Date()
            self.staleReason = self.isStaleData
                ? "Scooter telemetry is older than threshold; automatic cutoff will wait for fresh data."
                : nil

            persistCachedSnapshot(scooterId: scooter.id)
        } catch {
            self.backendConnected = false
            self.isStaleData = true
            self.staleReason = error.localizedDescription
            self.errorMessage = error.localizedDescription
            loadCachedSnapshotIfAvailable()
        }
    }

    public func startCharging() async {
        await performRemoteCommand { [backendService] in
            try await backendService.startCharging()
        }
    }

    public func stopCharging() async {
        await performRemoteCommand { [backendService] in
            try await backendService.stopCharging()
        }
    }

    private func performRemoteCommand(_ action: () async throws -> RemoteCommandResultModel) async {
        isSendingCommand = true
        errorMessage = nil
        statusBannerMessage = nil
        defer { isSendingCommand = false }

        do {
            let result = try await action()
            statusBannerMessage = result.message
            await refresh()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func persistCachedSnapshot(scooterId: String) {
        guard let modelContext else { return }
        let descriptor = FetchDescriptor<CachedScooterSnapshot>(
            predicate: #Predicate { $0.scooterId == scooterId }
        )
        if let existing = try? modelContext.fetch(descriptor).first {
            existing.scooterName = scooterName
            existing.model = scooterModel
            existing.batteryPercent = batteryPercent
            existing.chargingState = chargingStateText
            existing.isCharging = isCharging
            existing.isScooterConnected = scooterConnected
            existing.targetPercent = targetPercent
            existing.autoCutoffEnabled = autoCutoffEnabled
            existing.providerMode = providerMode
            existing.lastUpdatedAt = lastUpdated ?? Date()
            existing.cachedAt = Date()
        } else {
            let item = CachedScooterSnapshot(
                scooterId: scooterId,
                scooterName: scooterName,
                model: scooterModel,
                batteryPercent: batteryPercent,
                chargingState: chargingStateText,
                isCharging: isCharging,
                isScooterConnected: scooterConnected,
                targetPercent: targetPercent,
                autoCutoffEnabled: autoCutoffEnabled,
                providerMode: providerMode,
                lastUpdatedAt: lastUpdated ?? Date()
            )
            modelContext.insert(item)
        }
        try? modelContext.save()
    }

    private func loadCachedSnapshotIfAvailable() {
        guard let modelContext else { return }
        let descriptor = FetchDescriptor<CachedScooterSnapshot>(
            sortBy: [SortDescriptor(\.cachedAt, order: .reverse)]
        )
        if let cached = try? modelContext.fetch(descriptor).first {
            self.scooterName = cached.scooterName
            self.scooterModel = cached.model
            self.batteryPercent = cached.batteryPercent
            self.chargingStateText = cached.chargingState
            self.isCharging = cached.isCharging
            self.scooterConnected = cached.isScooterConnected
            self.targetPercent = cached.targetPercent
            self.autoCutoffEnabled = cached.autoCutoffEnabled
            self.providerMode = cached.providerMode
            self.lastUpdated = cached.lastUpdatedAt
        }
    }

    public static func formatChargingState(_ raw: String, isCharging: Bool) -> String {
        if isCharging { return "Active" }
        switch raw {
        case "CHARGED": return "Charged"
        case "DISCONNECTED": return "Disconnected"
        case "NOT_CHARGING": return "Stopped"
        default: return "Idle"
        }
    }

    public var statusDescription: String {
        if !backendConnected && lastUpdated != nil {
            return "Offline — showing cached snapshot."
        }
        if !scooterConnected {
            return "Scooter disconnected."
        }
        if isStaleData {
            return "Telemetry stale — awaiting fresh reading."
        }
        if isCharging && autoCutoffEnabled {
            return "Monitoring battery for \(targetPercent)% cutoff."
        }
        if isCharging {
            return "Charging active (auto cutoff disabled)."
        }
        return "Standing by."
    }
}
