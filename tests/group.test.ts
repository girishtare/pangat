import { describe, expect, it } from "vitest";
import { readEmails } from "../src/lib/emails";
import { groupNotice, guessFamily, type GuessFamily } from "../src/lib/group";
import { checkSheet } from "../src/lib/guestlist";

const f = (id: string, name: string, ...members: string[]): GuessFamily => ({ id, name, members });
const list = [f("r", "Rohit"), f("n", "Neha Kulkarni"), f("s", "Farah", "Farah Sheikh"), f("k", "Kavita", "Kavita Rao", "Dev Rao")];

describe("who someone may be", () => {
  it("is sure about one family with that name", () => {
    expect(guessFamily("Rohit Menon", list)).toMatchObject({ id: "r", sure: true });
    expect(guessFamily("neha  kulkarni", list)).toMatchObject({ id: "n", sure: true });
    expect(guessFamily("Neha", list)).toMatchObject({ id: "n", sure: true });
  });
  it("doesn't take another surname for the same person", () => {
    expect(guessFamily("Neha Shah", list)).toMatchObject({ id: null, sure: false });
  });
  it("offers a surname, never as sure", () => {
    expect(guessFamily("Sameer Sheikh", list)).toMatchObject({ id: "s", sure: false, why: "Same surname as Farah Sheikh, who is already in" });
    expect(guessFamily("Om Kulkarni", list)).toMatchObject({ id: "n", sure: false });
  });
  it("leaves out families with two people in, and strangers", () => {
    expect(guessFamily("Asha Rao", list).id).toBeNull();
    expect(guessFamily("Deepa Nair", list).id).toBeNull();
    expect(guessFamily("", list).id).toBeNull();
  });
  it("doesn't choose between two of the same name", () => {
    expect(guessFamily("Rohit", [f("a", "Rohit Menon"), f("b", "Rohit Shah")]).id).toBeNull();
    expect(guessFamily("Rohit Menon", [f("a", "Rohit"), f("b", "Rohit Shah")])).toMatchObject({ id: "a", sure: false });
  });
});

describe("emails", () => {
  it("reads one or two, in lower case", () => {
    expect(readEmails(" Rohit@Example.com, r@x.in ")).toEqual({ ok: true, value: ["rohit@example.com", "r@x.in"] });
    expect(readEmails("")).toEqual({ ok: true, value: [] });
  });
  it("says whose is wrong", () => {
    expect(readEmails("rohit@", "Rohit")).toEqual({ ok: false, error: "Check Rohit’s email address." });
    expect(readEmails("a@x.in b@x.in c@x.in", "Rohit").ok).toBe(false);
  });
  it("come in with a sheet, where the event uses them", () => {
    const sheet = (emails: boolean, cell: string) =>
      checkSheet({ text: `Name\tEmail\nRohit\t${cell}`, functions: [{ id: "f", name: { en: "Lunch", mr: null } }], hostSide: null, existing: [{ side: null, nameEn: "Neha", mobile: null, emails: ["n@x.in"] }], groups: [], emails });
    expect(sheet(true, "R@x.in").rows[0].draft?.emails).toEqual(["r@x.in"]);
    expect(sheet(true, "r@").rows[0].status).toBe("error");
    expect(sheet(true, "n@x.in").rows[0].errors).toEqual(["n@x.in is already saved for Neha."]);
    expect(sheet(false, "r@").rows[0].draft?.emails).toBeUndefined();
  });
});

it("sends one email about everyone waiting", () => {
  const guess = (id: string | null, sure: boolean) => ({ id, sure, why: "" });
  const m = groupNotice({ event: "Picnic", url: "https://x.in/host", waiting: [{ name: "Rohit Menon", guess: guess("r", true), family: "Rohit" }, { name: "Deepa Nair", guess: guess(null, false), family: null }] });
  expect(m.subject).toBe("2 people to check for Picnic");
  expect(m.card.paragraphs.slice(1)).toEqual(["Rohit Menon, looks like Rohit", "Deepa Nair, not on your list"]);
});
