package app.convene.pulls;

import android.content.Intent;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ShizukuLog")
public class ShizukuLogPlugin extends Plugin {
    private ShizukuClient shizuku;

    @Override
    public void load() {
        shizuku = new ShizukuClient(getContext());
    }

    @Override
    protected void handleOnDestroy() {
        shizuku.close();
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(new JSObject().put("running", shizuku.running()).put("granted", shizuku.granted()));
    }

    @PluginMethod
    public void requestPermission(PluginCall call) {
        if (!shizuku.running()) {
            call.reject("Shizuku isn't running.");
            return;
        }
        shizuku.requestPermission(granted -> call.resolve(new JSObject().put("granted", granted)));
    }

    @PluginMethod
    public void openShizuku(PluginCall call) {
        Intent intent = getContext().getPackageManager().getLaunchIntentForPackage("moe.shizuku.privileged.api");
        if (intent == null) {
            call.reject("Shizuku isn't installed.");
            return;
        }
        getContext().startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        call.resolve();
    }

    @PluginMethod
    public void fetchUrl(PluginCall call) {
        shizuku.fetchUrl((url, error) -> {
            if (error != null) call.reject(error);
            else call.resolve(new JSObject().put("url", url));
        });
    }
}
