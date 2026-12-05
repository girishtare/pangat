// Saving files into a folder the host picks once (owner, 5 Dec: "it should save
// in both languages. i will give the path where to save"). A web page can't
// write to a typed path; Chrome and Edge on a computer let it write into a
// folder chosen in their folder picker (File System Access API). The folder is
// kept for as long as the tab is open, and the picker opens there next time.
// Other browsers (phones, Firefox, Safari) fall back to normal downloads.

type DirHandle = {
  name: string;
  getFileHandle: (name: string, o: { create: boolean }) => Promise<{ createWritable: () => Promise<{ write: (b: Blob) => Promise<void>; close: () => Promise<void> }> }>;
  queryPermission?: (o: { mode: "readwrite" }) => Promise<PermissionState>;
  requestPermission?: (o: { mode: "readwrite" }) => Promise<PermissionState>;
};

let folder: DirHandle | null = null;
const listeners = new Set<(name: string | null) => void>();

/** Whether this browser can save into a chosen folder. */
export function folderSupported(): boolean {
  return typeof window !== "undefined" && "showDirectoryPicker" in window && window.isSecureContext;
}

/** The chosen folder's name, if any. */
export const folderName = (): string | null => folder?.name ?? null;

/** Be told when the folder changes (returns a function that stops it). */
export function onFolderChange(fn: (name: string | null) => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/**
 * The folder to save into: the one chosen before, else the picker. Call it
 * straight from a tap (the browser shows the picker only then). Null when the
 * host cancels the picker.
 */
export async function chooseFolder(again = false): Promise<DirHandle | null> {
  if (folder && !again) {
    const ok = (await folder.queryPermission?.({ mode: "readwrite" })) ?? "granted";
    if (ok === "granted" || (await folder.requestPermission?.({ mode: "readwrite" })) === "granted") return folder;
  }
  try {
    const picker = (window as unknown as { showDirectoryPicker: (o: object) => Promise<DirHandle> }).showDirectoryPicker;
    folder = await picker({ id: "pangat-patrika", mode: "readwrite", startIn: "documents" });
    for (const fn of listeners) fn(folder.name);
    return folder;
  } catch {
    return null; // cancelled
  }
}

/** Writes one file into the folder, replacing a file of the same name. */
export async function saveInFolder(dir: DirHandle, name: string, blob: Blob): Promise<void> {
  const fh = await dir.getFileHandle(name, { create: true });
  const w = await fh.createWritable();
  await w.write(blob);
  await w.close();
}

/** A normal browser download (the fallback). */
export function downloadFile(name: string, blob: Blob): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = name;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
}
