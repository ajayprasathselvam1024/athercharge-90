import Foundation
import SwiftData

@Model
public final class CachedScooterSnapshot {
    @Attribute(.unique) public var scooterId: String
    public var scooterName: String
    public var model: String
    public var batteryPercent: Int
    public var chargingState: String
    public var isCharging: Bool
    public var isScooterConnected: Bool
    public var targetPercent: Int
    public var autoCutoffEnabled: Bool
    public var providerMode: String
    public var lastUpdatedAt: Date
    public var cachedAt: Date

    public init(
        scooterId: String,
        scooterName: String,
        model: String,
        batteryPercent: Int,
        chargingState: String,
        isCharging: Bool,
        isScooterConnected: Bool,
        targetPercent: Int,
        autoCutoffEnabled: Bool,
        providerMode: String,
        lastUpdatedAt: Date,
        cachedAt: Date = Date()
    ) {
        self.scooterId = scooterId
        self.scooterName = scooterName
        self.model = model
        self.batteryPercent = batteryPercent
        self.chargingState = chargingState
        self.isCharging = isCharging
        self.isScooterConnected = isScooterConnected
        self.targetPercent = targetPercent
        self.autoCutoffEnabled = autoCutoffEnabled
        self.providerMode = providerMode
        self.lastUpdatedAt = lastUpdatedAt
        self.cachedAt = cachedAt
    }
}

@Model
public final class CachedChargingSession {
    @Attribute(.unique) public var sessionId: String
    public var status: String
    public var stopReason: String?
    public var targetPercent: Int
    public var startBatteryPercent: Int
    public var finalBatteryPercent: Int?
    public var startedAt: Date
    public var endedAt: Date?
    public var durationSeconds: Int?
    public var cutoffVerified: Bool

    public init(
        sessionId: String,
        status: String,
        stopReason: String?,
        targetPercent: Int,
        startBatteryPercent: Int,
        finalBatteryPercent: Int?,
        startedAt: Date,
        endedAt: Date?,
        durationSeconds: Int?,
        cutoffVerified: Bool
    ) {
        self.sessionId = sessionId
        self.status = status
        self.stopReason = stopReason
        self.targetPercent = targetPercent
        self.startBatteryPercent = startBatteryPercent
        self.finalBatteryPercent = finalBatteryPercent
        self.startedAt = startedAt
        self.endedAt = endedAt
        self.durationSeconds = durationSeconds
        self.cutoffVerified = cutoffVerified
    }
}
