import BackgroundTasks
import SwiftData
import SwiftUI
import UIKit
import UserNotifications

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    private let backendService: BackendServiceProtocol = BackendService()

    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func application(
        _ application: UIApplication,
        didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data
    ) {
        let hexToken = NotificationManager.hexString(from: deviceToken)
        Task {
            try? await backendService.registerDeviceToken(hexToken)
        }
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification
    ) async -> UNNotificationPresentationOptions {
        [.banner, .sound, .badge]
    }
}

@main
struct AtherCharge90App: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @Environment(\.scenePhase) private var scenePhase

    @StateObject private var authViewModel: AuthViewModel
    @StateObject private var dashboardViewModel: DashboardViewModel
    @StateObject private var settingsViewModel: ChargingSettingsViewModel
    @StateObject private var historyViewModel: ChargingHistoryViewModel
    @StateObject private var logsViewModel: AutomationLogsViewModel
    @StateObject private var deviceViewModel: DeviceSettingsViewModel

    private let backendService: BackendServiceProtocol
    private let sharedModelContainer: ModelContainer

    init() {
        let service = BackendService()
        self.backendService = service
        _authViewModel = StateObject(wrappedValue: AuthViewModel(backendService: service))
        _dashboardViewModel = StateObject(wrappedValue: DashboardViewModel(backendService: service))
        _settingsViewModel = StateObject(wrappedValue: ChargingSettingsViewModel(backendService: service))
        _historyViewModel = StateObject(wrappedValue: ChargingHistoryViewModel(backendService: service))
        _logsViewModel = StateObject(wrappedValue: AutomationLogsViewModel(backendService: service))
        _deviceViewModel = StateObject(wrappedValue: DeviceSettingsViewModel(backendService: service))

        do {
            sharedModelContainer = try ModelContainer(
                for: CachedScooterSnapshot.self,
                CachedChargingSession.self
            )
        } catch {
            fatalError("Failed to initialize SwiftData ModelContainer: \(error)")
        }

        registerBackgroundTasks()
    }

    var body: some Scene {
        WindowGroup {
            ContentView(
                authViewModel: authViewModel,
                dashboardViewModel: dashboardViewModel,
                settingsViewModel: settingsViewModel,
                historyViewModel: historyViewModel,
                logsViewModel: logsViewModel,
                deviceViewModel: deviceViewModel
            )
        }
        .modelContainer(sharedModelContainer)
        .onChange(of: scenePhase) { _, newPhase in
            if newPhase == .background {
                scheduleOpportunisticRefresh()
            } else if newPhase == .active, authViewModel.isAuthenticated {
                Task { await dashboardViewModel.refresh() }
            }
        }
    }

    private func registerBackgroundTasks() {
        BGTaskScheduler.shared.register(
            forTaskWithIdentifier: "com.athercharge90.ios.refresh",
            using: nil
        ) { task in
            guard let refreshTask = task as? BGAppRefreshTask else {
                task.setTaskCompleted(success: false)
                return
            }
            let work = Task {
                _ = try? await backendService.getBatteryReading()
                refreshTask.setTaskCompleted(success: true)
            }
            refreshTask.expirationHandler = {
                work.cancel()
            }
            scheduleOpportunisticRefresh()
        }
    }

    private func scheduleOpportunisticRefresh() {
        let request = BGAppRefreshTaskRequest(identifier: "com.athercharge90.ios.refresh")
        request.earliestBeginDate = Date(timeIntervalSinceNow: 15 * 60)
        try? BGTaskScheduler.shared.submit(request)
    }
}
