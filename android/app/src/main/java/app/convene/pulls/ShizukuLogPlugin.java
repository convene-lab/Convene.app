package app.convene.pulls;

import android.content.ComponentName;
import android.content.ServiceConnection;
import android.content.pm.PackageManager;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.concurrent.atomic.AtomicBoolean;

import rikka.shizuku.Shizuku;

@CapacitorPlugin(name = "ShizukuLog")
public class ShizukuLogPlugin extends Plugin {
    private static final int REQUEST_CODE = 1001;
    private static final long TIMEOUT_MS = 30_000;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final AtomicBoolean busy = new AtomicBoolean();
    private PluginCall permissionCall;

    private final Shizuku.OnRequestPermissionResultListener permissionListener = (code, result) -> {
        if (code != REQUEST_CODE || permissionCall == null) return;
        permissionCall.resolve(new JSObject().put("granted", result == PackageManager.PERMISSION_GRANTED));
        permissionCall = null;
    };

    @Override
    public void load() {
        Shizuku.addRequestPermissionResultListener(permissionListener);
    }

    @Override
    protected void handleOnDestroy() {
        Shizuku.removeRequestPermissionResultListener(permissionListener);
    }

    private boolean running() {
        return Shizuku.pingBinder() && !Shizuku.isPreV11();
    }

    private boolean granted() {
        return running() && Shizuku.checkSelfPermission() == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(new JSObject().put("running", running()).put("granted", granted()));
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (!running()) {
            call.reject("Shizuku isn't running.");
        } else if (granted()) {
            call.resolve(new JSObject().put("granted", true));
        } else if (Shizuku.shouldShowRequestPermissionRationale()) {
            call.resolve(new JSObject().put("granted", false));
        } else {
            permissionCall = call;
            Shizuku.requestPermission(REQUEST_CODE);
        }
    }

    @PluginMethod
    public void fetchUrl(PluginCall call) {
        if (!granted()) {
            call.reject("Shizuku permission is missing.");
            return;
        }
        if (!busy.compareAndSet(false, true)) {
            call.reject("Already fetching, try again in a moment.");
            return;
        }

        Shizuku.UserServiceArgs args = new Shizuku.UserServiceArgs(
                new ComponentName(getContext().getPackageName(), FileService.class.getName()))
                .daemon(false)
                .processNameSuffix("files")
                .version(versionCode());
        AtomicBoolean done = new AtomicBoolean();
        ServiceConnection[] connection = new ServiceConnection[1];

        Runnable release = () -> {
            busy.set(false);
            try {
                Shizuku.unbindUserService(args, connection[0], true);
            } catch (RuntimeException ignored) {
                // Shizuku stopped mid-request; there is nothing left to unbind.
            }
        };
        Runnable timeout = () -> {
            if (!done.compareAndSet(false, true)) return;
            call.reject("Shizuku didn't respond. Restart Shizuku and try again.");
            release.run();
        };

        connection[0] = new ServiceConnection() {
            @Override
            public void onServiceConnected(ComponentName name, IBinder binder) {
                new Thread(() -> {
                    String url = null;
                    String error = null;
                    try {
                        url = IFileService.Stub.asInterface(binder).findConveneUrl();
                        if (url == null) {
                            error = "No convene link found. Open Convene → History in-game, then try again.";
                        }
                    } catch (Exception e) {
                        error = e.getMessage() != null ? e.getMessage() : "Couldn't read Client.log.";
                    }
                    if (!done.compareAndSet(false, true)) return;
                    main.removeCallbacks(timeout);
                    if (error != null) call.reject(error);
                    else call.resolve(new JSObject().put("url", url));
                    main.post(release);
                }).start();
            }

            @Override
            public void onServiceDisconnected(ComponentName name) {}
        };

        main.postDelayed(timeout, TIMEOUT_MS);
        try {
            Shizuku.bindUserService(args, connection[0]);
        } catch (RuntimeException e) {
            done.set(true);
            busy.set(false);
            main.removeCallbacks(timeout);
            call.reject("Couldn't start the Shizuku service: " + e.getMessage());
        }
    }

    private int versionCode() {
        try {
            return getContext().getPackageManager().getPackageInfo(getContext().getPackageName(), 0).versionCode;
        } catch (PackageManager.NameNotFoundException e) {
            return 1;
        }
    }
}
