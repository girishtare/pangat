// A PDF's pages as JPEG pictures, drawn in the browser with PDF.js (pdfjs-dist,
// owner's OK 3 Dec; added to the lock file only, nothing installed locally).
// Used only on Event settings, when the owner makes the guests' cards: guests
// never download PDF.js. The reply page shows these pictures in place, because
// a PDF opened in a new tab sat blank for 10-15 s on Android (owner, 3 Dec).

type PdfJs = typeof import("pdfjs-dist");
let lib: Promise<PdfJs> | null = null;

function pdfjs(): Promise<PdfJs> {
  lib ??= import("pdfjs-dist").then((m) => {
    // The worker that reads the PDF, bundled with the app.
    m.GlobalWorkerOptions.workerPort = new Worker(new URL("pdfjs-dist/build/pdf.worker.min.mjs", import.meta.url), { type: "module" });
    return m;
  });
  return lib;
}

/** Pixels across each picture: sharp on a phone, small enough to load fast (about 100-250 KB a page). */
export const PAGE_WIDTH = 1200;

function jpeg(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("canvas"))), "image/jpeg", 0.82));
}

/**
 * The PDF's pages as JPEGs (the visible page, as a viewer shows it), in order.
 * `pages` limits it to the first N.
 */
export async function pdfPagesAsJpeg(pdf: ArrayBuffer | Uint8Array, pages?: number): Promise<Blob[]> {
  const { getDocument } = await pdfjs();
  // PDF.js takes over the bytes it is given; give it a copy.
  const data = pdf instanceof Uint8Array ? pdf.slice() : new Uint8Array(pdf.slice(0));
  const task = getDocument({ data });
  const doc = await task.promise;
  try {
    const out: Blob[] = [];
    const count = Math.min(doc.numPages, pages ?? doc.numPages);
    for (let n = 1; n <= count; n++) {
      const page = await doc.getPage(n);
      const viewport = page.getViewport({ scale: PAGE_WIDTH / page.getViewport({ scale: 1 }).width });
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(viewport.width);
      canvas.height = Math.round(viewport.height);
      const g = canvas.getContext("2d")!;
      // White under the page, so nothing turns black in the JPEG.
      g.fillStyle = "#fff";
      g.fillRect(0, 0, canvas.width, canvas.height);
      await page.render({ canvas, canvasContext: g, viewport }).promise;
      out.push(await jpeg(canvas));
      page.cleanup();
    }
    return out;
  } finally {
    // PDF.js 6 frees a document through its loading task.
    await task.destroy();
  }
}

