package com.example.app

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import com.google.ai.edge.litertlm.Backend
import com.google.ai.edge.litertlm.Contents
import com.google.ai.edge.litertlm.Conversation
import com.google.ai.edge.litertlm.ConversationConfig
import com.google.ai.edge.litertlm.Engine
import com.google.ai.edge.litertlm.EngineConfig
import java.util.concurrent.Executors
import kotlin.coroutines.cancellation.CancellationException
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.asCoroutineDispatcher
import kotlinx.coroutines.cancel
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

data class ChatState(
    val ready: Boolean = false,
    val busy: Boolean = false,
    val reply: String = "",
    val error: String? = null
)

class ChatViewModel(app: Application) : AndroidViewModel(app) {
    private val executor = Executors.newSingleThreadExecutor()
    private val scope = CoroutineScope(
        SupervisorJob() + executor.asCoroutineDispatcher()
    )
    private val mutex = Mutex()
    private var engine: Engine? = null
    private var conversation: Conversation? = null
    private val _state = MutableStateFlow(ChatState())
    val state: StateFlow<ChatState> = _state.asStateFlow()

    fun load() {
        scope.launch {
            mutex.withLock {
                _state.value = ChatState(ready = true)
            }
        }
    }

    fun send(text: String) {
        scope.launch {
            if (!_state.value.ready || _state.value.busy || text.isBlank()) return@launch
            _state.update { it.copy(busy = true, reply = "", error = null) }
            try {
                val reply = try {
                    OllamaChatClient.generate(text)
                } catch (e: CancellationException) {
                    throw e
                } catch (ollamaError: Exception) {
                    try {
                        generateWithLiteRt(text)
                    } catch (e: CancellationException) {
                        throw e
                    } catch (liteRtError: Exception) {
                        throw IllegalStateException(
                            "Ollama failed (${ollamaError.message ?: "unknown error"}); " +
                                "LiteRT fallback failed (${liteRtError.message ?: "unknown error"}).",
                            liteRtError,
                        )
                    }
                }
                _state.update { it.copy(reply = reply) }
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                _state.update { it.copy(error = e.message) }
            } finally {
                _state.update { it.copy(busy = false) }
            }
        }
    }

    private suspend fun generateWithLiteRt(text: String): String = mutex.withLock {
        val activeEngine = engine ?: Engine(
            EngineConfig(
                modelPath = LiteRtModel.ensureAvailable(
                    getApplication<Application>().filesDir
                ).absolutePath,
                backend = Backend.GPU(),
                cacheDir = getApplication<Application>().cacheDir.path
            )
        ).also {
            it.initialize()
            engine = it
        }
        val activeConversation = conversation ?: activeEngine.createConversation(
            ConversationConfig(
                systemInstruction =
                    Contents.of("You are a helpful assistant powered by Qwen 0.6B on-device LiteRT LLM.")
            )
        ).also { conversation = it }

        buildString {
            activeConversation.sendMessageAsync(text).collect { append(it) }
        }
    }

    private suspend fun release() {
        _state.update { it.copy(ready = false) }
        while (_state.value.busy) {
            conversation?.cancelProcess()
            delay(100)
        }
        conversation?.close()
        conversation = null
        engine?.close()
        engine = null
        _state.value = ChatState()
    }

    override fun onCleared() {
        scope.launch {
            mutex.withLock { release() }
            executor.shutdown()
        }.invokeOnCompletion { scope.cancel() }
    }
}
