import Foundation

@MainActor
public final class ChargingSettingsViewModel: ObservableObject {
    public let allowedLimits = [80, 85, 90, 95, 100]

    @Published public var targetPercent: Int = 90
    @Published public var autoCutoffEnabled: Bool = true
    @Published public var notificationsEnabled: Bool = true
    @Published public var notifyOnStart: Bool = true
    @Published public var notifyOnThreshold: Bool = true
    @Published public var notifyOnStopVerified: Bool = true
    @Published public var notifyOnFailure: Bool = true
    @Published public var confirmManualActions: Bool = true

    @Published public var isLoading: Bool = false
    @Published public var isSaving: Bool = false
    @Published public var feedbackMessage: String?
    @Published public var errorMessage: String?

    private let backendService: BackendServiceProtocol

    public init(backendService: BackendServiceProtocol = BackendService()) {
        self.backendService = backendService
    }

    public func load() async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }

        do {
            let settings = try await backendService.getChargingSettings()
            apply(settings)
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    public func saveSettings() async {
        isSaving = true
        errorMessage = nil
        feedbackMessage = nil
        defer { isSaving = false }

        do {
            let updated = try await backendService.updateChargingSettings(
                UpdateChargingSettingsRequest(
                    targetPercent: targetPercent,
                    autoCutoffEnabled: autoCutoffEnabled,
                    notificationsEnabled: notificationsEnabled,
                    notifyOnStart: notifyOnStart,
                    notifyOnThreshold: notifyOnThreshold,
                    notifyOnStopVerified: notifyOnStopVerified,
                    notifyOnFailure: notifyOnFailure,
                    confirmManualActions: confirmManualActions
                )
            )
            apply(updated)
            feedbackMessage = "Settings saved (\(updated.targetPercent)% target)."
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func apply(_ settings: ChargingSettingsModel) {
        self.targetPercent = settings.targetPercent
        self.autoCutoffEnabled = settings.autoCutoffEnabled
        self.notificationsEnabled = settings.notificationsEnabled
        self.notifyOnStart = settings.notifyOnStart
        self.notifyOnThreshold = settings.notifyOnThreshold
        self.notifyOnStopVerified = settings.notifyOnStopVerified
        self.notifyOnFailure = settings.notifyOnFailure
        self.confirmManualActions = settings.confirmManualActions
    }
}
