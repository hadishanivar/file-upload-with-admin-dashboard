export const faDigits = (value: string | number): string =>
  String(value).replace(/[0-9]/g, (d) => "۰۱۲۳۴۵۶۷۸۹"[Number(d)]);

export const faNum = (value: number): string => value.toLocaleString("fa-IR");

export const asciiDigits = (value: string): string =>
  value.replace(/[۰-۹٠-٩]/g, (d) => String(d.charCodeAt(0) & 0x0f));

export const archiveTimeZone = "Asia/Tehran";

export function formatSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes < 0) return "—";
  if (bytes < 1024) return `${faNum(bytes)} بایت`;
  const units = ["کیلوبایت", "مگابایت", "گیگابایت", "ترابایت"];
  let value = bytes / 1024;
  let i = 0;
  while (value >= 1024 && i < units.length - 1) {
    value /= 1024;
    i += 1;
  }
  const rounded = value >= 100 ? Math.round(value) : Math.round(value * 10) / 10;
  return `${faNum(rounded)} ${units[i]}`;
}

const dateFormatter = new Intl.DateTimeFormat("fa-IR", {
  calendar: "persian",
  timeZone: archiveTimeZone,
  year: "numeric",
  month: "long",
  day: "numeric",
});

const timeFormatter = new Intl.DateTimeFormat("fa-IR", {
  timeZone: archiveTimeZone,
  hour: "2-digit",
  minute: "2-digit",
});

export function formatDate(iso: string | Date): string {
  return dateFormatter.format(new Date(iso));
}

export function formatTime(iso: string | Date): string {
  return timeFormatter.format(new Date(iso));
}

export function extensionOf(name: string): string {
  const idx = name.lastIndexOf(".");
  if (idx <= 0 || idx === name.length - 1) return "";
  return name.slice(idx + 1).toLowerCase();
}

export const normalizePhone = (raw: string): string =>
  asciiDigits(raw).replace(/[^\d+]/g, "").replace(/^\+?98/, "0").replace(/\D/g, "");

export const isValidPhone = (phone: string): boolean => /^09\d{9}$/.test(phone);
