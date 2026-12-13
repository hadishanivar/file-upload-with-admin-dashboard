"use client";

import { Share2 } from "lucide-react";
import { useState } from "react";

export default function ShareDownloadButton({ fileId, originalName }: { fileId: number; originalName: string }) {
  const [busy, setBusy] = useState(false);

  async function createLink() {
    const downloadName = window.prompt("نامی که هنگام دانلود نمایش داده شود:", originalName);
    if (!downloadName?.trim()) return;
    setBusy(true);
    try {
      const response = await fetch("/api/shares", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ fileId, downloadName: downloadName.trim() }),
      });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const result = await response.json() as { ok?: boolean; url?: string; error?: string };
      if (!response.ok || !result.ok || !result.url) throw new Error(result.error || "ساخت لینک انجام نشد.");
      window.prompt("لینک عمومی دانلود ساخته شد؛ هرکس این لینک را داشته باشد می‌تواند فایل را دانلود کند:", result.url);
    } catch (error) {
      window.alert(error instanceof Error ? error.message : "ساخت لینک دانلود انجام نشد.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      disabled={busy}
      onClick={createLink}
      className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#d5e8e5] bg-white px-3 text-xs font-medium text-[#0e7c6b] transition-colors hover:bg-[#0e7c6b] hover:text-white disabled:cursor-wait disabled:opacity-50"
      title="ساخت لینک عمومی روی پورت 3001"
    >
      <Share2 className="size-3.5" aria-hidden="true" />
      {busy ? "در حال ساخت..." : "لینک عمومی"}
    </button>
  );
}
