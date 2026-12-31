"use client";

import { createContext, useContext, type ReactNode } from "react";
import { SECOND_LANGUAGES, type SecondCode } from "@/lib/languages";

const SecondLang = createContext<SecondCode>("mr");

/** Tells the forms below which second language their fields are in. */
export function SecondLangProvider({ code, children }: { code: SecondCode | null; children: ReactNode }) {
  return <SecondLang.Provider value={code ?? "mr"}>{children}</SecondLang.Provider>;
}

export function useSecondLang() {
  const code = useContext(SecondLang);
  return { code, ...SECOND_LANGUAGES[code] };
}
