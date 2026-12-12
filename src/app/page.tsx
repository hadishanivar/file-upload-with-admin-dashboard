import BrandMark from "@/components/BrandMark";
import UploadForm from "@/components/UploadForm";
import { ArrowDown, ArrowLeft, FolderLock, HardDrive, ShieldCheck } from "lucide-react";
import Link from "next/link";

export default function HomePage() {
  return (
    <div className="min-h-screen">
      <header className="relative z-10 border-b border-[#e6edf5] bg-white/90">
        <div className="mx-auto flex min-h-[72px] max-w-[1280px] items-center px-4 sm:px-7 lg:px-10">
          <Link href="/" aria-label="صفحهٔ ارسال فایل نیکان حساب" className="inline-flex items-center gap-4 rounded-lg">
            <BrandMark />
            <span className="hidden border-s border-stroke ps-4 text-xs font-medium text-muted sm:inline">درگاه ارسال فایل</span>
          </Link>
        </div>
      </header>

      <main className="brand-wash">
        <div className="mx-auto grid max-w-[1280px] items-center gap-9 px-4 pt-11 pb-12 sm:px-7 sm:pt-14 md:pb-16 lg:min-h-[calc(100svh-73px)] lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] lg:gap-12 lg:px-10 lg:py-[3.5rem] xl:gap-[4.75rem]">
          <section aria-labelledby="home-title" className="mx-auto w-full max-w-[570px] lg:max-w-none">
            <p className="inline-flex items-center gap-2 rounded-full border border-[#dfebf7] bg-white/80 px-3.5 py-2 text-[11px] leading-5 font-semibold text-primary shadow-[0_2px_4px_#18345a08] sm:text-[13px]">
              <span className="size-2 shrink-0 rounded-full bg-primary" aria-hidden="true" />
              سامانهٔ دریافت و بایگانی فایل نیکان حساب
            </p>
            <h1 id="home-title" className="mt-6 text-[clamp(2.05rem,4.45vw,3.95rem)] leading-[1.35] font-extrabold tracking-[-0.025em] sm:mt-7">
              عارضه‌یابی و آنالیز<br />
              <span className="relative inline-block pb-3 text-primary after:absolute after:inset-x-0 after:bottom-0 after:h-1 after:rounded-full after:bg-[linear-gradient(270deg,#0059bb_0%,#0070ea_64%,#dce9f6_64%,#dce9f6_100%)]">دیتای هلوی شما</span>
            </h1>
            <p className="mt-5 max-w-[29rem] text-[15px] leading-[2.05] text-muted sm:mt-6 sm:text-[17px]">
              فایل پشتیبان نرم‌افزار هلو را همراه با مشخصات خود برای بررسی به تیم نیکان حساب ارسال کنید.
            </p>
            <a href="#form" className="brand-button mt-6 min-h-[49px] px-5 text-sm shadow-[0_6px_16px_#0059bb26] sm:mt-7">
              شروع بارگذاری <ArrowLeft className="size-[17px]" aria-hidden="true" />
            </a>

            <dl className="mt-7 grid grid-cols-2 gap-3 border-t border-[#dfe8f1] pt-5 sm:mt-9 sm:gap-5 sm:pt-6">
              <div className="flex items-center gap-2.5 sm:gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-[11px] border border-[#dbe8fa] bg-primary-soft text-primary sm:size-11"><HardDrive className="size-[17px] sm:size-5" aria-hidden="true" /></span>
                <div><dt className="text-[11px] font-bold sm:text-sm">بدون محدودیت</dt><dd className="mt-0.5 text-[10px] leading-5 text-muted sm:text-xs">هر حجم و هر نوع فایل</dd></div>
              </div>
              <div className="flex items-center gap-2.5 sm:gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-[11px] border border-[#dbe8fa] bg-primary-soft text-primary sm:size-11"><FolderLock className="size-[17px] sm:size-5" aria-hidden="true" /></span>
                <div><dt className="text-[11px] font-bold sm:text-sm">دسترسی محدود</dt><dd className="mt-0.5 text-[10px] leading-5 text-muted sm:text-xs">فقط مدیریت نیکان حساب</dd></div>
              </div>
            </dl>
          </section>

          <section id="form" tabIndex={-1} aria-labelledby="upload-title" className="relative isolate mx-auto w-full max-w-[570px] scroll-mt-5 overflow-hidden rounded-[26px] border border-white bg-[#134675] p-2.5 shadow-[0_22px_54px_-21px_#173e7275] sm:rounded-[32px] sm:p-4 lg:max-w-none">
            <div className="pointer-events-none absolute inset-0 -z-20 bg-[url('/images/nikan-office.jpg')] bg-cover bg-center" aria-hidden="true" />
            <div className="pointer-events-none absolute inset-0 -z-10 bg-[linear-gradient(130deg,#07325ac4,transparent_77%)]" aria-hidden="true" />
            <div className="flex min-h-[68px] items-center justify-between gap-4 px-3 pt-1 pb-3 text-white sm:min-h-[84px] sm:px-4 sm:pb-4">
              <div className="flex items-center gap-2.5">
                <span className="grid size-9 place-items-center rounded-[11px] border border-white/35 bg-white/13 sm:size-10"><ShieldCheck className="size-[19px]" strokeWidth={1.8} aria-hidden="true" /></span>
                <div>
                  <p className="text-sm font-bold leading-5">درگاه دریافت فایل</p>
                  <p className="mt-0.5 text-[10px] text-[#e2edfc] sm:text-[11px]">نیکان حساب</p>
                </div>
              </div>
              <ArrowDown className="size-[18px] text-[#dcecff]" aria-hidden="true" />
            </div>
            <UploadForm />
          </section>
        </div>
      </main>
    </div>
  );
}
