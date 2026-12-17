export const PAGE_SIZE = 10;

export const sortLabels = {
  newest: "تازه‌ترین",
  oldest: "قدیمی‌ترین",
  largest: "بیشترین حجم",
  smallest: "کمترین حجم",
} as const;

export type DashboardFilters = {
  q: string;
  sort: keyof typeof sortLabels;
  period: "all" | "today";
};

/** Per-file expiry: `undefined` inherits the global setting, `null` is forever. */
export type FileRetention = 1 | 3 | 7 | null;

export type UploadItem = {
  id: number;
  firstName: string;
  lastName: string;
  phone: string;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  createdAt: string;
  /** Site-relative path of the shareable download link. */
  sharePath: string;
  retentionDays?: FileRetention;
};

export function parseFilters(params: Record<string, string | string[] | undefined>) {
  const one = (key: string) => {
    const value = params[key];
    return (Array.isArray(value) ? value[0] : value) ?? "";
  };
  const sort = one("sort");
  const pg = one("page");
  const page = /^\d{1,10}$/.test(pg) ? Math.max(1, Number(pg)) : 1;
  const filters: DashboardFilters = {
    q: one("q").replace(/\0/g, "").trim().slice(0, 120),
    sort: Object.hasOwn(sortLabels, sort) ? (sort as DashboardFilters["sort"]) : "newest",
    period: one("period") === "today" ? "today" : "all",
  };
  return { filters, page };
}

export function dashboardHref(filters: DashboardFilters, page = 1) {
  const params = new URLSearchParams();
  if (filters.q.trim()) params.set("q", filters.q.trim());
  if (filters.sort !== "newest") params.set("sort", filters.sort);
  if (filters.period !== "all") params.set("period", filters.period);
  if (page > 1) params.set("page", String(page));
  return params.size ? `/dashboard?${params}` : "/dashboard";
}
