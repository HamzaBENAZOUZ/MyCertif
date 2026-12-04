// MyCertif : partie utile de api/ExternalApi.kt et RetrofitInstance de LibreTube (GPL-3.0), sans Retrofit.
package com.github.libretube.api

import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonArray
import kotlinx.serialization.json.JsonPrimitive
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody

const val USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.3"
private const val GOOGLE_API_KEY = "AIzaSyDyT5W0Jh49F30Pqqtyfdf7pDLFKLJoAnw"

object RetrofitInstance {
    val externalApi = ExternalApi
}

object ExternalApi {
    private val client = OkHttpClient()

    /** Requête au service BotGuard (jeton PoToken) ; renvoie le corps JSON de la réponse. */
    fun botguardRequest(url: String, jsonPayload: List<String>): String {
        val body = Json.encodeToString(JsonArray.serializer(), JsonArray(jsonPayload.map { JsonPrimitive(it) }))
        val req = Request.Builder().url(url)
            .header("User-Agent", USER_AGENT)
            .header("Accept", "application/json")
            .header("Content-Type", "application/json+protobuf")
            .header("x-goog-api-key", GOOGLE_API_KEY)
            .header("x-user-agent", "grpc-web-javascript/0.1")
            .post(body.toRequestBody("application/json+protobuf".toMediaType()))
            .build()
        client.newCall(req).execute().use { r ->
            val text = r.body.string()
            if (!r.isSuccessful) throw java.io.IOException("botguard HTTP ${r.code}")
            return text
        }
    }
}
