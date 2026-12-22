package app.convene.pulls

import android.content.ComponentName
import android.content.Context
import android.content.ServiceConnection
import android.content.pm.PackageManager
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import rikka.shizuku.Shizuku
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.concurrent.thread

private const val REQUEST_CODE = 1001
private const val TIMEOUT_MS = 30_000L

fun interface PermissionCallback {
    fun done(granted: Boolean)
}

/** Exactly one of `url` and `error` is set. */
fun interface UrlCallback {
    fun done(url: String?, error: String?)
}

/** Reads the Convene History link through Shizuku. No UI framework dependencies. */
class ShizukuClient(private val context: Context) {
    private val main = Handler(Looper.getMainLooper())
    private val busy = AtomicBoolean()
    private var pending: PermissionCallback? = null

    private val permissionListener = Shizuku.OnRequestPermissionResultListener { code, result ->
        if (code == REQUEST_CODE) {
            pending?.done(result == PackageManager.PERMISSION_GRANTED)
            pending = null
        }
    }

    init {
        Shizuku.addRequestPermissionResultListener(permissionListener)
    }

    fun close() {
        Shizuku.removeRequestPermissionResultListener(permissionListener)
    }

    fun running(): Boolean = Shizuku.pingBinder() && !Shizuku.isPreV11()

    fun granted(): Boolean = running() && Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED

    /** Only call while Shizuku is running. */
    fun requestPermission(callback: PermissionCallback) {
        when {
            granted() -> callback.done(true)
            Shizuku.shouldShowRequestPermissionRationale() -> callback.done(false)
            else -> {
                pending = callback
                Shizuku.requestPermission(REQUEST_CODE)
            }
        }
    }

    fun fetchUrl(callback: UrlCallback) {
        if (!granted()) return callback.done(null, "Shizuku permission is missing.")
        if (!busy.compareAndSet(false, true)) return callback.done(null, "Already fetching, try again in a moment.")

        val args = Shizuku.UserServiceArgs(ComponentName(context.packageName, FileService::class.java.name))
            .daemon(false)
            .processNameSuffix("files")
            .version(versionCode())
        val done = AtomicBoolean()
        var connection: ServiceConnection? = null

        fun release() {
            busy.set(false)
            try {
                Shizuku.unbindUserService(args, connection, true)
            } catch (ignored: RuntimeException) {
                // Shizuku stopped mid-request; there is nothing left to unbind.
            }
        }
        val timeout = Runnable {
            if (done.compareAndSet(false, true)) {
                callback.done(null, "Shizuku didn't respond. Restart Shizuku and try again.")
                release()
            }
        }

        val bound = object : ServiceConnection {
            override fun onServiceConnected(name: ComponentName, binder: IBinder) {
                thread {
                    var url: String? = null
                    var error: String? = null
                    try {
                        url = IFileService.Stub.asInterface(binder).findConveneUrl()
                        if (url == null) {
                            error = "No convene link found. Open Convene → History in-game, then try again."
                        }
                    } catch (e: Exception) {
                        error = e.message ?: "Couldn't read Client.log."
                    }
                    main.post {
                        if (done.compareAndSet(false, true)) {
                            main.removeCallbacks(timeout)
                            callback.done(url, error)
                            release()
                        }
                    }
                }
            }

            override fun onServiceDisconnected(name: ComponentName) {}
        }
        connection = bound

        main.postDelayed(timeout, TIMEOUT_MS)
        try {
            Shizuku.bindUserService(args, bound)
        } catch (e: RuntimeException) {
            done.set(true)
            busy.set(false)
            main.removeCallbacks(timeout)
            callback.done(null, "Couldn't start the Shizuku service: ${e.message}")
        }
    }

    @Suppress("DEPRECATION")
    private fun versionCode(): Int = try {
        context.packageManager.getPackageInfo(context.packageName, 0).versionCode
    } catch (e: PackageManager.NameNotFoundException) {
        1
    }
}
