import BrandMark from "@/components/BrandMark";
import DashboardTable from "@/components/DashboardTable";
import LogoutButton from "@/components/LogoutButton";
import { db } from "@/db";
import { uploads } from "@/db/schema";
import { isAdminAuthenticated } from "@/lib/auth";
import { PAGE_SIZE, parseFilters } from "@/lib/dashboard";
import { archiveTimeZone, asciiDigits, faNum } from "@/lib/format";
import { and, asc, count, desc, ilike, sql } from "drizzle-orm";
import { FolderOpen, ShieldCheck } from "lucide-react";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "پنل مدیریت | نیکان حساب",
  robots: { index: false, follow: false },
};

const isToday = sql<boolean>`(${uploads.createdAt} AT TIME ZONE ${archiveTimeZone})::date = (CURRENT_TIMESTAMP AT TIME ZONE ${archiveTimeZone})::date`;

export default async function DashboardPage({ searchParams }: PageProps<"/dashboard">) {
  if (!(await isAdminAuthenticated())) redirect("/login");

  const { filters, page: requestedPage } = parseFilters(await searchParams);
  const query = asciiDigits(filters.q).replace(/[يى]/g, "ی").replace(/ك/g, "ک");
  const searchText = sql<string>`translate(concat_ws(' ', ${uploads.firstName}, ${uploads.lastName}, ${uploads.phone}, ${uploads.originalName}, ${uploads.id}::text), '۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩يىك', '01234567890123456789ییک')`;
  const where = and(
    query ? ilike(searchText, `%${query.replace(/[\\%_]/g, "\\$&")}%`) : undefined,
    filters.period === "today" ? isToday : undefined,
  );

  const [[allFiles], matches] = await Promise.all([
    db.select({ total: count() }).from(uploads),
    where ? db.select({ total: count() }).from(uploads).where(where) : null,
  ]);
  const total = allFiles?.total ?? 0;
  const matching = matches?.[0]?.total ?? total;
  const pageCount = Math.max(1, Math.ceil(matching / PAGE_SIZE));
  const page = Math.min(requestedPage, pageCount);
  const order = {
    newest: [desc(uploads.createdAt), desc(uploads.id)],
    oldest: [asc(uploads.createdAt), asc(uploads.id)],
    largest: [desc(uploads.sizeBytes), desc(uploads.id)],
    smallest: [asc(uploads.sizeBytes), desc(uploads.id)],
  } as const;

  const records = matching
    ? await db
        .select({
          id: uploads.id,
          firstName: uploads.firstName,
          lastName: uploads.lastName,
          phone: uploads.phone,
          originalName: uploads.originalName,
          mimeType: uploads.mimeType,
          sizeBytes: uploads.sizeBytes,
          createdAt: uploads.createdAt,
        })
        .from(uploads)
        .where(where)
        .orderBy(...order[filters.sort])
        .limit(PAGE_SIZE)
        .offset((page - 1) * PAGE_SIZE)
    : [];

  const rows = records.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() }));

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
                فایل‌های ارسال‌شده توسط کاربران را مشاهده، جست‌وجو و دانلود کنید.
              </p>
            </div>
            <div className="rounded-2xl border border-[#dbe8f6] bg-[#f7fbff] px-4 py-3 text-sm">
              <span className="text-muted">تعداد فایل‌ها: </span>
              <span className="font-bold tabular text-primary">{faNum(total)}</span>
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
        />
      </div>
    </main>
  );
}
