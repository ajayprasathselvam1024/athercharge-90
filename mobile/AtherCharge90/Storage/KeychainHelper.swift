import Foundation
import Security

public protocol TokenStoreProtocol: Sendable {
    func saveAccessToken(_ token: String) throws
    func loadAccessToken() -> String?
    func saveRefreshToken(_ token: String) throws
    func loadRefreshToken() -> String?
    func clearTokens()
}

public final class KeychainHelper: TokenStoreProtocol, @unchecked Sendable {
    public static let shared = KeychainHelper()

    private let service = "com.athercharge90.ios.keychain"
    private let accessTokenKey = "ac90_access_token"
    private let refreshTokenKey = "ac90_refresh_token"

    public init() {}

    public func saveAccessToken(_ token: String) throws {
        try saveString(token, forKey: accessTokenKey)
    }

    public func loadAccessToken() -> String? {
        loadString(forKey: accessTokenKey)
    }

    public func saveRefreshToken(_ token: String) throws {
        try saveString(token, forKey: refreshTokenKey)
    }

    public func loadRefreshToken() -> String? {
        loadString(forKey: refreshTokenKey)
    }

    public func clearTokens() {
        delete(forKey: accessTokenKey)
        delete(forKey: refreshTokenKey)
    }

    private func saveString(_ value: String, forKey key: String) throws {
        guard let data = value.data(using: .utf8) else { return }
        delete(forKey: key)

        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: key,
            kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly,
            kSecValueData as String: data
        ]

        let status = SecItemAdd(query as CFDictionary, nil)
        guard status == errSecSuccess else {
            throw NSError(domain: NSOSStatusErrorDomain, code: Int(status))
        }
    }

    private func loadString(forKey key: String) -> String? {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: key,
            kSecReturnData as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]

        var result: AnyObject?
        let status = SecItemCopyMatching(query as CFDictionary, &result)
        guard status == errSecSuccess, let data = result as? Data else {
            return nil
        }
        return String(data: data, encoding: .utf8)
    }

    private func delete(forKey key: String) {
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: service,
            kSecAttrAccount as String: key
        ]
        SecItemDelete(query as CFDictionary)
    }
}
