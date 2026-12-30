import type { Viewport } from "next";

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#005230" };

export default function GuestLayout({ children }: { children: React.ReactNode }) {
  return children;
}
