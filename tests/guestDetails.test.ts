import { describe, expect, it } from "vitest";
import { readDetails, type DetailFamily } from "@/lib/guestDetails";

const f = (id: string, o: Partial<DetailFamily> = {}): DetailFamily => ({ id, side: null, nameEn: id, mobile: null, location: null, emails: [], ...o });
const LIST = [f("Asha", { mobile: "+919800000001", emails: ["a@x.in"] }), f("Neil", { mobile: "+971527116808", location: "Dubai" }), f("Rohit")];

describe("guests' details", () => {
  it("reads only what was typed", () => {
    expect(readDetails([{ id: "Neil", mobile: "+91 98200 11111", location: "  Borivali,  Mumbai " }, { id: "Asha", emails: "A@x.in, b@x.in" }], LIST)).toEqual({
      ok: true,
      value: [{ id: "Neil", mobile: "+919820011111", location: "Borivali, Mumbai" }, { id: "Asha", emails: ["a@x.in", "b@x.in"] }],
    });
    expect(readDetails([{ id: "Neil", mobile: "", location: "" }], LIST)).toEqual({ ok: true, value: [{ id: "Neil", mobile: null, location: null }] });
  });
  it("names the family with a problem", () => {
    const err = (b: Parameters<typeof readDetails>[0]) => { const r = readDetails(b, LIST); return r.ok ? "" : r.error; };
    expect(err([{ id: "Neil", mobile: "+91 123" }])).toBe("Check Neil’s mobile number.");
    expect(err([{ id: "Neil", location: "x".repeat(81) }])).toContain("Neil’s location short");
    expect(err([{ id: "Rohit", mobile: "+919800000001" }])).toBe("Rohit and Asha have the same mobile. Keep it on one.");
    expect(err([{ id: "Rohit", emails: "a@x.in" }])).toContain("on both Asha and Rohit");
    expect(err([{ id: "gone", emails: "" }])).toContain("no longer on your list");
  });
  it("lets two families swap a mobile in one go", () => {
    expect(readDetails([{ id: "Asha", mobile: "+971527116808" }, { id: "Neil", mobile: "+919800000001" }], LIST).ok).toBe(true);
  });
  it("keeps two families of one name apart, without blocking other saves", () => {
    const twins = [f("1", { nameEn: "Shah", location: "Pune" }), f("2", { nameEn: "Shah", location: "Thane" }), f("3", { nameEn: "Rao" })];
    expect(readDetails([{ id: "2", location: "" }], twins).ok).toBe(false);
    const same = twins.map((t) => ({ ...t, location: null }));
    expect(readDetails([{ id: "3", location: "Pune" }, { id: "1", emails: "s@x.in" }], same).ok).toBe(true);
  });
});
