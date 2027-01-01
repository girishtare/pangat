import { useCallback, useEffect, useRef, useState } from "react";
import type { AppAnswer, AppChange, AppChanged, AppEvent, AppEvents, AppNewEvent, AppSession } from "@lib/appApi";
import app from "../app.config.json";

// Talking to the website, and what is kept on the phone. Everything kept is in
// the app's private storage, is left out of Android's backups, and is deleted
// on signing out.

export const web = (path = "") => app.web + path;

/* ---------- Kept on the phone ---------- */

interface Saved<T> {
  at: string;
  data: T;
}
const read = <T>(key: string): T | null => {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
};
const write = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // No room left: the page still works, it just won't be there offline.
    localStorage.removeItem(key);
  }
};
const EVENT = "event:";

let session = read<AppSession>("session");
let onSignedOut: (why: string | null) => void = () => {};
export const signedInAs = () => session?.email ?? null;
export const whenSignedOut = (f: typeof onSignedOut) => void (onSignedOut = f);

function forget(why: string | null) {
  session = null;
  for (const k of Object.keys(localStorage)) if (k !== "look") localStorage.removeItem(k);
  onSignedOut(why);
}

/* ---------- Requests ---------- */

/** "none": no connection. "down": the website answered, but couldn't help. "gone": not theirs to see any more. */
export class Failed extends Error {
  constructor(readonly kind: "none" | "down" | "gone" | "out", message = "") {
    super(message);
  }
}

async function ask<T>(path: string, init: { body?: object; token?: string } = {}): Promise<AppAnswer<T>> {
  let res: Response;
  try {
    res = await fetch(web(`/api/app/${path}`), {
      method: init.body ? "POST" : "GET",
      headers: { ...(init.body && { "content-type": "application/json" }), ...(init.token && { authorization: `Bearer ${init.token}` }) },
      body: init.body && JSON.stringify(init.body),
      credentials: "omit",
      signal: AbortSignal.timeout(20_000),
    });
  } catch {
    throw new Failed("none");
  }
  const answer = (await res.json().catch(() => null)) as AppAnswer<T> | null;
  if (res.status === 401) throw new Failed("out");
  if (res.status === 404 && answer && !answer.ok) throw new Failed("gone", answer.error);
  if (!answer || !res.ok) throw new Failed("down");
  return answer;
}

let renewing: Promise<void> | null = null;
/** One at a time: a refresh token works once. */
function renew(): Promise<void> {
  return (renewing ??= (async () => {
    const mine = session;
    if (!mine) throw new Failed("out");
    const r = await ask<{ session: AppSession }>("refresh", { body: { refresh: mine.refresh } });
    if (session !== mine) throw new Failed("out");
    if (!r.ok) throw new Failed("down");
    session = r.session;
    write("session", session);
  })().finally(() => (renewing = null)));
}

/** As the person signed in, with a new token when the old one has run out. */
async function call<T>(path: string, body?: object): Promise<AppAnswer<T>> {
  const who = session?.email;
  try {
    if (!session) throw new Failed("out");
    if (session.expiresAt - 60 < Date.now() / 1000) await renew();
    let r: AppAnswer<T>;
    try {
      r = await ask<T>(path, { body, token: session.access });
    } catch (err) {
      if (!(err instanceof Failed) || err.kind !== "out") throw err;
      await renew();
      r = await ask<T>(path, { body, token: session.access });
    }
    // Signed out (or in as someone else) while it was loading: not for this screen.
    if (session?.email !== who) throw new Failed("out");
    return r;
  } catch (err) {
    if (err instanceof Failed && err.kind === "out" && session && session.email === who) forget("You’ve been signed out. Please sign in again.");
    throw err;
  }
}

async function get<T>(path: string): Promise<T> {
  const r = await call<T>(path);
  if (!r.ok) throw new Failed("down");
  return r;
}

/** `lost`: it may have been saved all the same. `gone`: they can’t see the event any more. */
export type Answer = Extract<AppChanged, { ok: true }> | (Extract<AppChanged, { ok: false }> & { lost?: true; gone?: true });

/**
 * Sends one change. Nothing is kept to send later: by then it could undo what
 * someone else has said. What was typed stays on the screen instead.
 */
export async function change(slug: string, c: AppChange): Promise<Answer> {
  if (!navigator.onLine) return { ok: false, error: "No connection, so nothing was saved. What you entered is still here." };
  try {
    return (await call<{ event: AppEvent | null }>(`events/${encodeURIComponent(slug)}/change`, c)) as AppChanged;
  } catch (err) {
    if (err instanceof Failed && err.kind === "gone") return { ok: false, error: err.message, gone: true };
    // The change may have arrived and only the answer got lost.
    return { ok: false, error: "We couldn’t tell whether that was saved. Check your connection and try again: nothing is saved twice.", lost: true };
  }
}

/** Makes an event. A try whose answer got lost is found again by its mark, so it isn't made twice. */
export async function makeEvent(form: AppNewEvent): Promise<{ ok: true; slug: string } | { ok: false; error: string }> {
  if (!navigator.onLine) return { ok: false, error: "No connection, so nothing was created. What you entered is still here." };
  try {
    return await call<{ slug: string }>("events", form);
  } catch {
    return { ok: false, error: "We couldn’t tell whether that was created. Check your connection and try again: it won’t be made twice." };
  }
}

/** A deleted event goes from the phone at once, and from the list kept for later. */
export function dropEvent(slug: string) {
  localStorage.removeItem(EVENT + slug);
  const saved = read<Saved<AppEvents>>("events");
  if (saved) write("events", { ...saved, data: { ...saved.data, events: saved.data.events.filter((e) => e.slug !== slug) } });
}

