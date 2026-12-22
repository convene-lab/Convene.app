package app.convene.pulls

import app.convene.core.UrlScanner
import java.io.File
import java.io.IOException
import kotlin.system.exitProcess

// Fixed on purpose: this process must never read a path supplied by the app.
private const val LOG_PATH =
    "/storage/emulated/0/Android/data/com.kurogame.wutheringwaves.global" +
        "/files/UE4Game/Client/Client/Saved/Logs/Client.log"

/** Runs in Shizuku's process (shell uid), which can read other apps' Android/data. */
class FileService : IFileService.Stub() {
    override fun destroy() {
        exitProcess(0)
    }

    override fun findConveneUrl(): String? {
        val log = File(LOG_PATH)
        check(log.isFile) { "Client.log not found. Launch Wuthering Waves once, then try again." }
        return try {
            UrlScanner.find { log.inputStream() }
        } catch (e: IOException) {
            throw IllegalStateException("Couldn't read Client.log: ${e.message}")
        }
    }
}
