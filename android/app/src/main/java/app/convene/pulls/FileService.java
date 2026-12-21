package app.convene.pulls;

import java.io.File;
import java.io.FileInputStream;
import java.io.IOException;

/** Runs in Shizuku's process (shell uid), which can read other apps' Android/data. */
public class FileService extends IFileService.Stub {
    // Fixed on purpose: this process must never read a path supplied by the web layer.
    private static final String LOG_PATH =
            "/storage/emulated/0/Android/data/com.kurogame.wutheringwaves.global"
                    + "/files/UE4Game/Client/Client/Saved/Logs/Client.log";

    public FileService() {}

    @Override
    public void destroy() {
        System.exit(0);
    }

    @Override
    public String findConveneUrl() {
        File log = new File(LOG_PATH);
        if (!log.isFile()) {
            throw new IllegalStateException("Client.log not found. Launch Wuthering Waves once, then try again.");
        }
        try {
            return UrlScanner.find(() -> new FileInputStream(log));
        } catch (IOException e) {
            throw new IllegalStateException("Couldn't read Client.log: " + e.getMessage());
        }
    }
}
