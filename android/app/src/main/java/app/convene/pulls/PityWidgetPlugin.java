package app.convene.pulls;

import android.content.Intent;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "PityWidget")
public class PityWidgetPlugin extends Plugin {
    @Override
    public void load() {
        checkFetch(getActivity().getIntent());
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        checkFetch(intent);
    }

    private void checkFetch(Intent intent) {
        if (intent == null || !PityWidgetProvider.ACTION_FETCH.equals(intent.getAction())) return;
        // Reopening from Recents replays the old intent, which shouldn't fetch again.
        boolean replay = (intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0;
        intent.setAction(Intent.ACTION_MAIN);
        if (!replay) notifyListeners("fetchRequested", new JSObject(), true);
    }

    @PluginMethod
    public void update(PluginCall call) {
        String snapshot = call.getString("snapshot");
        if (snapshot == null) {
            call.reject("Missing snapshot.");
            return;
        }
        PityWidgetProvider.save(getContext(), snapshot);
        call.resolve();
    }
}
