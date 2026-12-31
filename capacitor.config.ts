import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.convene.pulls",
  appName: "Convene",
  webDir: "out",
  backgroundColor: "#0b0d0f",
  plugins: {
    SystemBars: { style: "DARK" },
    // Updates come from this repo's releases. Empty URLs stop the plugin contacting Capgo's servers.
    CapacitorUpdater: { autoUpdate: false, statsUrl: "", updateUrl: "", channelUrl: "" },
  },
};

export default config;
