import { registerPlugin } from "@capacitor/core";
import type { SystemColors } from "../themeColors";

interface DevicePlugin {
  systemColors(): Promise<SystemColors | { supported: false }>;
  saveDownload(options: { name: string; data: string }): Promise<void>;
}

export const Device = registerPlugin<DevicePlugin>("Device");
