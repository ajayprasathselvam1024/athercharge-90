import Foundation

@MainActor
public final class AuthViewModel: ObservableObject {
    @Published public var isAuthenticated: Bool
    @Published public var email: String = ""
    @Published public var password: String = ""
    @Published public var displayName: String = ""
    @Published public var serverURL: String = APIClient.currentBaseURL()
    @Published public var isRegisterMode: Bool = false
    @Published public var isLoading: Bool = false
    @Published public var errorMessage: String?

    private let backendService: BackendServiceProtocol
    private let tokenStore: TokenStoreProtocol

    public init(
        backendService: BackendServiceProtocol = BackendService(),
        tokenStore: TokenStoreProtocol = KeychainHelper.shared
    ) {
        self.backendService = backendService
        self.tokenStore = tokenStore
        self.isAuthenticated = tokenStore.loadAccessToken() != nil
    }

    public func submit() async {
        errorMessage = nil
        let cleanEmail = email.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !cleanEmail.isEmpty, password.count >= 8 else {
            errorMessage = "Enter a valid email and an 8+ character password."
            return
        }

        APIClient.setBaseURL(serverURL)
        isLoading = true
        defer { isLoading = false }

        do {
            if isRegisterMode {
                let cleanName = displayName.trimmingCharacters(in: .whitespacesAndNewlines)
                guard cleanName.count >= 2 else {
                    errorMessage = "Enter your display name."
                    return
                }
                _ = try await backendService.register(
                    email: cleanEmail,
                    password: password,
                    displayName: cleanName
                )
            } else {
                _ = try await backendService.login(email: cleanEmail, password: password)
            }
            isAuthenticated = true
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    public func signOut() async {
        await backendService.logout()
        isAuthenticated = false
    }
}
