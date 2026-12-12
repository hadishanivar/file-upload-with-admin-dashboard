import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "سامانهٔ دریافت و بایگانی فایل نیکان حساب",
  description: "درگاه نیکان حساب برای ارسال فایل پشتیبان نرم‌افزار هلو؛ عارضه‌یابی و آنالیز دیتای هلوی شما.",
  icons: { icon: "/images/nikan-logo.png" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="fa" dir="rtl">
      <body className="min-h-screen bg-canvas antialiased">{children}</body>
    </html>
  );
}
