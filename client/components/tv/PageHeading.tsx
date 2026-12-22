import type { ReactNode } from "react";

export default function PageHeading({ children }: { children: ReactNode }) {
  return <h1 className="pb-5 pt-9 font-display text-[29px] leading-tight text-white sm:text-[38px]">{children}</h1>;
}
