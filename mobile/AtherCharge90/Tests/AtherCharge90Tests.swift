import XCTest
@testable import AtherCharge90

final class AtherCharge90Tests: XCTestCase {
    func testDecodesStandardEnvelopeWithFractionalISO8601Date() throws {
        let json = """
        {
          "success": true,
          "data": {
            "scooterId": "scooter-1",
            "batteryPercent": 90,
            "estimatedRangeKm": 99.0,
            "isConnected": true,
            "sourceTimestamp": "2026-12-09T08:00:00.123Z",
            "ageSeconds": 4,
            "isStale": false,
            "providerName": "MockAtherProvider"
          },
          "timestamp": "2026-12-09T08:00:04.000Z",
          "requestId": "req_123"
        }
        """.data(using: .utf8)!

        let envelope = try APIClient.makeDecoder().decode(
            APIEnvelope<BatteryReadingModel>.self,
            from: json
        )
        XCTAssertTrue(envelope.success)
        XCTAssertEqual(envelope.data.batteryPercent, 90)
        XCTAssertFalse(envelope.data.isStale)
        XCTAssertNotNil(envelope.data.sourceTimestamp)
    }

    func testDecodesAPIErrorEnvelope() throws {
        let json = """
        {
          "success": false,
          "error": {
            "code": "STALE_BATTERY_READING",
            "message": "Latest battery reading is older than 180 seconds.",
            "statusCode": 409
          },
          "timestamp": "2026-12-09T08:00:00Z",
          "requestId": "req_err"
        }
        """.data(using: .utf8)!

        let err = try APIClient.makeDecoder().decode(APIErrorEnvelope.self, from: json)
        XCTAssertFalse(err.success)
        XCTAssertEqual(err.error.code, "STALE_BATTERY_READING")
        XCTAssertEqual(err.error.statusCode, 409)
    }

    @MainActor
    func testDashboardViewModelFormatsChargingStates() {
        XCTAssertEqual(DashboardViewModel.formatChargingState("CHARGING", isCharging: true), "Active")
        XCTAssertEqual(DashboardViewModel.formatChargingState("NOT_CHARGING", isCharging: false), "Stopped")
        XCTAssertEqual(DashboardViewModel.formatChargingState("DISCONNECTED", isCharging: false), "Disconnected")
    }
}
