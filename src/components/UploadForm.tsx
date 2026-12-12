"use client";

import { faNum, formatSize, isValidPhone, normalizePhone } from "@/lib/format";
import { ArrowLeft, Check, CloudUpload, FileText, RotateCcw, Upload, X } from "lucide-react";
import { useRef, useState, type FormEvent } from "react";

type Status = "idle" | "sending" | "complete";
type UploadResponse = { ok: boolean; error?: string; upload?: { id: number } };

export default function UploadForm() {
  const [file, setFile] = useState<File | null>(null);
  const [dragging, setDragging] = useState(false);
  const [status, setStatus] = useState<Status>("idle");
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  const [receipt, setReceipt] = useState<number | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const activeRequest = useRef<XMLHttpRequest | null>(null);
  const busy = status === "sending";

  function pick(next: File | null) {
    setFile(next);
    setError("");
    if (!next && fileInput.current) fileInput.current.value = "";
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (activeRequest.current) return;

    const data = new FormData(event.currentTarget);
    const name = String(data.get("firstName") ?? "").trim();
    const surname = String(data.get("lastName") ?? "").trim();
    const phone = normalizePhone(String(data.get("phone") ?? ""));
    if (name.length < 2) return setError("نام را وارد کنید (دست‌کم دو حرف).");
    if (surname.length < 2) return setError("نام خانوادگی را وارد کنید (دست‌کم دو حرف).");
    if (!isValidPhone(phone)) return setError("شمارهٔ همراه باید ۱۱ رقمی باشد و با ۰۹ شروع شود.");
    if (!file) return setError("ابتدا فایلی برای بارگذاری انتخاب کنید.");

    const body = new FormData();
    body.append("firstName", name);
    body.append("lastName", surname);
    body.append("phone", phone);
    body.append("file", file, file.name);

    const request = new XMLHttpRequest();
    activeRequest.current = request;
    request.open("POST", "/api/upload");
    request.responseType = "json";
    request.upload.onprogress = (event) => setProgress(
      event.lengthComputable && event.total > 0 ? Math.min(100, Math.round(event.loaded / event.total * 100)) : null,
    );
    request.onload = () => {
      activeRequest.current = null;
      const result = request.response as UploadResponse | null;
      if (request.status === 201 && result?.ok) {
        setReceipt(result.upload?.id ?? null);
        setStatus("complete");
      } else {
        setError(result?.error || "ارسال فایل انجام نشد. دوباره تلاش کنید.");
        setStatus("idle");
      }
    };
    request.onerror = () => {
      activeRequest.current = null;
      setError("ارتباط با سرور برقرار نشد. اتصال خود را بررسی کنید.");
      setStatus("idle");
    };
    request.onabort = () => {
      activeRequest.current = null;
      setStatus("idle");
    };
    setProgress(0);
    setError("");
    setStatus("sending");
    request.send(body);
  }

  return (
    <div className="rounded-[19px] border border-white bg-white p-4 shadow-[0_10px_38px_#081c4533] sm:rounded-[22px] sm:p-6">
      <div className="flex items-center gap-3 border-b border-[#edf1f5] pb-4 sm:pb-[1.05rem]">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-primary-soft text-primary sm:size-11"><Upload className="size-5" strokeWidth={1.9} aria-hidden="true" /></span>
        <div>
          <h2 id="upload-title" className="text-[1.16rem] leading-7 font-extrabold sm:text-[1.3rem]">فرم بارگذاری فایل</h2>
          <p className="mt-0.5 text-[11px] leading-5 text-muted sm:text-xs">مشخصات فرستنده و فایل را وارد کنید.</p>
        </div>
      </div>

      {status === "complete" ? (
        <div className="flex min-h-[23rem] flex-col items-center justify-center gap-3 px-2 py-8 text-center" role="status">
          <span className="grid size-14 place-items-center rounded-full bg-[#e8f5ec] text-positive"><Check className="size-7" aria-hidden="true" /></span>
          <p className="text-lg font-bold">فایل با موفقیت بارگذاری شد</p>
          <p className="max-w-full text-sm leading-7 break-all text-muted" dir="auto">{file?.name}</p>
          {receipt !== null && <p className="tabular rounded-lg bg-primary-soft px-3 py-1 text-sm font-semibold text-primary">شمارهٔ پیگیری: {faNum(receipt)}</p>}
          <button type="button" onClick={() => { pick(null); setReceipt(null); setStatus("idle"); }} className="brand-button mt-3 cursor-pointer text-sm">
            <RotateCcw className="size-4" aria-hidden="true" /> بارگذاری فایل دیگر
          </button>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-3.5 pt-4" aria-busy={busy}>
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3.5">
            <label className="block text-[12px] font-semibold text-[#33445a]">
              <span className="mb-1.5 block">نام</span>
              <input className="form-field" name="firstName" placeholder="مثال: سارا" autoComplete="given-name" disabled={busy} required minLength={2} maxLength={120} />
            </label>
            <label className="block text-[12px] font-semibold text-[#33445a]">
              <span className="mb-1.5 block">نام خانوادگی</span>
              <input className="form-field" name="lastName" placeholder="مثال: محمدی" autoComplete="family-name" disabled={busy} required minLength={2} maxLength={120} />
            </label>
          </div>
          <label className="block text-[12px] font-semibold text-[#33445a]">
            <span className="mb-1.5 block">شمارهٔ همراه</span>
            <input dir="ltr" className="form-field tabular text-end" type="tel" name="phone" placeholder="۰۹۱۲۳۴۵۶۷۸۹" inputMode="tel" autoComplete="tel-national" disabled={busy} required maxLength={24} />
          </label>

          <div
            className={`relative flex min-h-[112px] flex-col items-center justify-center rounded-xl border border-dashed px-3 py-3 text-center transition-colors focus-within:ring-2 focus-within:ring-primary/40 ${dragging ? "border-primary bg-[#e6f1ff]" : "border-[#9ebddd] bg-[#f4f9ff] hover:border-primary"}`}
            onDragOver={(event) => { event.preventDefault(); if (!busy) setDragging(true); }}
            onDragLeave={() => setDragging(false)}
            onDrop={(event) => { event.preventDefault(); setDragging(false); const dropped = event.dataTransfer.files[0]; if (!busy && dropped) pick(dropped); }}
          >
            <input ref={fileInput} type="file" className="absolute inset-0 z-10 h-full w-full cursor-pointer opacity-0 disabled:cursor-wait" aria-label="انتخاب فایل" disabled={busy} onChange={(event) => { const next = event.currentTarget.files?.[0]; if (next) pick(next); }} />
            {file ? (
              <>
                <span className="grid size-8 place-items-center rounded-lg bg-[#e6f0fb] text-primary"><FileText className="size-[18px]" aria-hidden="true" /></span>
                <p dir="auto" className="mt-1.5 max-w-full truncate text-xs font-semibold" title={file.name}>{file.name}</p>
                <p className="mt-0.5 text-[11px] leading-5 text-muted">{formatSize(file.size)} · برای جایگزینی کلیک کنید</p>
                {!busy && <button type="button" onClick={() => pick(null)} className="absolute end-2 top-2 z-20 cursor-pointer rounded-lg p-1.5 text-muted hover:bg-[#e3edf9] hover:text-error" aria-label="حذف فایل انتخاب‌شده"><X className="size-4" aria-hidden="true" /></button>}
              </>
            ) : (
              <>
                <span className="grid size-8 place-items-center rounded-lg bg-[#e6f0fb] text-primary"><CloudUpload className="size-[19px]" aria-hidden="true" /></span>
                <p className="mt-1.5 text-[12px] font-bold text-[#1b3d61] sm:text-[13px]">فایل را اینجا رها کنید یا <span className="text-primary">انتخاب کنید</span></p>
                <p className="mt-0.5 text-[10px] leading-5 text-muted sm:text-[11px]">همهٔ فرمت‌ها پذیرفته می‌شوند؛ بدون سقف حجم در برنامه</p>
              </>
            )}
          </div>

          {busy && (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2 text-xs text-muted" role="status"><span>{progress === 100 ? "در حال ثبت فایل…" : "در حال ارسال…"}</span><span>{progress !== null && `${faNum(progress)}٪`}</span></div>
              <progress aria-label="پیشرفت ارسال فایل" className="block h-1.5 w-full overflow-hidden rounded-full [&::-webkit-progress-bar]:bg-primary-soft [&::-webkit-progress-value]:bg-primary [&::-moz-progress-bar]:bg-primary" max={100} value={progress ?? undefined} />
            </div>
          )}
          {error && <p role="alert" className="rounded-lg border border-[#f3d9dc] bg-[#fff4f5] px-3 py-2 text-xs leading-6 text-error">{error}</p>}
          {busy ? (
            <button type="button" onClick={() => activeRequest.current?.abort()} className="w-full cursor-pointer rounded-[.74rem] border border-stroke py-[.65rem] text-sm font-semibold text-muted hover:bg-canvas">لغو ارسال</button>
          ) : (
            <button type="submit" className="brand-button w-full cursor-pointer text-sm"><span>ثبت و بارگذاری فایل</span><ArrowLeft className="size-4" aria-hidden="true" /></button>
          )}
        </form>
      )}
    </div>
  );
}
