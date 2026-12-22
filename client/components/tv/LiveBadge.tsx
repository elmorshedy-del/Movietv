export default function LiveBadge() {
  return (
    <span className="inline-flex items-center gap-1.5 rounded-md bg-[#d8324a] px-2 py-1 text-[11px] font-bold uppercase leading-none tracking-[0.06em] text-white">
      <span className="h-1.5 w-1.5 rounded-full bg-white motion-safe:animate-pulse" />
      Live
    </span>
  );
}
