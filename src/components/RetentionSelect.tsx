"use client";

import { faNum } from "@/lib/format";
import { useRouter } from "next/navigation";
import { useState, type ChangeEvent } from "react";

type RetentionValue = 1 | 3 | 7 | null;
type Props = { value: RetentionValue };

const options: { value: string; label: string }[] = [
  { value: "1", label: `${faNum(1)} روز` },
  { value: "3", label: `${faNum(3)} روز` },
  { value: "7", label: `${faNum(7)} روز` },
  { value: "never", label: "همیشه ماندگار" },
];

export default function RetentionSelect({ value }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function change(event: ChangeEvent<HTMLSelectElement>) {
    const raw = event.currentTarget.value;
    if (raw !== "1" && raw !== "3" && raw !== "7" && raw !== "never") return;
    const next: RetentionValue = raw === "never" ? null : (Number(raw) as RetentionValue);
    setBusy(true);
    setNotice(null);
    try {
      const response = await fetch("/api/settings/retention", {
        method: "PUT",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ retentionDays: next }),
      });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      const result = (await response.json().catch(() => null)) as { ok?: boolean; deleted?: number } | null;
      if (!response.ok || result?.ok !== true) throw new Error();
      router.refresh();
      const deleted = typeof result.deleted === "number" ? result.deleted : 0;
      setNotice({
        tone: "ok",
        text: deleted > 0 ? `${faNum(deleted)} فایل منقضی حذف شد.` : "مدت نگهداری ذخیره شد.",
      });
      window.setTimeout(() => setNotice(null), 4000);
    } catch {
      setNotice({ tone: "error", text: "ذخیرهٔ تنظیم انجام نشد. دوباره تلاش کنید." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col items-start gap-1.5 sm:items-end">
      <div className="flex items-center gap-3 rounded-2xl border border-[#dbe8f6] bg-[#f7fbff] px-4 py-2.5 text-sm">
        <label htmlFor="retention" className="whitespace-nowrap text-muted">حذف خودکار فایل‌ها:</label>
        <select
          id="retention"
          value={value === null ? "never" : String(value)}
          onChange={change}
          disabled={busy}
          aria-label="مدت نگهداری فایل‌ها"
          className="h-9 cursor-pointer rounded-lg border border-[#d9e5f2] bg-white px-3 text-xs text-[#31475f] outline-none focus:border-[#7ab0ea] focus:ring-4 focus:ring-[#e8f2fd] disabled:opacity-60"
        >
          {options.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </div>
      {notice && (
        <p role="status" className={`text-xs ${notice.tone === "ok" ? "text-positive" : "text-error"}`}>
          {notice.text}
        </p>
      )}
    </div>
  );
}
