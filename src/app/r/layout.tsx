import type { Viewport } from "next";

export const viewport: Viewport = { width: "device-width", initialScale: 1, themeColor: "#790d16" };

/** Guest pages keep the first look until they are redone (see globals.css). */
export default function GuestLayout({ children }: { children: React.ReactNode }) {
  return (
    <div data-classic-page="" className="contents">
      {children}
    </div>
  );
}
