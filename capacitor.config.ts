import type { CapacitorConfig } from "@capacitor/cli";

const config: CapacitorConfig = {
  appId: "app.convene.pulls",
  appName: "Convene",
  webDir: "out",
  backgroundColor: "#0b0d0f",
  plugins: {
    SystemBars: { style: "DARK" },
  },
};

export default config;
