import { App as Phone } from "@capacitor/app";
import { Capacitor } from "@capacitor/core";
import { useEffect, useRef } from "react";

// The phone's own back button or gesture.

const backs: { current: () => void }[] = [];
if (Capacitor.isNativePlatform()) Phone.addListener("backButton", () => backs[backs.length - 1]?.current());

/** The page opened last answers first. */
export function usePhoneBack(f: () => void, on = true) {
  const latest = useRef(f);
  latest.current = f;
  useEffect(() => {
    if (!on) return;
    backs.push(latest);
    return () => void backs.splice(backs.indexOf(latest), 1);
  }, [on]);
}
