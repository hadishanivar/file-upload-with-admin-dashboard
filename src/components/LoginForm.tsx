"use client";

import { Eye, EyeOff, Loader2, LockKeyhole } from "lucide-react";
import { useState, type FormEvent } from "react";

type LoginError = { message: string; field?: boolean; openDirect?: boolean };

export default function LoginForm() {
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState<LoginError | null>(null);
  const [loading, setLoading] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;
    const password = new FormData(event.currentTarget).get("password");
    if (typeof password !== "string" || !password) {
      setError({ message: "رمز عبور را وارد کنید.", field: true });
      return;
    }

    setError(null);
    setLoading(true);
    const embedded = window.self !== window.top;
    let navigating = false;
    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        credentials: "same-origin",
        cache: "no-store",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password, embedded }),
      });
      const result = (await response.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
      if (!response.ok || result?.ok !== true) {
        setError({
          message: result?.error || "ورود انجام نشد. دوباره تلاش کنید.",
          field: response.status === 400 || response.status === 401,
          openDirect: embedded && !result,
        });
        return;
      }

      const session = await fetch("/api/auth/session", { credentials: "same-origin", cache: "no-store" });
      const status = (await session.json().catch(() => null)) as { ok?: boolean } | null;
      if (!session.ok || status?.ok !== true) {
        setError(
          session.status === 401
            ? {
                message: "رمز درست است، اما مرورگر نشست ورود را ذخیره نکرد. در تب جدا وارد شوید و مطمئن شوید کوکی‌ها فعال‌اند.",
                openDirect: true,
              }
            : { message: "تأیید نشست انجام نشد. دوباره تلاش کنید.", openDirect: embedded },
        );
        return;
      }

      window.location.replace("/dashboard");
      navigating = true;
    } catch {
      setError({ message: "ارتباط با سرور برقرار نشد. دوباره تلاش کنید.", openDirect: embedded });
    } finally {
      if (!navigating) setLoading(false);
    }
  }

  return (
    <div className="overflow-hidden rounded-[24px] border border-[#dfe8f2] bg-white shadow-[0_18px_45px_#18345a14]">
      <div className="border-b border-[#edf2f7] px-6 py-6 sm:px-7">
        <div className="inline-flex items-center gap-2 rounded-full bg-[#eef5fd] px-3 py-1.5 text-[11px] font-semibold text-primary">
          <LockKeyhole className="size-3.5" aria-hidden="true" />
          دسترسی مدیریت
        </div>
        <h1 className="mt-4 text-[1.7rem] font-extrabold tracking-[-0.02em] text-[#191c1d]">ورود به پنل مدیریت</h1>
        <p className="mt-2 text-sm leading-7 text-muted">برای مشاهده و دانلود فایل‌های دریافتی، رمز عبور را وارد کنید.</p>
      </div>

      <form method="post" action="/api/auth/login" onSubmit={submit} className="space-y-5 px-6 py-6 sm:px-7">
        <div>
          <label htmlFor="admin-password" className="mb-1.5 block text-xs font-semibold text-[#33475f]">
            رمز عبور
          </label>
          <div className="relative">
            <input
              id="admin-password"
              name="password"
              type={visible ? "text" : "password"}
              className="form-field h-12 pe-11"
              dir="ltr"
              required
              maxLength={1024}
              autoComplete="current-password"
              autoCapitalize="none"
              spellCheck={false}
              disabled={loading}
              aria-invalid={error?.field === true}
              aria-describedby={error ? "login-error" : undefined}
              onInput={() => {
                if (error) setError(null);
              }}
            />
            <button
              type="button"
              onClick={() => setVisible(!visible)}
              aria-label={visible ? "پنهان کردن رمز عبور" : "نمایش رمز عبور"}
              title={visible ? "پنهان کردن رمز عبور" : "نمایش رمز عبور"}
              className="absolute inset-y-0 right-0 flex w-11 cursor-pointer items-center justify-center text-[#7a8a9c] transition-colors hover:text-primary"
            >
              {visible ? <EyeOff className="size-4" aria-hidden="true" /> : <Eye className="size-4" aria-hidden="true" />}
            </button>
          </div>
        </div>

        {error && (
          <div className="rounded-xl border border-[#f1d7da] bg-[#fff7f7] px-4 py-3 text-sm leading-7 text-[#a32b32]">
            <p id="login-error" role="alert">
              {error.message}
            </p>
            {error.openDirect && (
              <a href="/login" target="_blank" rel="noopener noreferrer" className="mt-2 inline-flex items-center gap-1.5 font-semibold text-primary underline underline-offset-4">
                باز کردن ورود در تب جدا
              </a>
            )}
          </div>
        )}

        <button type="submit" disabled={loading} className="brand-button w-full cursor-pointer">
          {loading && <Loader2 className="size-4 motion-safe:animate-spin" aria-hidden="true" />}
          <span>{loading ? "در حال ورود..." : "ورود"}</span>
        </button>
      </form>
    </div>
  );
}
