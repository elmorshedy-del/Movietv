import { useState } from "react";
import { artworkUrl } from "@/lib/artwork";
import { cn } from "@/lib/utils";

/** Programme artwork that quietly disappears if its server doesn't answer. */
export default function Artwork({
  image,
  sizes,
  className,
  first = false,
  onReady,
  onFail,
}: {
  image: string;
  /** How wide it is shown, as in <img sizes>. */
  sizes: string;
  className?: string;
  /** The picture the page is waiting for, so it goes ahead of the others. */
  first?: boolean;
  onReady?: () => void;
  onFail?: () => void;
}) {
  const [loaded, setLoaded] = useState(false);
  return (
    <img
      src={artworkUrl(image, 640)}
      srcSet={[480, 640, 960, 1280].map((width) => `${artworkUrl(image, width)} ${width}w`).join(", ")}
      sizes={sizes}
      alt=""
      loading={first ? "eager" : "lazy"}
      // React 18 only passes this on when it is written in lower case.
      {...(first ? { fetchpriority: "high" } : {})}
      decoding="async"
      referrerPolicy="no-referrer"
      onLoad={() => {
        setLoaded(true);
        onReady?.();
      }}
      onError={onFail}
      className={cn("object-cover transition-opacity duration-500", className, !loaded && "opacity-0")}
    />
  );
}
