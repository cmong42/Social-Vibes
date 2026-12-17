package com.example.app

import java.io.IOException
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONArray
import org.json.JSONObject

internal object OllamaChatClient {
    private const val CHAT_URL = "http://100.112.113.39:11434/api/chat"
    private const val MODEL = "gpt-oss:20b"
    private const val CONNECT_TIMEOUT_MS = 5_000
    private const val READ_TIMEOUT_MS = 300_000

    fun generate(prompt: String): String {
        val requestBody = JSONObject()
            .put("model", MODEL)
            .put(
                "messages",
                JSONArray().put(JSONObject().put("role", "user").put("content", prompt)),
            )
            .put("stream", false)

        val connection = URL(CHAT_URL).openConnection() as HttpURLConnection
        try {
            connection.requestMethod = "POST"
            connection.connectTimeout = CONNECT_TIMEOUT_MS
            connection.readTimeout = READ_TIMEOUT_MS
            connection.doOutput = true
            connection.setRequestProperty("Content-Type", "application/json")
            connection.outputStream.bufferedWriter(Charsets.UTF_8).use {
                it.write(requestBody.toString())
            }

            val status = connection.responseCode
            val body = (if (status in 200..299) connection.inputStream else connection.errorStream)
                ?.bufferedReader(Charsets.UTF_8)
                ?.use { it.readText() }
                .orEmpty()
            if (status !in 200..299) {
                throw IOException("Ollama returned HTTP $status${if (body.isBlank()) "" else ": $body"}")
            }

            val response = JSONObject(body)
                .optJSONObject("message")
                ?.optString("content")
                ?.trim()
                .orEmpty()
            if (response.isEmpty()) {
                throw IOException("Ollama returned an empty response.")
            }
            return response
        } finally {
            connection.disconnect()
        }
    }
}
