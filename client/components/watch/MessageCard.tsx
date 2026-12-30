import type { ReactNode } from "react";
import { Heart } from "lucide-react";
import { RoseButton } from "./ui";

/** Fills the page when there is nothing to watch here, with one way on. */
export default function MessageCard({
  title,
  action,
  onAction,
  children,
}: {
  title: string;
  action: string;
  onAction: () => void;
  children: ReactNode;
}) {
  return (
    <div className="grid min-h-[72vh] place-items-center bg-[radial-gradient(circle_at_50%_30%,rgba(150,58,72,.24),transparent_55%)] px-5 py-14">
      <div className="w-full max-w-md rounded-3xl border border-white/[0.07] bg-[#140e0f]/90 p-7 text-center shadow-2xl sm:p-9">
        <Heart className="mx-auto h-8 w-8 -rotate-6 text-[#ef6f7d]" strokeWidth={1.6} />
        <h1 className="mt-4 font-display text-[28px] leading-tight text-[#f5e7df]">{title}</h1>
        <p className="mt-3 text-[15px] leading-6 text-white/65">{children}</p>
        <RoseButton className="mt-6" onClick={onAction}>
          {action}
        </RoseButton>
      </div>
    </div>
  );
}
