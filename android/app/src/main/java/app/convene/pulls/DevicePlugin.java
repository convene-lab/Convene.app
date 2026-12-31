package app.convene.pulls;

import android.content.ContentResolver;
import android.content.ContentValues;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.MediaStore;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;

@CapacitorPlugin(name = "Device")
public class DevicePlugin extends Plugin {
    /** The wallpaper palette, which only exists from Android 12. */
    @PluginMethod
    public void systemColors(PluginCall call) {
        JSObject result = new JSObject().put("supported", Build.VERSION.SDK_INT >= Build.VERSION_CODES.S);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            result.put("accent200", hex(android.R.color.system_accent1_200));
            result.put("accent300", hex(android.R.color.system_accent1_300));
            result.put("accent800", hex(android.R.color.system_accent1_800));
            result.put("neutral", hex(android.R.color.system_neutral2_500));
        }
        call.resolve(result);
    }

    private String hex(int color) {
        return String.format("#%06X", getContext().getColor(color) & 0xFFFFFF);
    }

    /** Writes into Download/Convene. MediaStore needs no permission from Android 10. */
    @PluginMethod
    public void saveDownload(PluginCall call) {
        String name = call.getString("name");
        String data = call.getString("data");
        if (name == null || data == null) {
            call.reject("Missing name or data.");
            return;
        }
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.Q) {
            call.reject("Needs Android 10.", "UNSUPPORTED");
            return;
        }

        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Convene");
        ContentResolver resolver = getContext().getContentResolver();
        Uri uri = resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values);
        if (uri == null) {
            call.reject("Couldn't create the file.");
            return;
        }
        try (OutputStream out = resolver.openOutputStream(uri)) {
            if (out == null) throw new IOException("No output stream.");
            out.write(data.getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) {
            resolver.delete(uri, null, null);
            call.reject("Couldn't write the file.", e);
            return;
        }
        call.resolve();
    }
}
