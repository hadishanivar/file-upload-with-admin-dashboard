"use client";

import { LogOut } from "lucide-react";
import { useRouter } from "next/navigation";
import { useState } from "react";

export default function LogoutButton({ className = "" }: { className?: string }) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);

  async function logout() {
    setBusy(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
    } finally {
      router.replace("/login");
      router.refresh();
      setBusy(false);
    }
  }

  return (
    <button
      type="button"
      onClick={logout}
      disabled={busy}
      className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-xl border border-[#d9e5f2] bg-white px-4 text-sm font-medium text-[#3f5670] transition-colors hover:border-[#efcfd2] hover:bg-[#fff7f7] hover:text-[#b23a42] disabled:opacity-50 ${className}`}
    >
      <LogOut className="size-4" aria-hidden="true" />
      {busy ? "در حال خروج..." : "خروج"}
    </button>
  );
}
