"use client";

import { ImagePlus } from "lucide-react";
import { useEffect, useId, useState } from "react";
import { useI18n } from "@/components/i18n/provider";
import { Button } from "@/components/ui/button";
import { PROOF_MAX_BYTES, PROOF_TYPES } from "@/lib/customer-slot";

const TYPE_ERROR = "Please send a JPG, PNG or WebP picture.";
const SIZE_ERROR = "That picture is over 5 MB. Please send a smaller screenshot.";

/**
 * Makes the picture smaller before sending (at most 2000px, JPEG), so uploads are fast on a phone and
 * fit the server's limit. The server decodes and re-encodes it again either way, which removes
 * location and other metadata. If the browser cannot do this, the original file is sent.
 */
async function shrink(file: File): Promise<Blob> {
  try {
    const bmp = await createImageBitmap(file, { imageOrientation: "from-image" });
    const scale = Math.min(1, 2000 / Math.max(bmp.width, bmp.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bmp.width * scale));
    canvas.height = Math.max(1, Math.round(bmp.height * scale));
    canvas.getContext("2d")?.drawImage(bmp, 0, 0, canvas.width, canvas.height);
    bmp.close();
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.85));
    if (blob && blob.size > 0) return blob;
  } catch {
    // Fall through: send the original.
  }
  return file;
}

/**
 * "Send your payment screenshot" (DESIGN-SPEC section 5, Upload): a dashed area to choose a picture,
 * a preview, Send and Skip. `send` returns an English error (translated here) or null on success.
 */
export function ProofUpload({ company, send, onSkip }: { company: string; send: (form: FormData) => Promise<string | null>; onSkip: () => void }) {
  const { t } = useI18n();
  const c = t.customer;
  const inputId = useId();
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!file) return;
    const url = URL.createObjectURL(file);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the preview follows the chosen file
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function choose(f: File | undefined) {
    setError(null);
    if (!f) return;
    if (!(PROOF_TYPES as readonly string[]).includes(f.type)) {
      setFile(null);
      setError(t.server[TYPE_ERROR] ?? TYPE_ERROR);
      return;
    }
    setFile(f);
  }

  async function submit() {
    if (!file || busy) return;
    setBusy(true);
    setError(null);
    try {
      const blob = await shrink(file);
      if (blob.size > PROOF_MAX_BYTES) {
        setError(t.server[SIZE_ERROR] ?? SIZE_ERROR);
        return;
      }
      const form = new FormData();
      form.append("file", blob, blob === file ? file.name : "screenshot.jpg");
      const err = await send(form);
      if (err) setError(t.server[err] ?? err);
    } catch {
      setError(c.offline);
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-4" aria-labelledby="proof-title">
      <div className="flex flex-col gap-1.5">
        <h1 id="proof-title" className="text-[26px] leading-tight font-bold tracking-[-0.02em]">
          {c.proofTitle}
        </h1>
        <p className="text-base text-sub">{c.proofSub(company)}</p>
      </div>
      <label
        htmlFor={inputId}
        className="flex min-h-48 cursor-pointer flex-col items-center justify-center gap-2 rounded-panel border-2 border-dashed border-line bg-mist p-4 text-center transition-colors hover:border-pine"
      >
        {preview && file ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element -- a local preview (blob URL), never optimised */}
            <img src={preview} alt="" className="max-h-72 w-auto rounded-btn object-contain" />
            <span className="text-secondary font-bold text-pine">{c.proofChange}</span>
          </>
        ) : (
          <>
            <ImagePlus size={32} className="text-pine" aria-hidden />
            <span className="text-base font-bold">{c.proofPick}</span>
            <span className="text-small text-sub">{c.proofTypes}</span>
          </>
        )}
        <input
          id={inputId}
          type="file"
          accept={PROOF_TYPES.join(",")}
          className="sr-only"
          onChange={(e) => choose(e.target.files?.[0])}
        />
      </label>
      {error && (
        <p className="text-secondary font-bold text-red" role="alert">
          {error}
        </p>
      )}
      <p className="text-small text-sub">{c.proofPrivate(company)}</p>
      <div className="flex flex-col gap-2">
        <Button variant="primary" className="w-full" busy={busy} disabled={!file || busy} onClick={submit}>
          {busy ? c.proofSending : c.proofSend}
        </Button>
        <button type="button" className="btn btn-ghost w-full" disabled={busy} onClick={onSkip}>
          {c.proofSkip}
        </button>
      </div>
    </section>
  );
}
