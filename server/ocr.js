// Receipt OCR with Tesseract.js, fully local. The English language data
// (~10 MB) downloads on the first scan and is cached in ./data/tessdata.
import { createWorker } from "tesseract.js";
import sharp from "sharp";
import path from "node:path";
import { DATA_DIR } from "./db.js";

let workerPromise = null;

function getWorker() {
  if (!workerPromise) {
    // Tesseract reports a failed language-data download through errorHandler and
    // leaves createWorker() pending forever. Racing against `failed` turns that
    // into a normal rejection, so an offline first run fails fast instead of hanging.
    let fail;
    const failed = new Promise((_, reject) => { fail = reject; });
    const ready = (async () => {
      const worker = await createWorker("eng", 1, {
        cachePath: path.join(DATA_DIR, "tessdata"),
        errorHandler: (err) => {
          console.warn("[ocr]", String(err).slice(0, 200));
          fail(new Error("OCR language data could not be downloaded. Connect to the internet for the first scan."));
        },
      });
      // PSM 6 = one uniform block of text, which suits a single-column receipt.
      await worker.setParameters({ tessedit_pageseg_mode: "6", preserve_interword_spaces: "1" });
      return worker;
    })();
    ready.catch(() => {});
    workerPromise = Promise.race([ready, failed]);
    workerPromise.catch(() => { workerPromise = null; });
  }
  return workerPromise;
}

// Grayscale, stretch contrast and upscale small phone photos. Tesseract is far
// more sensitive to input quality than to anything else.
async function preprocess(buffer) {
  const img = sharp(buffer, { failOn: "none" });
  const meta = await img.metadata();
  const long = Math.max(meta.width || 0, meta.height || 0);
  let p = img.rotate();
  if (long && long < 1000) {
    const s = Math.min(3, 1000 / long);
    p = p.resize({ width: Math.round(meta.width * s), height: Math.round(meta.height * s), kernel: "lanczos3" });
  } else if (long > 2600) {
    p = p.resize({ width: 2600, height: 2600, fit: "inside" });
  }
  return p.grayscale().normalise().sharpen().png().toBuffer();
}

/** Returns { text, error }. Never throws: an unreadable receipt is still saved, flagged for review. */
export async function runOcr(buffer) {
  let input = buffer;
  try { input = await preprocess(buffer); } catch { /* fall back to raw bytes */ }
  try {
    const worker = await getWorker();
    const { data } = await Promise.race([
      worker.recognize(input),
      new Promise((_, reject) => setTimeout(() => reject(new Error("OCR took too long")), 90_000)),
    ]);
    return { text: (data?.text || "").trim(), error: null };
  } catch (err) {
    workerPromise = null;
    return { text: "", error: err.message };
  }
}
