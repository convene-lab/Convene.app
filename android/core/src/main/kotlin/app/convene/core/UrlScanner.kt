package app.convene.core

import java.io.ByteArrayOutputStream
import java.io.InputStream

internal val CONVENE_URL = Regex(
    """https?://[^\s"'<>]*aki-gm-resources[^\s"'<>]*gacha[^\s"'<>]*""",
    RegexOption.IGNORE_CASE,
)

/** Finds the newest Convene History link in Client.log, which may be XOR encoded. */
object UrlScanner {
    private const val MAX_LINE = 64 * 1024

    fun find(open: () -> InputStream): String? = scan(open, decode = true) ?: scan(open, decode = false)

    private fun scan(open: () -> InputStream, decode: Boolean): String? {
        var last: String? = null
        val line = ByteArrayOutputStream()
        fun match() {
            val text = line.toString("UTF-8")
            if ("aki-gm-resources" in text) CONVENE_URL.findAll(text).lastOrNull()?.let { last = it.value }
            line.reset()
        }
        open().buffered(64 * 1024).use { input ->
            while (true) {
                var b = input.read()
                if (b == -1) break
                if (decode) b = b xor (if (b and 1 == 0) 0xef else 0xa5)
                if (b == '\n'.code || line.size() >= MAX_LINE) match()
                if (b != '\n'.code) line.write(b)
            }
        }
        match()
        return last
    }
}
