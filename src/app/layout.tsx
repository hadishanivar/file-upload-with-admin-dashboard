import type { Metadata } from "next";
import { siteUrl } from "@/lib/site-url";
import "./globals.css";

const title = "ارسال فایل پشتیبان هلو | نیکان حساب";
const description = "ارسال امن فایل پشتیبان نرم‌افزار هلو برای بررسی و عارضه‌یابی توسط تیم نیکان حساب.";

export const metadata: Metadata = {
  title,
  description,
  ...(siteUrl ? {
    metadataBase: siteUrl,
    alternates: { canonical: "/" },
    openGraph: { type: "website", locale: "fa_IR", url: "/", title, description, siteName: "نیکان حساب" },
  } : {}),
  icons: { icon: "/images/nikan-logo.svg", shortcut: "/images/nikan-logo.svg" },
  robots: { index: true, follow: true },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen bg-canvas antialiased">{children}</body>
    </html>
  );
}
