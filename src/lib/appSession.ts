import type { Session } from "@supabase/supabase-js";
import type { AppSession } from "./appApi";

export const toAppSession = (s: Session): AppSession => ({
  access: s.access_token,
  refresh: s.refresh_token,
  expiresAt: s.expires_at ?? Math.floor(Date.now() / 1000) + s.expires_in,
  email: s.user.email ?? "",
});
