"use server";

import { revalidatePath } from "next/cache";
import { hostGate } from "@/lib/host";
import { insertGroup } from "@/lib/store/admin";

export type AddGroupResult = { ok: true; group: { id: string; name: string } } | { ok: false; message: string };

/** A new group, from the family form. Owner only; 6 at most, no two alike. */
export async function addGroup(slug: string, name: string): Promise<AddGroupResult> {
  const gate = await hostGate(slug);
  if (!gate.ok || !gate.host.canManage) return { ok: false, message: "Only the owner can add groups." };
  const { host } = gate;
  if (host.event.kind === "wedding") return { ok: false, message: "A wedding has sides, not groups." };
  const clean = String(name ?? "").replace(/\s+/g, " ").trim();
  if (!clean || clean.length > 60) return { ok: false, message: "Type the group's name (up to 60 characters)." };
  if (host.event.groups.some((g) => g.name.en.toLowerCase() === clean.toLowerCase())) return { ok: false, message: "There is already a group with that name." };
  if (host.event.groups.length >= 6) return { ok: false, message: "An event can have 6 groups at most." };
  const id = await insertGroup(host.event.id, clean, host.event.groups.length + 1);
  revalidatePath("/host", "layout");
  return { ok: true, group: { id, name: clean } };
}
