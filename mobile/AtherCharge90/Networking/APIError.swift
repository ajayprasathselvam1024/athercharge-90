import Foundation

public enum APIError: LocalizedError, Sendable {
    case invalidURL
    case unauthorized
    case timeout
    case network(String)
    case decoding(String)
    case server(statusCode: Int, code: String, message: String)

    public var errorDescription: String? {
        switch self {
        case .invalidURL:
            return "Invalid backend server URL."
        case .unauthorized:
            return "Session expired. Please sign in again."
        case .timeout:
            return "Backend request timed out. Showing last known reading if available."
        case .network(let message):
            return "Network error: \(message)"
        case .decoding(let detail):
            return "Unexpected response format from backend (\(detail))."
        case .server(_, _, let message):
            return message
        }
    }
}
