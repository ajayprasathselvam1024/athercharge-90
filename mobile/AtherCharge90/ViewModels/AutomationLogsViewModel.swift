import Foundation

@MainActor
public final class AutomationLogsViewModel: ObservableObject {
    @Published public var logs: [AutomationLogModel] = []
    @Published public var notifications: [NotificationLogModel] = []
    @Published public var isLoading: Bool = false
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
            async let logsTask = backendService.getAutomationLogs(page: 1)
            async let notifTask = backendService.getNotifications(page: 1)
            let (logsResponse, notifResponse) = try await (logsTask, notifTask)
            self.logs = logsResponse.items
            self.notifications = notifResponse.items
        } catch {
            self.errorMessage = error.localizedDescription
        }
    }
}
