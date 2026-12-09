package com.athercharge90.android

import com.athercharge90.android.data.JsonParsers
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ModelsTest {
    @Test
    fun parsesChargingSettingsJson() {
        val json = JSONObject(
            """
            {
              "targetPercent": 90,
              "autoCutoffEnabled": true,
              "notificationsEnabled": true,
              "confirmManualActions": true
            }
            """.trimIndent(),
        )
        val parsed = JsonParsers.parseSettings(json)
        assertEquals(90, parsed.targetPercent)
        assertTrue(parsed.autoCutoffEnabled)
        assertTrue(parsed.confirmManualActions)
    }

    @Test
    fun parsesChargingSessionJson() {
        val json = JSONObject(
            """
            {
              "id": "sess-1",
              "status": "COMPLETED",
              "stopReason": "AUTO_CUTOFF",
              "targetPercent": 90,
              "startBatteryPercent": 67,
              "finalBatteryPercent": 90,
              "startedAt": "2026-12-09T08:00:00.000Z",
              "durationSeconds": 1800,
              "cutoffVerified": true
            }
            """.trimIndent(),
        )
        val session = JsonParsers.parseSession(json)
        assertEquals("COMPLETED", session.status)
        assertEquals(90, session.finalBatteryPercent)
        assertTrue(session.cutoffVerified)
    }
}
