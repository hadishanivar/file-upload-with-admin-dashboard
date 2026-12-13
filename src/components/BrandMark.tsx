import Image from "next/image";

export default function BrandMark({ light = false }: { light?: boolean }) {
  return (
    <span className="inline-flex shrink-0 items-center gap-2.5 whitespace-nowrap">
      <Image
        src="/images/nikan-logo.svg"
        alt=""
        width={38}
        height={38}
        unoptimized
        className={light ? "rounded-[10px] bg-white p-1" : "object-contain"}
      />
      <span className={`pt-0.5 text-[1.31rem] leading-tight font-extrabold sm:text-[1.4rem] ${light ? "text-white" : "text-primary"}`}>نیکان حساب</span>
    </span>
  );
}
