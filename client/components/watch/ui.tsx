import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function RoseButton({
  className,
  quiet = false,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { quiet?: boolean }) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full px-5 whitespace-nowrap text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f47f8c] focus-visible:ring-offset-2 focus-visible:ring-offset-[#100b0c] disabled:opacity-50",
        quiet
          ? "border border-white/12 bg-white/[0.05] text-white/85 hover:bg-white/[0.1]"
          : "bg-[#e8707f] text-[#1c0a0d] hover:bg-[#f28793]",
        className,
      )}
      {...props}
    />
  );
}

export function TextField({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      // 16px text: anything smaller makes iPhones zoom the page on focus.
      className={cn(
        "h-11 w-full rounded-xl border border-white/12 bg-black/30 px-4 text-base text-white placeholder:text-white/40 focus-visible:border-[#f47f8c] focus-visible:outline-none",
        className,
      )}
      {...props}
    />
  );
}

export function RoundButton({
  label,
  active = false,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  label: string;
  active?: boolean;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        "grid h-10 w-10 shrink-0 place-items-center rounded-full text-white/90 transition-colors hover:bg-white/15 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#f47f8c] disabled:opacity-40 [&_svg]:h-5 [&_svg]:w-5",
        active && "bg-[#e8707f] text-[#1c0a0d] hover:bg-[#f28793]",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
}
