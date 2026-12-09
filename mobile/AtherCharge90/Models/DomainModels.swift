import Foundation

public struct APIEnvelope<T: Decodable & Sendable>: Decodable, Sendable {
    public let success: Bool
    public let data: T
    public let timestamp: String
    public let requestId: String
}

public struct APIErrorEnvelope: Decodable, Sendable {
    public let success: Bool
    public let error: APIErrorPayload
    public let timestamp: String?
    public let requestId: String?
}

public struct APIErrorPayload: Decodable, Sendable {
    public let code: String
    public let message: String
    public let statusCode: Int
}

public struct AuthUser: Codable, Sendable, Equatable {
    public let id: String
    public let email: String
    public let displayName: String
}

public struct AuthTokensResponse: Decodable, Sendable {
    public let accessToken: String
    public let refreshToken: String
    public let expiresIn: String
    public let user: AuthUser
}

public struct HealthResponse: Decodable, Sendable {
    public let status: String
    public let database: String
    public let providerMode: String
    public let realCutoffEnabled: Bool
    public let uptimeSeconds: Int
}

public struct IntegrationSummary: Codable, Sendable, Equatable {
    public let providerType: String
    public let authStatus: String
    public let lastSuccessSyncAt: Date?
    public let lastErrorMessage: String?
}

public struct IntegrationStatusModel: Codable, Sendable, Equatable {
    public let scooterId: String
    public let scooterName: String
    public let providerType: String
    public let providerName: String
    public let isMock: Bool
    public let authStatus: String
    public let hasStoredCredentials: Bool
    public let lastSuccessSyncAt: Date?
    public let lastErrorMessage: String?
}

public struct ConnectionTestResultModel: Decodable, Sendable, Equatable {
    public let connected: Bool
    public let authValid: Bool
    public let latencyMs: Int
    public let providerName: String
    public let isMock: Bool
    public let message: String
    public let checkedAt: Date
}

public struct ChargingSessionModel: Codable, Identifiable, Sendable, Equatable {
    public let id: String
    public let scooterId: String
    public let status: String
    public let stopReason: String?
    public let targetPercent: Int
    public let startBatteryPercent: Int
    public let finalBatteryPercent: Int?
    public let startedAt: Date
    public let endedAt: Date?
    public let durationSeconds: Int?
    public let cutoffCommandIssued: Bool
    public let cutoffVerified: Bool
}

public struct ScooterSummaryModel: Codable, Sendable, Equatable {
    public let id: String
    public let name: String
    public let model: String
    public let registrationNumber: String?
    public let isConnected: Bool
    public let batteryPercent: Int?
    public let chargingState: String
    public let lastSyncedAt: Date?
    public let targetPercent: Int
    public let autoCutoffEnabled: Bool
    public let integration: IntegrationSummary?
    public let activeSession: ChargingSessionModel?
    public let providerMode: String
}

public struct BatteryReadingModel: Codable, Sendable, Equatable {
    public let scooterId: String
    public let batteryPercent: Int
    public let estimatedRangeKm: Double?
    public let isConnected: Bool
    public let sourceTimestamp: Date?
    public let ageSeconds: Int?
    public let isStale: Bool
    public let providerName: String
}

public struct ChargingStatusModel: Codable, Sendable, Equatable {
    public let scooterId: String
    public let isCharging: Bool
    public let chargerConnected: Bool
    public let chargingState: String
    public let isConnected: Bool
    public let sourceTimestamp: Date?
    public let ageSeconds: Int?
    public let isStale: Bool
    public let targetPercent: Int
    public let autoCutoffEnabled: Bool
    public let activeSession: ChargingSessionModel?
}

public struct ChargingSettingsModel: Codable, Sendable, Equatable {
    public let id: String
    public let scooterId: String
    public let targetPercent: Int
    public let autoCutoffEnabled: Bool
    public let notificationsEnabled: Bool
    public let notifyOnStart: Bool
    public let notifyOnThreshold: Bool
    public let notifyOnStopVerified: Bool
    public let notifyOnFailure: Bool
    public let confirmManualActions: Bool
}

public struct UpdateChargingSettingsRequest: Encodable, Sendable {
    public var targetPercent: Int?
    public var autoCutoffEnabled: Bool?
    public var notificationsEnabled: Bool?
    public var notifyOnStart: Bool?
    public var notifyOnThreshold: Bool?
    public var notifyOnStopVerified: Bool?
    public var notifyOnFailure: Bool?
    public var confirmManualActions: Bool?

    public init(
        targetPercent: Int? = nil,
        autoCutoffEnabled: Bool? = nil,
        notificationsEnabled: Bool? = nil,
        notifyOnStart: Bool? = nil,
        notifyOnThreshold: Bool? = nil,
        notifyOnStopVerified: Bool? = nil,
        notifyOnFailure: Bool? = nil,
        confirmManualActions: Bool? = nil
    ) {
        self.targetPercent = targetPercent
        self.autoCutoffEnabled = autoCutoffEnabled
        self.notificationsEnabled = notificationsEnabled
        self.notifyOnStart = notifyOnStart
        self.notifyOnThreshold = notifyOnThreshold
        self.notifyOnStopVerified = notifyOnStopVerified
        self.notifyOnFailure = notifyOnFailure
        self.confirmManualActions = confirmManualActions
    }
}

public struct RemoteCommandResultModel: Decodable, Sendable {
    public let commandId: String
    public let accepted: Bool
    public let verifiedStopped: Bool?
    public let isCharging: Bool
    public let chargingState: String
    public let message: String
}

public struct AutomationLogModel: Codable, Identifiable, Sendable, Equatable {
    public let id: String
    public let scooterId: String
    public let sessionId: String?
    public let eventType: String
    public let level: String
    public let message: String
    public let createdAt: Date
}

public struct NotificationLogModel: Codable, Identifiable, Sendable, Equatable {
    public let id: String
    public let userId: String
    public let sessionId: String?
    public let eventType: String
    public let title: String
    public let body: String
    public let deliveryChannel: String
    public let deliveryStatus: String
    public let sentAt: Date?
    public let createdAt: Date
}

public struct PaginationMeta: Decodable, Sendable {
    public let page: Int
    public let limit: Int
    public let total: Int
    public let totalPages: Int
}

public struct PaginatedResponse<T: Decodable & Sendable>: Decodable, Sendable {
    public let items: [T]
    public let pagination: PaginationMeta
}
