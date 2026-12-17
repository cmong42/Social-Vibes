package com.example.app

import java.io.File
import java.io.IOException
import java.net.URL

internal const val LITERT_MODEL_FILE = "Qwen3-0.6B.litertlm"

internal object LiteRtModel {
    private const val MODEL_URL =
        "https://huggingface.co/litert-community/Qwen3-0.6B/resolve/main/Qwen3-0.6B.litertlm"

    fun ensureAvailable(filesDir: File): File {
        val modelFile = File(filesDir, LITERT_MODEL_FILE)
        if (modelFile.isFile) {
            return modelFile
        }

        val tmpFile = File.createTempFile("$LITERT_MODEL_FILE.", ".tmp", filesDir)
        try {
            URL(MODEL_URL).openStream().use { input ->
                tmpFile.outputStream().use { output -> input.copyTo(output) }
            }
            if (!tmpFile.renameTo(modelFile) && !modelFile.isFile) {
                throw IOException("Unable to move the downloaded model into place.")
            }
            return modelFile
        } catch (error: Exception) {
            throw IllegalStateException(
                "LiteRT model file was not found (${modelFile.name}) and auto-download failed: ${error.message}",
                error,
            )
        } finally {
            tmpFile.delete()
        }
    }
}
