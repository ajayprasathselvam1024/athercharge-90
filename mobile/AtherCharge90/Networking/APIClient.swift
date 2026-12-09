import Foundation

public actor APIClient {
    public static let defaultBaseURL = "https://athercharge-90-production.up.railway.app/api"
    private static let baseURLStorageKey = "ac90_backend_base_url"

    private let session: URLSession
    private let tokenStore: TokenStoreProtocol
    private var refreshTask: Task<String, Error>?

    public nonisolated static func currentBaseURL() -> String {
        let saved = UserDefaults.standard.string(forKey: baseURLStorageKey)?
            .trimmingCharacters(in: .whitespacesAndNewlines)
        return (saved?.isEmpty == false ? saved! : defaultBaseURL)
    }

    public nonisolated static func setBaseURL(_ url: String) {
        let trimmed = url.trimmingCharacters(in: .whitespacesAndNewlines)
        UserDefaults.standard.set(trimmed.isEmpty ? defaultBaseURL : trimmed, forKey: baseURLStorageKey)
    }

    public static func makeDecoder() -> JSONDecoder {
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .custom { decoder in
            let container = try decoder.singleValueContainer()
            let string = try container.decode(String.self)

            let fractional = ISO8601DateFormatter()
            fractional.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
            if let date = fractional.date(from: string) {
                return date
            }

            let standard = ISO8601DateFormatter()
            standard.formatOptions = [.withInternetDateTime]
            if let date = standard.date(from: string) {
                return date
            }

            throw DecodingError.dataCorruptedError(
                in: container,
                debugDescription: "Invalid ISO8601 date: \(string)"
            )
        }
        return decoder
    }

    public init(
        session: URLSession? = nil,
        tokenStore: TokenStoreProtocol = KeychainHelper.shared
    ) {
        if let session {
            self.session = session
        } else {
            let config = URLSessionConfiguration.default
            config.timeoutIntervalForRequest = 15
            config.timeoutIntervalForResource = 25
            self.session = URLSession(configuration: config)
        }
        self.tokenStore = tokenStore
    }

    public func request<T: Decodable & Sendable>(
        path: String,
        method: String = "GET",
        body: (any Encodable & Sendable)? = nil,
        requiresAuth: Bool = true
    ) async throws -> T {
        let url = try buildURL(path: path)
        var req = URLRequest(url: url)
        req.httpMethod = method
        req.setValue("application/json", forHTTPHeaderField: "Content-Type")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        req.timeoutInterval = 15

        if let body {
            req.httpBody = try JSONEncoder().encode(body)
        }

        if requiresAuth, let accessToken = tokenStore.loadAccessToken() {
            req.setValue("Bearer \(accessToken)", forHTTPHeaderField: "Authorization")
        }

        let (data, http) = try await perform(req)

        if http.statusCode == 401 && requiresAuth {
            let newAccessToken = try await refreshAccessTokenSingleFlight()
            var retryReq = req
            retryReq.setValue("Bearer \(newAccessToken)", forHTTPHeaderField: "Authorization")
            let (retryData, retryHTTP) = try await perform(retryReq)
            return try decodeEnvelope(data: retryData, statusCode: retryHTTP.statusCode)
        }

        return try decodeEnvelope(data: data, statusCode: http.statusCode)
    }

    private func perform(_ request: URLRequest) async throws -> (Data, HTTPURLResponse) {
        do {
            let (data, response) = try await session.data(for: request)
            guard let http = response as? HTTPURLResponse else {
                throw APIError.network("Non-HTTP response")
            }
            return (data, http)
        } catch let urlError as URLError where urlError.code == .timedOut {
            throw APIError.timeout
        } catch let apiError as APIError {
            throw apiError
        } catch {
            throw APIError.network(error.localizedDescription)
        }
    }

    private func refreshAccessTokenSingleFlight() async throws -> String {
        if let ongoing = refreshTask {
            return try await ongoing.value
        }

        let task = Task<String, Error> {
            defer { self.refreshTask = nil }
            guard let refreshToken = tokenStore.loadRefreshToken() else {
                throw APIError.unauthorized
            }

            struct RefreshPayload: Encodable, Sendable {
                let refreshToken: String
            }

            let url = try buildURL(path: "/auth/refresh")
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.setValue("application/json", forHTTPHeaderField: "Content-Type")
            req.httpBody = try JSONEncoder().encode(RefreshPayload(refreshToken: refreshToken))

            let (data, http) = try await perform(req)
            guard (200...299).contains(http.statusCode) else {
                tokenStore.clearTokens()
                throw APIError.unauthorized
            }

            let tokens: AuthTokensResponse = try decodeEnvelope(data: data, statusCode: http.statusCode)
            try tokenStore.saveAccessToken(tokens.accessToken)
            try tokenStore.saveRefreshToken(tokens.refreshToken)
            return tokens.accessToken
        }

        self.refreshTask = task
        return try await task.value
    }

    private func buildURL(path: String) throws -> URL {
        let base = Self.currentBaseURL().trimmingCharacters(in: CharacterSet(charactersIn: "/"))
        let cleanPath = path.hasPrefix("/") ? path : "/\(path)"
        guard let url = URL(string: "\(base)\(cleanPath)") else {
            throw APIError.invalidURL
        }
        return url
    }

    private func decodeEnvelope<T: Decodable & Sendable>(data: Data, statusCode: Int) throws -> T {
        let decoder = Self.makeDecoder()

        guard (200...299).contains(statusCode) else {
            if statusCode == 401 {
                throw APIError.unauthorized
            }
            if let errorEnvelope = try? decoder.decode(APIErrorEnvelope.self, from: data) {
                throw APIError.server(
                    statusCode: statusCode,
                    code: errorEnvelope.error.code,
                    message: errorEnvelope.error.message
                )
            }
            throw APIError.server(
                statusCode: statusCode,
                code: "HTTP_\(statusCode)",
                message: String(data: data, encoding: .utf8) ?? "Server error \(statusCode)"
            )
        }

        do {
            let envelope = try decoder.decode(APIEnvelope<T>.self, from: data)
            return envelope.data
        } catch {
            throw APIError.decoding(error.localizedDescription)
        }
    }
}
