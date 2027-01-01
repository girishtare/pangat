import { Browser } from "@capacitor/browser";
import { Camera, ChevronRight, Paperclip, Trash2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import type { AppEvent } from "@lib/appApi";
import type { SharedExpense } from "@lib/sharedExpenses";
import { billLink, change, sendBill } from "./api";
import { Row, Section, Sure } from "./ui";

// The bill of an expense: a photo taken now, or a picture or PDF on the phone.

const TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"];
const MAX = 20 * 1024 * 1024;
/** Enough to read the small print, and a tenth of what a phone's camera makes. */
const SIDE = 2000;

/** A picture made smaller, which also leaves out where it was taken. Anything else, or one this phone can't read, goes as it is. */
async function smaller(file: File): Promise<Blob> {
  if (!file.type.startsWith("image/")) return file;
  try {
    const pic = await createImageBitmap(file, { imageOrientation: "from-image" });
    const by = Math.min(1, SIDE / Math.max(pic.width, pic.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(pic.width * by);
    canvas.height = Math.round(pic.height * by);
    const on = canvas.getContext("2d")!;
    // A see-through picture would otherwise come out black.
    on.fillStyle = "#fff";
    on.fillRect(0, 0, canvas.width, canvas.height);
    on.drawImage(pic, 0, 0, canvas.width, canvas.height);
    pic.close();
    return (await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.75))) ?? file;
  } catch {
    return file;
  }
}

export interface Chosen {
  name: string;
  file: Blob;
}

/** The bill a form holds until the expense is saved. */
export function useBill() {
  const [bill, setBill] = useState<Chosen | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [sending, setSending] = useState(false);
  return {
    bill,
    problem,
    /** A phone can take ten seconds over a large photo. */
    waiting,
    sending,
    wait: () => (setProblem(null), setWaiting(true)),
    pick: (b: Chosen | string) => (setWaiting(false), typeof b === "string" ? setProblem(b) : setBill(b)),
    clear: () => setBill(null),
    send: async (slug: string, expense: string, file: Blob) => {
      setSending(true);
      const r = await sendBill(slug, expense, file);
      setSending(false);
      return r;
    },
  };
}

/** A button that takes a photo (`camera`) or picks a file. `wait` is called at once; `pick` gets the file ready to send, or why it can't be. */
export function PickBill({ camera, className, label, disabled, children, wait, pick }: { camera?: boolean; className: string; label?: string; disabled?: boolean; children: ReactNode; wait: () => void; pick: (bill: Chosen | string) => void }) {
  return (
    <label className={`${className} pick`}>
      <input
        type="file"
        className="sr"
        aria-label={label}
        disabled={disabled}
        accept={camera ? "image/*" : TYPES.join(",")}
        capture={camera ? "environment" : undefined}
        onChange={async (x) => {
          const f = x.target.files?.[0];
          x.target.value = "";
          if (!f) return;
          wait();
          const file = await smaller(f);
          if (!TYPES.includes(file.type)) return pick("Please choose a PDF, or a JPG, PNG or WebP picture.");
          if (!file.size) return pick("That file is empty. Choose another one.");
          if (file.size > MAX) return pick("The bill must be under 20 MB.");
          pick({ name: camera ? "Photo of the bill" : f.name, file });
        }}
      />
      {children}
    </label>
  );
}

/** In a form: the bill waits here until the expense is saved. */
export function WaitingBill({ of: { bill, problem, waiting, wait, pick, clear }, has }: { of: ReturnType<typeof useBill>; has: boolean }) {
  const box = useRef<HTMLDivElement>(null);
  // The camera button is at the top of the form, this is near its foot.
  useEffect(() => {
    if (waiting) box.current?.scrollIntoView({ block: "center" });
  }, [waiting]);
  return (
    <div ref={box}>
      {waiting ? (
        <div className="card" role="status">
          <Row lead={<Paperclip size={24} aria-hidden />} title="Getting the bill ready" sub="A large photo takes a few seconds" />
        </div>
      ) : bill ? (
        <div className="card">
          <Row
            lead={<Paperclip size={24} aria-hidden />}
            title={bill.name}
            sub={has ? "Replaces the bill when you save" : "Goes with it when you save"}
            end={
              <button type="button" className="icon" aria-label="Leave the bill out" onClick={clear}>
                <Trash2 size={20} aria-hidden />
              </button>
            }
          />
        </div>
      ) : (
        <PickBill className="btn text" wait={wait} pick={pick}>
          <Paperclip size={20} aria-hidden /> {has ? "Replace the bill" : "Add a photo or PDF of the bill"}
        </PickBill>
      )}
      {problem && <p className="error" role="alert">{problem}</p>}
    </div>
  );
}

/** On an expense's own page. `own`: they can add one or replace it; only the host takes one off. */
export function BillSection({ slug, x, own, host, put }: { slug: string; x: SharedExpense; own: boolean; host: boolean; put: (e: AppEvent | null | undefined) => void }) {
  const [busy, setBusy] = useState<"open" | "ready" | "send" | "off" | null>(null);
  const [said, setSaid] = useState<{ text: string; bad: boolean } | null>(null);
  const [sure, setSure] = useState(false);
  if (!x.billPath && !own) return null;
  const see = async () => {
    setBusy("open");
    setSaid(null);
    const r = await billLink(slug, x.id);
    setBusy(null);
    if ("error" in r) setSaid({ text: r.error, bad: true });
    else Browser.open({ url: r.url });
  };
  const send = async (b: Chosen | string) => {
    if (typeof b === "string") return setBusy(null), setSaid({ text: b, bad: true });
    setBusy("send");
    setSaid(null);
    const r = await sendBill(slug, x.id, b.file);
    setBusy(null);
    if (r.ok || r.changed) put(r.event);
    setSaid(r.ok ? { text: "The bill is saved.", bad: false } : { text: r.error, bad: true });
  };
  const off = async () => {
    setBusy("off");
    setSaid(null);
    const r = await change(slug, { do: "bill", id: x.id, path: null });
    setBusy(null);
    setSure(false);
    if (r.ok || r.changed) put(r.event);
    setSaid(r.ok ? { text: "The bill is gone.", bad: false } : { text: r.error, bad: true });
  };
  return (
    <Section title="Bill">
      {x.billPath && (
        <div className="card">
          <Row lead={<Paperclip size={24} aria-hidden />} title={busy === "open" ? "Opening the bill" : "See the bill"} sub="Opens in your browser" end={<ChevronRight size={20} aria-hidden />} onClick={see} />
        </div>
      )}
      {own && !sure && (
        <div className="acts">
          <PickBill camera className="btn line" disabled={!!busy} wait={() => (setBusy("ready"), setSaid(null))} pick={send}>
            <Camera size={20} aria-hidden /> {busy === "ready" ? "Getting ready" : busy === "send" ? "Sending" : x.billPath ? "New photo" : "Take a photo"}
          </PickBill>
          <PickBill className="btn line" disabled={!!busy} wait={() => (setBusy("ready"), setSaid(null))} pick={send}>
            <Paperclip size={20} aria-hidden /> Choose a file
          </PickBill>
          {x.billPath && host && (
            <button type="button" className="btn text bad" disabled={!!busy} onClick={() => setSure(true)}>
              Remove
            </button>
          )}
        </div>
      )}
      {sure && <Sure title="Remove the bill from this expense?" text="The file is deleted." keep="Keep it" yes={busy ? "Removing" : "Remove it"} busy={!!busy} onKeep={() => setSure(false)} onYes={off} />}
      {said && <p role={said.bad ? "alert" : "status"} className={said.bad ? "error" : "small"}>{said.text}</p>}
    </Section>
  );
}
