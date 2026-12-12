import BrandMark from "@/components/BrandMark";
import LoginForm from "@/components/LoginForm";
import { isAdminAuthenticated } from "@/lib/auth";
import type { Metadata } from "next";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "ورود مدیریت | نیکان حساب",
  robots: { index: false, follow: false },
};

export default async function LoginPage() {
  if (await isAdminAuthenticated()) redirect("/dashboard");

  return (
    <main className="brand-wash flex min-h-screen items-center justify-center px-4 py-12">
      <div className="w-full max-w-[440px]">
        <div className="mb-8 flex justify-center">
          <BrandMark />
        </div>
        <LoginForm />
        <p className="mt-6 text-center text-[11px] leading-6 text-muted">
          این بخش فقط برای مدیریت نیکان حساب است.
        </p>
      </div>
    </main>
  );
}
