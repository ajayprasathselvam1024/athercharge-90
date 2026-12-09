import Foundation

@MainActor
public final class DeviceSettingsViewModel: ObservableObject {
    @Published public var scooter: ScooterSummaryModel?
    @Published public var integration: IntegrationStatusModel?
    @Published public var lastTestResult: ConnectionTestResultModel?
    @Published public var isLoading: Bool = false
    @Published public var isTesting: Bool = false
    @Published public var errorMessage: String?
    @Published public var statusMessage: String?

    private let backendService: BackendServiceProtocol

    public init(backendService: BackendServiceProtocol = BackendService()) {
        self.backendService = backendService
    }

    public func load() async {
        isLoading = true
        errorMessage = nil
        defer { isLoading = false }

        do {
            async let scooterTask = backendService.getScooterSummary()
            async let integrationTask = backendService.getIntegrationStatus()
            let (scooterRes, intRes) = try await (scooterTask, integrationTask)
            self.scooter = scooterRes
            self.integration = intRes
        } catch {
            self.errorMessage = error.localizedDescription
        }
    }

    public func testConnection() async {
        isTesting = true
        errorMessage = nil
        statusMessage = nil
        defer { isTesting = false }

        do {
            let result = try await backendService.testIntegrationConnection()
            self.lastTestResult = result
            self.statusMessage = result.message
            await load()
        } catch {
            self.errorMessage = error.localizedDescription
        }
    }

    public func disconnectIntegration() async {
        isLoading = true
        errorMessage = nil
        statusMessage = nil
        defer { isLoading = false }

        do {
            self.integration = try await backendService.disconnectIntegration()
            self.statusMessage = "Integration disconnected."
        } catch {
            self.errorMessage = error.localizedDescription
        }
    }
}
