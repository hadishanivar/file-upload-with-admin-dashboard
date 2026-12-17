import BrandMark from "@/components/BrandMark";
import DashboardTable from "@/components/DashboardTable";
import LogoutButton from "@/components/LogoutButton";
import RetentionSelect from "@/components/RetentionSelect";
import { listUploads } from "@/lib/upload-index";
import { cleanupExpiredUploads, getRetentionDays } from "@/lib/retention";
import { isAdminAuthenticated } from "@/lib/auth";
import { PAGE_SIZE, parseFilters } from "@/lib/dashboard";
import { archiveTimeZone, asciiDigits, faNum } from "@/lib/format";
import { siteUrl } from "@/lib/site-url";
import { FolderOpen, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { headers } from "next/headers";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "پنل مدیریت | نیکان حساب",
  robots: { index: false, follow: false },
};

const dateKey = (value: Date) => new Intl.DateTimeFormat("en-CA", { timeZone: archiveTimeZone, year: "numeric", month: "2-digit", day: "2-digit" }).format(value);

/** Absolute origin used to build shareable download links (empty ⇒ the admin's own origin). */
async function resolveShareOrigin(): Promise<string> {
  if (siteUrl) return siteUrl.origin;
  const requestHeaders = await headers();
  const host = (requestHeaders.get("x-forwarded-host") ?? requestHeaders.get("host") ?? "").split(",")[0].trim();
  const proto = (requestHeaders.get("x-forwarded-proto") ?? "").split(",")[0].trim();
  return host && proto ? `${proto}://${host}` : "";
}

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  if (!(await isAdminAuthenticated())) redirect("/login");

  // Enforce the retention setting before rendering the current archive.
  await cleanupExpiredUploads().catch(() => console.warn("[dashboard] Retention cleanup skipped."));
  const retentionDays = await getRetentionDays();

  const { filters, page: requestedPage } = parseFilters(await searchParams);
  const query = asciiDigits(filters.q).replace(/[يى]/g, "ی").replace(/ك/g, "ک").toLocaleLowerCase("fa-IR");
  const allRecords = await listUploads();
  const total = allRecords.length;
  const today = dateKey(new Date());
  const filtered = allRecords.filter((record) => {
    const haystack = asciiDigits(`${record.firstName} ${record.lastName} ${record.phone} ${record.originalName} ${record.id}`)
      .replace(/[يى]/g, "ی").replace(/ك/g, "ک").toLocaleLowerCase("fa-IR");
    return (!query || haystack.includes(query))
      && (filters.period !== "today" || dateKey(new Date(record.createdAt)) === today);
  });
  const matching = filtered.length;
  const pageCount = Math.max(1, Math.ceil(matching / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);
  const sorters = {
    newest: (a: typeof allRecords[number], b: typeof allRecords[number]) => b.createdAt.localeCompare(a.createdAt) || b.id - a.id,
    oldest: (a: typeof allRecords[number], b: typeof allRecords[number]) => a.createdAt.localeCompare(b.createdAt) || a.id - b.id,
    largest: (a: typeof allRecords[number], b: typeof allRecords[number]) => b.sizeBytes - a.sizeBytes || b.id - a.id,
    smallest: (a: typeof allRecords[number], b: typeof allRecords[number]) => a.sizeBytes - b.sizeBytes || b.id - a.id,
  };
  const rows = filtered.sort(sorters[filters.sort])
    .slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE)
    .map((row) => ({ ...row, createdAt: row.createdAt, sharePath: `/api/share/${row.shareToken}` }));
  const shareOrigin = await resolveShareOrigin();

  return (
    <main className="min-h-screen bg-[#f5f8fc] text-[#191c1d]">
      <header className="border-b border-[#e2eaf3] bg-white/95">
        <div className="mx-auto flex min-h-[72px] max-w-[1280px] items-center justify-between gap-4 px-4 sm:px-7 lg:px-10">
          <div className="flex items-center gap-4">
            <BrandMark />
            <span className="hidden border-s border-[#dce6f2] ps-4 text-xs font-medium text-muted sm:inline">پنل مدیریت</span>
          </div>
          <div className="flex items-center gap-3">
            <span className="hidden items-center gap-2 rounded-full border border-[#dbe8f6] bg-[#f7fbff] px-3 py-1.5 text-[11px] font-medium text-primary sm:inline-flex">
              <ShieldCheck className="size-3.5" aria-hidden="true" />
              دسترسی مدیر
            </span>
            <LogoutButton />
          </div>
        </div>
      </header>

      <div className="border-b border-[#e6edf3] bg-white">
        <div className="mx-auto max-w-[1280px] px-4 py-8 sm:px-7 lg:px-10 lg:py-10">
          <p className="inline-flex items-center gap-2 rounded-full border border-[#dfebf7] bg-[#f7fbff] px-3 py-1.5 text-[11px] font-semibold text-primary">
            <FolderOpen className="size-3.5" aria-hidden="true" />
            سامانهٔ دریافت و بایگانی فایل نیکان حساب
          </p>
          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
            <div>
              <h1 className="text-[clamp(1.8rem,4vw,3rem)] font-extrabold tracking-[-0.02em] text-[#191c1d]">
                فایل‌های دریافت‌شده
              </h1>
              <p className="mt-2 text-sm leading-7 text-muted">
                فایل‌های ارسال‌شده توسط کاربران را مشاهده، جست‌وجو و دانلود کنید و برای هر فایل لینک دانلود مشترک بگیرید.
              </p>
            </div>
            <div className="flex flex-col items-start gap-2 sm:items-end">
              <div className="flex flex-wrap items-center gap-3">
                <div className="rounded-2xl border border-[#dbe8f6] bg-[#f7fbff] px-4 py-3 text-sm">
                  <span className="text-muted">تعداد فایل‌ها: </span>
                  <span className="font-bold tabular text-primary">{faNum(total)}</span>
                </div>
                <RetentionSelect value={retentionDays} />
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-[1280px] px-4 py-6 sm:px-7 lg:px-10 lg:py-8">
        <DashboardTable
          rows={rows}
          filters={filters}
          total={total}
          matching={matching}
          page={page}
          pageCount={pageCount}
          shareOrigin={shareOrigin}
          defaultRetention={retentionDays}
        />
      </div>
    </main>
  );
}
