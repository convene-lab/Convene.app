import { Capacitor } from "@capacitor/core";
import { Directory, Encoding, Filesystem } from "@capacitor/filesystem";
import { Share } from "@capacitor/share";
import { Device } from "./device";

/** Returns where the file went, or nothing when the share sheet or browser handled it. */
export async function saveBackup(name: string, json: string): Promise<string | void> {
  if (Capacitor.isNativePlatform()) {
    try {
      await Device.saveDownload({ name, data: json });
      return "Downloads/Convene";
    } catch (e) {
      if ((e as { code?: string }).code !== "UNSUPPORTED") throw e;
    }
    // Android 8 and 9 would need a storage permission, so they keep the share sheet.
    const { uri } = await Filesystem.writeFile({
      path: name,
      data: json,
      directory: Directory.Cache,
      encoding: Encoding.UTF8,
    });
    await Share.share({ title: name, files: [uri] });
    return;
  }
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
