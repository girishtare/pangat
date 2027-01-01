import { Capacitor, SystemBars, SystemBarsStyle } from "@capacitor/core";
import { savedLook } from "./api";

const night = window.matchMedia("(prefers-color-scheme: dark)");

/** Light or dark, as chosen in Account or set on the phone; the clock and battery icons follow. */
export function applyLook() {
  const look = savedLook();
  const dark = look === "dark" || (look === "phone" && night.matches);
  document.documentElement.dataset.look = dark ? "dark" : "light";
  if (Capacitor.isNativePlatform()) SystemBars.setStyle({ style: dark ? SystemBarsStyle.Dark : SystemBarsStyle.Light }).catch(() => {});
}
night.addEventListener("change", applyLook);
