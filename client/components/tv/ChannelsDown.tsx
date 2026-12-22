import { Link } from "react-router-dom";
import { RoseButton } from "@/components/watch/ui";

/** Shown wherever the channel list itself can't be reached. */
export default function ChannelsDown({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="status" className="rounded-2xl border border-white/[0.07] bg-[#1a1113] p-6 sm:p-7">
      <p className="text-lg font-semibold text-white">The channels aren't loading right now.</p>
      <p className="mt-1.5 max-w-lg text-[15px] leading-6 text-white/65">
        Try again in a few minutes. Until then,{" "}
        <Link to="/watch-together" className="text-[#f0a0aa] underline underline-offset-4 hover:text-white">
          we can watch a movie together
        </Link>
        .
      </p>
      <RoseButton className="mt-5" onClick={onRetry}>
        Try again
      </RoseButton>
    </div>
  );
}
