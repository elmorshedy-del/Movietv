import { cn } from "@/lib/utils";

export default function ProgressBar({ value, className }: { value: number; className?: string }) {
  return (
    <span className={cn("block h-[3px] overflow-hidden rounded-full bg-white/12", className)} aria-hidden="true">
      <span className="block h-full rounded-full bg-[#ef7f8d]" style={{ width: `${Math.round(value * 100)}%` }} />
    </span>
  );
}
