import Foundation

public protocol BackendServiceProtocol: Sendable {
    func login(email: String, password: String) async throws -> AuthTokensResponse
    func register(email: String, password: String, displayName: String) async throws -> AuthTokensResponse
    func logout() async
    func registerDeviceToken(_ deviceToken: String) async throws
    func checkHealth() async throws -> HealthResponse
    func getScooterSummary() async throws -> ScooterSummaryModel
    func getBatteryReading() async throws -> BatteryReadingModel
    func getChargingStatus() async throws -> ChargingStatusModel
    func getChargingSettings() async throws -> ChargingSettingsModel
    func updateChargingSettings(_ req: UpdateChargingSettingsRequest) async throws -> ChargingSettingsModel
    func startCharging() async throws -> RemoteCommandResultModel
    func stopCharging() async throws -> RemoteCommandResultModel
    func getChargingHistory(page: Int) async throws -> PaginatedResponse<ChargingSessionModel>
    func getAutomationLogs(page: Int) async throws -> PaginatedResponse<AutomationLogModel>
    func getIntegrationStatus() async throws -> IntegrationStatusModel
    func testIntegrationConnection() async throws -> ConnectionTestResultModel
    func disconnectIntegration() async throws -> IntegrationStatusModel
    func getNotifications(page: Int) async throws -> PaginatedResponse<NotificationLogModel>
}

public final class BackendService: BackendServiceProtocol {
    private let apiClient: APIClient
    private let tokenStore: TokenStoreProtocol

    public init(
        apiClient: APIClient = APIClient(),
        tokenStore: TokenStoreProtocol = KeychainHelper.shared
    ) {
        self.apiClient = apiClient
        self.tokenStore = tokenStore
    }

    public func login(email: String, password: String) async throws -> AuthTokensResponse {
        struct Payload: Encodable, Sendable {
            let email: String
            let password: String
        }
        let response: AuthTokensResponse = try await apiClient.request(
            path: "/auth/login",
            method: "POST",
            body: Payload(email: email, password: password),
            requiresAuth: false
        )
        try tokenStore.saveAccessToken(response.accessToken)
        try tokenStore.saveRefreshToken(response.refreshToken)
        return response
    }

    public func register(email: String, password: String, displayName: String) async throws -> AuthTokensResponse {
        struct Payload: Encodable, Sendable {
            let email: String
            let password: String
            let displayName: String
        }
        let response: AuthTokensResponse = try await apiClient.request(
            path: "/auth/register",
            method: "POST",
            body: Payload(email: email, password: password, displayName: displayName),
            requiresAuth: false
        )
        try tokenStore.saveAccessToken(response.accessToken)
        try tokenStore.saveRefreshToken(response.refreshToken)
        return response
    }

    public func logout() async {
        struct Payload: Encodable, Sendable {
            let refreshToken: String
        }
        if let refreshToken = tokenStore.loadRefreshToken() {
            let _: [String: Bool]? = try? await apiClient.request(
                path: "/auth/logout",
                method: "POST",
                body: Payload(refreshToken: refreshToken)
            )
        }
        tokenStore.clearTokens()
    }

    public func registerDeviceToken(_ deviceToken: String) async throws {
        struct Payload: Encodable, Sendable {
            let deviceToken: String
        }
        let _: [String: Bool] = try await apiClient.request(
            path: "/auth/device-token",
            method: "POST",
            body: Payload(deviceToken: deviceToken)
        )
    }

    public func checkHealth() async throws -> HealthResponse {
        try await apiClient.request(path: "/health", requiresAuth: false)
    }

    public func getScooterSummary() async throws -> ScooterSummaryModel {
        try await apiClient.request(path: "/scooter")
    }

    public func getBatteryReading() async throws -> BatteryReadingModel {
        try await apiClient.request(path: "/scooter/battery")
    }

    public func getChargingStatus() async throws -> ChargingStatusModel {
        try await apiClient.request(path: "/scooter/charging-status")
    }

    public func getChargingSettings() async throws -> ChargingSettingsModel {
        try await apiClient.request(path: "/charging/settings")
    }

    public func updateChargingSettings(_ req: UpdateChargingSettingsRequest) async throws -> ChargingSettingsModel {
        try await apiClient.request(path: "/charging/settings", method: "PATCH", body: req)
    }

    public func startCharging() async throws -> RemoteCommandResultModel {
        try await apiClient.request(path: "/charging/start", method: "POST")
    }

    public func stopCharging() async throws -> RemoteCommandResultModel {
        try await apiClient.request(path: "/charging/stop", method: "POST")
    }

    public func getChargingHistory(page: Int = 1) async throws -> PaginatedResponse<ChargingSessionModel> {
        try await apiClient.request(path: "/charging/history?page=\(page)&limit=25")
    }

    public func getAutomationLogs(page: Int = 1) async throws -> PaginatedResponse<AutomationLogModel> {
        try await apiClient.request(path: "/charging/automation-logs?page=\(page)&limit=50")
    }

    public func getIntegrationStatus() async throws -> IntegrationStatusModel {
        try await apiClient.request(path: "/integration/status")
    }

    public func testIntegrationConnection() async throws -> ConnectionTestResultModel {
        try await apiClient.request(path: "/integration/test", method: "POST")
    }

    public func disconnectIntegration() async throws -> IntegrationStatusModel {
        try await apiClient.request(path: "/integration/disconnect", method: "POST")
    }

    public func getNotifications(page: Int = 1) async throws -> PaginatedResponse<NotificationLogModel> {
        try await apiClient.request(path: "/notifications?page=\(page)&limit=30")
    }
}
