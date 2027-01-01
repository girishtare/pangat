import type { CapacitorConfig } from "@capacitor/cli";
import app from "./app.config.json" with { type: "json" };

const config: CapacitorConfig = {
  appId: app.id,
  appName: app.name,
  webDir: "dist",
  android: { minWebViewVersion: 95, webContentsDebuggingEnabled: false },
  loggingBehavior: "none",
  plugins: { SystemBars: { insetsHandling: "css", initialViewportFitValueHint: "cover" } },
};

export default config;
