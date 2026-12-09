-- CreateTable
CREATE TABLE `User` (
    `id` VARCHAR(191) NOT NULL,
    `email` VARCHAR(191) NOT NULL,
    `passwordHash` VARCHAR(191) NOT NULL,
    `displayName` VARCHAR(191) NOT NULL,
    `apnsDeviceToken` VARCHAR(255) NULL,
    `isActive` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `User_email_key`(`email`),
    INDEX `User_email_idx`(`email`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RefreshToken` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `tokenHash` VARCHAR(191) NOT NULL,
    `familyId` VARCHAR(191) NOT NULL,
    `expiresAt` DATETIME(3) NOT NULL,
    `revokedAt` DATETIME(3) NULL,
    `replacedBy` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `RefreshToken_tokenHash_key`(`tokenHash`),
    INDEX `RefreshToken_userId_idx`(`userId`),
    INDEX `RefreshToken_familyId_idx`(`familyId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Scooter` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `externalVehicleId` VARCHAR(191) NOT NULL,
    `name` VARCHAR(191) NOT NULL,
    `model` VARCHAR(191) NOT NULL,
    `registrationNumber` VARCHAR(191) NULL,
    `isConnected` BOOLEAN NOT NULL DEFAULT false,
    `lastBatteryPercent` INTEGER NULL,
    `lastChargingState` ENUM('UNKNOWN', 'CHARGING', 'NOT_CHARGING', 'CHARGED', 'DISCONNECTED') NOT NULL DEFAULT 'UNKNOWN',
    `lastSyncedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `Scooter_userId_idx`(`userId`),
    UNIQUE INDEX `Scooter_userId_externalVehicleId_key`(`userId`, `externalVehicleId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ScooterIntegration` (
    `id` VARCHAR(191) NOT NULL,
    `scooterId` VARCHAR(191) NOT NULL,
    `providerType` ENUM('MOCK', 'EXPERIMENTAL_CERBERUS') NOT NULL DEFAULT 'MOCK',
    `authStatus` ENUM('MOCK_ACTIVE', 'CONNECTED', 'EXPIRED', 'DISCONNECTED', 'ERROR') NOT NULL DEFAULT 'MOCK_ACTIVE',
    `encryptedCredentials` TEXT NULL,
    `tokenExpiresAt` DATETIME(3) NULL,
    `lastSuccessSyncAt` DATETIME(3) NULL,
    `lastErrorMessage` VARCHAR(500) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ScooterIntegration_scooterId_key`(`scooterId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ChargingSettings` (
    `id` VARCHAR(191) NOT NULL,
    `scooterId` VARCHAR(191) NOT NULL,
    `targetPercent` INTEGER NOT NULL DEFAULT 90,
    `autoCutoffEnabled` BOOLEAN NOT NULL DEFAULT true,
    `notificationsEnabled` BOOLEAN NOT NULL DEFAULT true,
    `notifyOnStart` BOOLEAN NOT NULL DEFAULT true,
    `notifyOnThreshold` BOOLEAN NOT NULL DEFAULT true,
    `notifyOnStopVerified` BOOLEAN NOT NULL DEFAULT true,
    `notifyOnFailure` BOOLEAN NOT NULL DEFAULT true,
    `confirmManualActions` BOOLEAN NOT NULL DEFAULT true,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `ChargingSettings_scooterId_key`(`scooterId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `BatteryReading` (
    `id` VARCHAR(191) NOT NULL,
    `scooterId` VARCHAR(191) NOT NULL,
    `batteryPercent` INTEGER NOT NULL,
    `isCharging` BOOLEAN NOT NULL,
    `chargerConnected` BOOLEAN NOT NULL,
    `isConnected` BOOLEAN NOT NULL,
    `estimatedRangeKm` DECIMAL(6, 2) NULL,
    `sourceTimestamp` DATETIME(3) NOT NULL,
    `receivedAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `isStale` BOOLEAN NOT NULL DEFAULT false,

    INDEX `BatteryReading_scooterId_receivedAt_idx`(`scooterId`, `receivedAt` DESC),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ChargingSession` (
    `id` VARCHAR(191) NOT NULL,
    `scooterId` VARCHAR(191) NOT NULL,
    `status` ENUM('ACTIVE', 'CUTOFF_IN_PROGRESS', 'COMPLETED', 'MANUAL_STOPPED', 'FAILED', 'ABORTED') NOT NULL DEFAULT 'ACTIVE',
    `stopReason` ENUM('AUTO_CUTOFF', 'MANUAL_APP', 'EXTERNAL_UNPLUG', 'FULL_CHARGE', 'ERROR') NULL,
    `targetPercent` INTEGER NOT NULL,
    `startBatteryPercent` INTEGER NOT NULL,
    `finalBatteryPercent` INTEGER NULL,
    `startedAt` DATETIME(3) NOT NULL,
    `endedAt` DATETIME(3) NULL,
    `durationSeconds` INTEGER NULL,
    `cutoffCommandIssued` BOOLEAN NOT NULL DEFAULT false,
    `cutoffLockAcquiredAt` DATETIME(3) NULL,
    `cutoffVerified` BOOLEAN NOT NULL DEFAULT false,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `ChargingSession_scooterId_status_idx`(`scooterId`, `status`),
    INDEX `ChargingSession_scooterId_startedAt_idx`(`scooterId`, `startedAt` DESC),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `RemoteCommand` (
    `id` VARCHAR(191) NOT NULL,
    `sessionId` VARCHAR(191) NULL,
    `scooterId` VARCHAR(191) NOT NULL,
    `idempotencyKey` VARCHAR(191) NOT NULL,
    `commandType` ENUM('START_CHARGING', 'STOP_CHARGING') NOT NULL,
    `triggerSource` ENUM('AUTO_CUTOFF', 'MANUAL_USER') NOT NULL,
    `status` ENUM('PENDING', 'SENT', 'ACKNOWLEDGED', 'VERIFIED_SUCCESS', 'VERIFICATION_FAILED', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `attemptCount` INTEGER NOT NULL DEFAULT 0,
    `providerRequestId` VARCHAR(191) NULL,
    `errorMessage` VARCHAR(500) NULL,
    `sentAt` DATETIME(3) NULL,
    `acknowledgedAt` DATETIME(3) NULL,
    `verifiedAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    UNIQUE INDEX `RemoteCommand_idempotencyKey_key`(`idempotencyKey`),
    INDEX `RemoteCommand_scooterId_createdAt_idx`(`scooterId`, `createdAt` DESC),
    INDEX `RemoteCommand_sessionId_idx`(`sessionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `ChargingAutomationLog` (
    `id` VARCHAR(191) NOT NULL,
    `scooterId` VARCHAR(191) NOT NULL,
    `sessionId` VARCHAR(191) NULL,
    `eventType` ENUM('BATTERY_READING_RECEIVED', 'THRESHOLD_DETECTED', 'OFF_COMMAND_INITIATED', 'OFF_COMMAND_ACKNOWLEDGED', 'CHARGING_STOPPED_VERIFIED', 'COMMAND_FAILED', 'RETRY_ATTEMPT', 'API_CONNECTION_FAILURE', 'STALE_READING_SKIPPED', 'AUTH_EXPIRED', 'MANUAL_OVERRIDE') NOT NULL,
    `level` ENUM('INFO', 'WARN', 'ERROR') NOT NULL DEFAULT 'INFO',
    `message` VARCHAR(500) NOT NULL,
    `metadata` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `ChargingAutomationLog_scooterId_createdAt_idx`(`scooterId`, `createdAt` DESC),
    INDEX `ChargingAutomationLog_sessionId_idx`(`sessionId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `NotificationLog` (
    `id` VARCHAR(191) NOT NULL,
    `userId` VARCHAR(191) NOT NULL,
    `sessionId` VARCHAR(191) NULL,
    `eventType` ENUM('CHARGING_STARTED', 'THRESHOLD_REACHED', 'OFF_COMMAND_INITIATED', 'CHARGING_STOPPED_VERIFIED', 'CUTOFF_FAILED', 'MONITORING_UNAVAILABLE', 'SCOOTER_DISCONNECTED', 'AUTH_EXPIRED', 'STALE_READING') NOT NULL,
    `title` VARCHAR(191) NOT NULL,
    `body` VARCHAR(500) NOT NULL,
    `deliveryChannel` VARCHAR(191) NOT NULL,
    `deliveryStatus` ENUM('PENDING', 'DELIVERED', 'LOGGED_ONLY', 'FAILED') NOT NULL DEFAULT 'PENDING',
    `dedupeKey` VARCHAR(191) NULL,
    `sentAt` DATETIME(3) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `NotificationLog_userId_createdAt_idx`(`userId`, `createdAt` DESC),
    INDEX `NotificationLog_dedupeKey_idx`(`dedupeKey`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `RefreshToken` ADD CONSTRAINT `RefreshToken_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Scooter` ADD CONSTRAINT `Scooter_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ScooterIntegration` ADD CONSTRAINT `ScooterIntegration_scooterId_fkey` FOREIGN KEY (`scooterId`) REFERENCES `Scooter`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChargingSettings` ADD CONSTRAINT `ChargingSettings_scooterId_fkey` FOREIGN KEY (`scooterId`) REFERENCES `Scooter`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `BatteryReading` ADD CONSTRAINT `BatteryReading_scooterId_fkey` FOREIGN KEY (`scooterId`) REFERENCES `Scooter`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChargingSession` ADD CONSTRAINT `ChargingSession_scooterId_fkey` FOREIGN KEY (`scooterId`) REFERENCES `Scooter`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RemoteCommand` ADD CONSTRAINT `RemoteCommand_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `ChargingSession`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `RemoteCommand` ADD CONSTRAINT `RemoteCommand_scooterId_fkey` FOREIGN KEY (`scooterId`) REFERENCES `Scooter`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChargingAutomationLog` ADD CONSTRAINT `ChargingAutomationLog_scooterId_fkey` FOREIGN KEY (`scooterId`) REFERENCES `Scooter`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `ChargingAutomationLog` ADD CONSTRAINT `ChargingAutomationLog_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `ChargingSession`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `NotificationLog` ADD CONSTRAINT `NotificationLog_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `NotificationLog` ADD CONSTRAINT `NotificationLog_sessionId_fkey` FOREIGN KEY (`sessionId`) REFERENCES `ChargingSession`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

