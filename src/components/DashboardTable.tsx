"use client";

import { dashboardHref, PAGE_SIZE, parseFilters, sortLabels, type DashboardFilters, type FileRetention, type UploadItem } from "@/lib/dashboard";
import { extensionOf, faDigits, faNum, formatDate, formatSize, formatTime } from "@/lib/format";
import { ArrowDownToLine, Check, ChevronLeft, ChevronRight, FileText, Link2, Search, Trash2, X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState, useTransition } from "react";

type Props = {
  rows: UploadItem[];
  filters: DashboardFilters;
  total: number;
  matching: number;
  page: number;
  pageCount: number;
  /** Absolute origin for share links; falls back to the browser origin when empty. */
  shareOrigin: string;
  /** Global retention used by rows without their own override. */
  defaultRetention: FileRetention;
};

function FilterChip({ label, active, onClick }: { label: string; active: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-9 cursor-pointer rounded-lg border px-3 text-xs font-medium transition-colors ${
        active
          ? "border-primary bg-primary text-white"
          : "border-[#d9e5f2] bg-white text-[#4d6075] hover:border-[#b9d2ec] hover:bg-[#f7fbff]"
      }`}
    >
      {label}
    </button>
  );
}

export default function DashboardTable({ rows, filters, total, matching, page, pageCount, shareOrigin, defaultRetention }: Props) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [query, setQuery] = useState(filters.q);
  const [sort, setSort] = useState<DashboardFilters["sort"]>(filters.sort);
  const [period, setPeriod] = useState<DashboardFilters["period"]>(filters.period);
  const [busyId, setBusyId] = useState<number | null>(null);
  const [copiedId, setCopiedId] = useState<number | null>(null);
  const [retiringId, setRetiringId] = useState<number | null>(null);
  const [error, setError] = useState("");

  function navigate(next: Partial<DashboardFilters>, nextPage = 1) {
    const nextFilters: DashboardFilters = {
      q: next.q ?? query,
      sort: next.sort ?? sort,
      period: next.period ?? period,
    };
    setQuery(nextFilters.q);
    setSort(nextFilters.sort);
    setPeriod(nextFilters.period);
    startTransition(() => {
      router.push(dashboardHref(nextFilters, nextPage));
      router.refresh();
    });
  }

  async function remove(id: number) {
    if (!window.confirm("این فایل حذف شود؟")) return;
    setBusyId(id);
    setError("");
    try {
      const res = await fetch(`/api/files/${id}`, { method: "DELETE" });
      if (res.status === 401) {
        window.location.replace("/login");
        return;
      }
      if (!res.ok) throw new Error();
      startTransition(() => router.refresh());
    } catch {
      setError("حذف فایل انجام نشد. دوباره تلاش کنید.");
    } finally {
      setBusyId(null);
    }
  }

  function shareUrlOf(row: UploadItem): string {
    const base = shareOrigin || window.location.origin;
    return new URL(row.sharePath, base).toString();
  }

  async function copyShare(row: UploadItem) {
    const url = shareUrlOf(row);
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard access can be denied; fall back to a temporary textarea.
      const area = document.createElement("textarea");
      area.value = url;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.opacity = "0";
      document.body.appendChild(area);
      area.select();
      try {
        document.execCommand("copy");
      } catch {
        // Nothing else to try; the button keeps its neutral state.
      }
      area.remove();
    }
    setCopiedId(row.id);
    window.setTimeout(() => setCopiedId((current) => (current === row.id ? null : current)), 2000);
  }

  const defaultLabel = defaultRetention === null
    ? "پیش‌فرض (همیشه ماندگار)"
    : `پیش‌فرض (${faNum(defaultRetention)} روز)`;

  function retentionValue(row: UploadItem): string {
    if (row.retentionDays === undefined) return "default";
    if (row.retentionDays === null) return "never";
    return String(row.retentionDays);
  }

  function expiryHint(row: UploadItem): string {
    const effective = row.retentionDays !== undefined ? row.retentionDays : defaultRetention;
    if (effective === null) return "بدون انقضا؛ همیشه ماندگار";
    const expiresAt = new Date(Date.parse(row.createdAt) + effective * 86_400_000);
    return `انقضا: ${formatDate(expiresAt)}`;
  }

  async function changeRetention(row: UploadItem, raw: string) {
    if (raw !== "default" && raw !== "never" && raw !== "1" && raw !== "3" && raw !== "7") return;
    const payload = raw === "default" ? "default" : raw === "never" ? null : Number(raw);
    setRetiringId(row.id);
    setError("");
    try {
      const response = await fetch(`/api/files/${row.id}`, {
        method: "PUT",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ retentionDays: payload }),
      });
      if (response.status === 401) {
        window.location.replace("/login");
        return;
      }
      if (!response.ok) throw new Error();
      startTransition(() => router.refresh());
    } catch {
      setError("ذخیرهٔ انقضای فایل انجام نشد. دوباره تلاش کنید.");
    } finally {
      setRetiringId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="rounded-[20px] border border-[#dfe8f2] bg-white p-4 shadow-[0_8px_24px_#18345a0a] sm:p-5">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <form
            className="flex w-full max-w-xl gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              navigate({ q: query }, 1);
            }}
          >
            <label className="relative block flex-1">
              <span className="sr-only">جست‌وجو</span>
              <Search className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-[#7a8a9c]" aria-hidden="true" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="جست‌وجوی نام، شماره، نام فایل..."
                className="h-11 w-full rounded-xl border border-[#d7e3f0] bg-[#fbfdff] ps-10 pe-10 text-sm text-[#191c1d] outline-none transition placeholder:text-[#7b8b9d] focus:border-[#7ab0ea] focus:ring-4 focus:ring-[#e8f2fd]"
              />
              {query && (
                <button
                  type="button"
                  onClick={() => navigate({ q: "" }, 1)}
                  className="absolute end-2 top-1/2 -translate-y-1/2 cursor-pointer rounded-md p-1.5 text-[#7a8a9c] hover:bg-[#f2f7fc] hover:text-[#191c1d]"
                  aria-label="پاک کردن جست‌وجو"
                >
                  <X className="size-4" />
                </button>
              )}
            </label>
            <button
              type="submit"
              className="h-11 cursor-pointer rounded-xl bg-primary px-5 text-sm font-semibold text-white transition-colors hover:bg-primary-hover"
            >
              جست‌وجو
            </button>
          </form>

          <div className="flex flex-wrap items-center gap-2">
            <FilterChip label="همه" active={period === "all"} onClick={() => { setPeriod("all"); navigate({ period: "all" }, 1); }} />
            <FilterChip label="امروز" active={period === "today"} onClick={() => { setPeriod("today"); navigate({ period: "today" }, 1); }} />
            <label className="mr-1 text-xs text-muted" htmlFor="sort">مرتب‌سازی:</label>
            <select
              id="sort"
              value={sort}
              onChange={(e) => {
                const next = e.target.value as DashboardFilters["sort"];
                setSort(next);
                navigate({ sort: next }, 1);
              }}
              className="h-9 cursor-pointer rounded-lg border border-[#d9e5f2] bg-white px-3 text-xs text-[#31475f] outline-none focus:border-[#7ab0ea] focus:ring-4 focus:ring-[#e8f2fd]"
            >
              {(Object.keys(sortLabels) as Array<DashboardFilters["sort"]>).map((key) => (
                <option key={key} value={key}>{sortLabels[key]}</option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-4 flex items-center justify-between gap-3 border-t border-[#edf2f7] pt-4 text-xs text-muted">
          <p>
            {matching === total
              ? `${faNum(total)} فایل`
              : `${faNum(matching)} نتیجه از ${faNum(total)} فایل`}
          </p>
          {pending && <p className="text-primary">در حال به‌روزرسانی...</p>}
        </div>
      </div>

      {error && <p className="rounded-xl border border-[#f1d7da] bg-[#fff7f7] px-4 py-3 text-sm text-[#a32b32]">{error}</p>}

      <div className="overflow-hidden rounded-[20px] border border-[#dfe8f2] bg-white shadow-[0_8px_24px_#18345a0a]">
        <div className="overflow-x-auto">
          <table className="min-w-full border-collapse text-sm">
            <thead>
              <tr className="border-b border-[#e5edf5] bg-[#f7faff] text-right text-[11px] font-semibold tracking-[0.02em] text-[#5a6d83]">
                <th className="px-4 py-4 font-semibold">ردیف</th>
                <th className="px-4 py-4 font-semibold">نام و نام خانوادگی</th>
                <th className="px-4 py-4 font-semibold">شماره همراه</th>
                <th className="px-4 py-4 font-semibold">فایل</th>
                <th className="px-4 py-4 font-semibold">حجم</th>
                <th className="px-4 py-4 font-semibold">تاریخ</th>
                <th className="px-4 py-4 font-semibold">انقضا</th>
                <th className="px-4 py-4 font-semibold">عملیات</th>
              </tr>
            </thead>
            <tbody>
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="px-6 py-16 text-center">
                    <div className="mx-auto flex max-w-sm flex-col items-center">
                      <span className="grid size-14 place-items-center rounded-2xl bg-[#eef5fd] text-primary">
                        <FileText className="size-7" aria-hidden="true" />
                      </span>
                      <p className="mt-4 text-sm font-semibold text-[#24384d]">فایلی برای نمایش وجود ندارد</p>
                      <p className="mt-2 text-xs leading-6 text-muted">پس از دریافت فایل‌های جدید، اینجا نمایش داده می‌شوند.</p>
                    </div>
                  </td>
                </tr>
              ) : (
                rows.map((row, index) => {
                  const ext = extensionOf(row.originalName);
                  return (
                    <tr key={row.id} className="border-b border-[#edf2f7] align-top transition-colors last:border-b-0 hover:bg-[#f8fbff]">
                      <td className="px-4 py-4 tabular text-muted">{faNum((page - 1) * PAGE_SIZE + index + 1)}</td>
                      <td className="px-4 py-4">
                        <div className="font-semibold text-[#1d2f43]">{row.firstName} {row.lastName}</div>
                      </td>
                      <td className="px-4 py-4 tabular text-[#41556b]" dir="ltr">
                        <span className="inline-block">{faDigits(row.phone)}</span>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex min-w-[220px] items-center gap-3">
                          <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-[#eef5fd] text-primary">
                            <FileText className="size-4" aria-hidden="true" />
                          </span>
                          <div className="min-w-0">
                            <div className="max-w-[320px] truncate text-[#1d2f43]" dir="auto" title={row.originalName}>
                              {row.originalName}
                            </div>
                            {ext && <div className="mt-1 text-[10px] uppercase tracking-wide text-[#7a8b9d]">{ext}</div>}
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-4 tabular text-[#41556b]">{formatSize(row.sizeBytes)}</td>
                      <td className="px-4 py-4 text-[#41556b]">
                        <div>{formatDate(row.createdAt)}</div>
                        <div className="mt-1 text-xs text-[#7a8b9d]">{formatTime(row.createdAt)}</div>
                      </td>
                      <td className="px-4 py-4">
                        <select
                          value={retentionValue(row)}
                          onChange={(event) => changeRetention(row, event.currentTarget.value)}
                          disabled={retiringId === row.id}
                          title={expiryHint(row)}
                          aria-label={`انقضای ${row.originalName}`}
                          className="h-9 cursor-pointer rounded-lg border border-[#d9e5f2] bg-white px-2 text-xs text-[#31475f] outline-none focus:border-[#7ab0ea] focus:ring-4 focus:ring-[#e8f2fd] disabled:opacity-60"
                        >
                          <option value="default">{defaultLabel}</option>
                          <option value="1">{faNum(1)} روز</option>
                          <option value="3">{faNum(3)} روز</option>
                          <option value="7">{faNum(7)} روز</option>
                          <option value="never">همیشه ماندگار</option>
                        </select>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <a
                            href={`/api/files/${row.id}`}
                            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#cfe0f3] bg-white px-3 text-xs font-medium text-primary transition-colors hover:bg-primary hover:text-white"
                          >
                            <ArrowDownToLine className="size-3.5" aria-hidden="true" />
                            دانلود
                          </a>
                          <button
                            type="button"
                            onClick={() => copyShare(row)}
                            title="کپی لینک دانلود برای ارسال به دیگران"
                            aria-label={copiedId === row.id ? "لینک دانلود کپی شد" : "کپی لینک دانلود"}
                            className={`inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border px-3 text-xs font-medium transition-colors ${
                              copiedId === row.id
                                ? "border-[#bfe3cd] bg-[#eefaf3] text-[#1d7a4d]"
                                : "border-[#d9e5f2] bg-white text-[#31475f] hover:border-[#b9d2ec] hover:bg-[#f7fbff]"
                            }`}
                          >
                            {copiedId === row.id
                              ? <Check className="size-3.5" aria-hidden="true" />
                              : <Link2 className="size-3.5" aria-hidden="true" />}
                            {copiedId === row.id ? "کپی شد" : "کپی لینک"}
                          </button>
                          <button
                            type="button"
                            disabled={busyId === row.id}
                            onClick={() => remove(row.id)}
                            className="inline-flex h-9 cursor-pointer items-center gap-2 rounded-lg border border-[#efd4d7] bg-white px-3 text-xs font-medium text-[#b23a42] transition-colors hover:bg-[#b23a42] hover:text-white disabled:opacity-50"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                            حذف
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {pageCount > 1 && (
        <div className="flex items-center justify-center gap-2">
          <button
            type="button"
            disabled={page <= 1 || pending}
            onClick={() => navigate({}, page - 1)}
            className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-[#d9e5f2] bg-white px-3 text-xs text-[#31475f] disabled:opacity-40"
          >
            <ChevronRight className="size-4" aria-hidden="true" />
            قبلی
          </button>
          <span className="px-2 text-xs text-muted">صفحه {faNum(page)} از {faNum(pageCount)}</span>
          <button
            type="button"
            disabled={page >= pageCount || pending}
            onClick={() => navigate({}, page + 1)}
            className="inline-flex h-9 cursor-pointer items-center gap-1 rounded-lg border border-[#d9e5f2] bg-white px-3 text-xs text-[#31475f] disabled:opacity-40"
          >
            بعدی
            <ChevronLeft className="size-4" aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}
