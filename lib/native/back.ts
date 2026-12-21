import { App } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";

/** Android back closes the open modal, otherwise leaves the app. */
export function onHardwareBack(): () => void {
  if (!Capacitor.isNativePlatform()) return () => {};
  const handle = App.addListener("backButton", () => {
    if (document.querySelector(".modal-bg")) {
      window.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape" }));
    } else {
      App.exitApp();
    }
  });
  return () => void handle.then((h) => h.remove());
}