/** A form's Save: one at a time, and why it didn't work. What the website has now is shown behind the form. */
export function useSaving(slug: string, put: (event: AppEvent | null | undefined) => void) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const send = async (c: AppChange): Promise<Answer> => {
    setBusy(true);
    setError(null);
    const r = await change(slug, c);
    setBusy(false);
    if (!r.ok) setError(r.error);
    if (!r.ok && r.changed) put(r.event);
    return r;
  };
  return { busy, setBusy, error, setError, send };
}

/* ---------- Bills ---------- */

const bill = (slug: string, body: object) => call<{ url: string; path: string }>(`events/${encodeURIComponent(slug)}/bill`, body);
const NO_BILL = "The bill didn’t go through. Check your connection and try again.";

/** Where an expense's bill can be seen for the next hour, or why not. */
export async function billLink(slug: string, id: string): Promise<{ url: string } | { error: string }> {
  try {
    const r = await bill(slug, { id });
    return r.ok ? r : { error: r.error };
  } catch (err) {
    return { error: err instanceof Failed && err.kind === "none" ? "No connection, so the bill can’t be opened." : "The bill couldn’t be opened just now." };
  }
}

/** Sends a bill straight to the website's private storage, then records it on the expense. */
export async function sendBill(slug: string, id: string, file: Blob): Promise<Answer> {
  try {
    const r = await bill(slug, { id, upload: { size: file.size, type: file.type } });
    if (!r.ok) return r;
    const sent = await fetch(r.url, { method: "PUT", body: file, headers: { "content-type": file.type, "x-upsert": "false" }, credentials: "omit", signal: AbortSignal.timeout(120_000) });
    if (!sent.ok) return { ok: false, error: NO_BILL };
    return change(slug, { do: "bill", id, path: r.path });
  } catch {
    return { ok: false, error: NO_BILL };
  }
}

/* ---------- Signing in and out ---------- */

const plain = (err: unknown) => (err instanceof Failed && err.kind === "none" ? "No connection. Check it and try again." : "That didn’t work. Please try again in a few minutes.");

export async function sendCode(email: string): Promise<string | null> {
  try {
    const r = await ask("code", { body: { email } });
    return r.ok ? null : r.error;
  } catch (err) {
    return plain(err);
  }
}

const begin = async (path: "verify" | "google", body: object): Promise<string | null> => {
  try {
    const r = await ask<{ session: AppSession }>(path, { body });
    if (!r.ok) return r.error;
    session = r.session;
    write("session", session);
    return null;
  } catch (err) {
    return plain(err);
  }
};
export const signIn = (email: string, code: string) => begin("verify", { email, code });
export const googleSession = (code: string, secret: string) => begin("google", { code, secret });

export function signOut() {
  const token = session?.access;
  forget(null);
  // With no connection the token simply runs out within the hour.
  if (token) ask("signout", { body: {}, token }).catch(() => {});
}

/* ---------- Pages: what was saved first, then what is new ---------- */

export interface Loaded<T> {
  data: T | null;
  /** When `data` was fetched. */
  at: string | null;
  /** The last try failed; null while fresh or still loading. */
  problem: Failed["kind"] | null;
  message: string;
  busy: boolean;
  again: () => void;
  /** What a change answered with: newer than anything still loading. */
  put: (data: T) => void;
}

function useLoad<T>(key: string, path: string, tidy?: (data: T) => void): Loaded<T> {
  const [state, set] = useState<{ key: string; saved: Saved<T> | null; problem: Failed["kind"] | null; message: string; busy: boolean }>(() => ({ key, saved: read(key), problem: null, message: "", busy: true }));
  const turn = useRef(0);
  const keep = useCallback(
    (data: T) => {
      const saved = { at: new Date().toISOString(), data };
      write(key, saved);
      set({ key, saved, problem: null, message: "", busy: false });
    },
    [key],
  );
  const load = useCallback(async () => {
    const mine = ++turn.current;
    set((s) => ({ ...s, busy: true }));
    try {
      const data = await get<T>(path);
      if (mine !== turn.current) return;
      keep(data);
      tidy?.(data);
    } catch (err) {
      if (mine !== turn.current) return;
      const f = err instanceof Failed ? err : new Failed("down");
      if (f.kind === "gone") localStorage.removeItem(key);
      set((s) => ({ ...s, saved: f.kind === "gone" ? null : s.saved, problem: f.kind, message: f.message, busy: false }));
    }
    // `key` and `path` name one page; `tidy` is a fixed function.
  }, [key, path, keep]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    load();
    // Back in the app, or back online: look again.
    const look = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", look);
    window.addEventListener("online", look);
    return () => {
      document.removeEventListener("visibilitychange", look);
      window.removeEventListener("online", look);
    };
  }, [load]);
  const put = (data: T) => {
    turn.current++;
    keep(data);
  };
  return { data: state.saved?.data ?? null, at: state.saved?.at ?? null, problem: state.problem, message: state.message, busy: state.busy, again: load, put };
}

export const useEvents = () =>
  useLoad<AppEvents>("events", "events", (d) => {
    // Nothing is kept about events they are no longer in.
    for (const k of Object.keys(localStorage)) if (k.startsWith(EVENT) && !d.events.some((e) => k === EVENT + e.slug)) localStorage.removeItem(k);
  });
export const useEvent = (slug: string) => useLoad<{ event: AppEvent }>(EVENT + slug, `events/${encodeURIComponent(slug)}`);

/* ---------- Look ---------- */

export type Look = "phone" | "light" | "dark";
export const savedLook = (): Look => read<Look>("look") ?? "phone";
export const saveLook = (look: Look) => write("look", look);
