package com.athercharge90.android.network

import com.athercharge90.android.data.AuthTokens
import com.athercharge90.android.data.TokenStore
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.io.BufferedReader
import java.net.HttpURLConnection
import java.net.URL

class ApiException(message: String, val statusCode: Int = 0) : Exception(message)

class ApiClient(private val tokenStore: TokenStore) {
    private val refreshMutex = Mutex()

    suspend fun login(email: String, password: String): AuthTokens =
        authRequest("/auth/login", JSONObject().apply {
            put("email", email)
            put("password", password)
        })

    suspend fun register(email: String, password: String, displayName: String): AuthTokens =
        authRequest("/auth/register", JSONObject().apply {
            put("email", email)
            put("password", password)
            put("displayName", displayName)
        })

    suspend fun logout() {
        val refresh = tokenStore.getRefreshToken()
        if (refresh != null) {
            runCatching {
                requestData("/auth/logout", method = "POST", body = JSONObject().put("refreshToken", refresh))
            }
        }
        tokenStore.clearTokens()
    }

    private suspend fun authRequest(path: String, body: JSONObject): AuthTokens {
        val data = requestData(path, method = "POST", body = body, requiresAuth = false)
        val tokens = AuthTokens(
            accessToken = data.getString("accessToken"),
            refreshToken = data.getString("refreshToken"),
            displayName = data.optJSONObject("user")?.optString("displayName") ?: "Owner",
        )
        tokenStore.saveTokens(tokens.accessToken, tokens.refreshToken)
        return tokens
    }

    suspend fun requestData(
        path: String,
        method: String = "GET",
        body: JSONObject? = null,
        requiresAuth: Boolean = true,
        allowRetry: Boolean = true,
    ): JSONObject = withContext(Dispatchers.IO) {
        val base = tokenStore.baseUrl.trimEnd('/')
        val cleanPath = if (path.startsWith("/")) path else "/$path"
        val conn = (URL("$base$cleanPath").openConnection() as HttpURLConnection).apply {
            requestMethod = method
            connectTimeout = 15_000
            readTimeout = 15_000
            setRequestProperty("Accept", "application/json")
            setRequestProperty("Content-Type", "application/json")
            if (requiresAuth) {
                tokenStore.getAccessToken()?.let { setRequestProperty("Authorization", "Bearer $it") }
            }
            if (body != null) {
                doOutput = true
                outputStream.use { it.write(body.toString().toByteArray(Charsets.UTF_8)) }
            }
        }

        val status = conn.responseCode
        val text = (if (status in 200..299) conn.inputStream else conn.errorStream)
            ?.bufferedReader()
            ?.use(BufferedReader::readText)
            .orEmpty()
        conn.disconnect()

        if (status == 401 && requiresAuth && allowRetry) {
            refreshTokenOnce()
            return@withContext requestData(path, method, body, requiresAuth = true, allowRetry = false)
        }

        val root = runCatching { JSONObject(text) }.getOrNull()
        if (status !in 200..299) {
            val msg = root?.optJSONObject("error")?.optString("message")
                ?.ifBlank { null }
                ?: "Request failed (HTTP $status)"
            if (status == 401) tokenStore.clearTokens()
            throw ApiException(msg, status)
        }

        root?.optJSONObject("data") ?: JSONObject()
    }

    private suspend fun refreshTokenOnce() = refreshMutex.withLock {
        val refresh = tokenStore.getRefreshToken() ?: throw ApiException("Session expired", 401)
        val data = requestData(
            "/auth/refresh",
            method = "POST",
            body = JSONObject().put("refreshToken", refresh),
            requiresAuth = false,
            allowRetry = false,
        )
        tokenStore.saveTokens(data.getString("accessToken"), data.getString("refreshToken"))
    }
}
