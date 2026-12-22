import { useState } from "react";
import { artworkUrl } from "@/lib/artwork";
import { cn } from "@/lib/utils";

/** Programme artwork that quietly disappears if its server doesn't answer. */
export default function Artwork({
  image,
  sizes,
  className,
  onFail,
}: {
  image: string;
  /** How wide it is shown, as in <img sizes>. */
  sizes: string;
  className?: string;
  onFail?: () => void;
}) {
  const [loaded, setLoaded] = useState(false);
  return (
    <img
      src={artworkUrl(image, 640)}
      srcSet={[480, 640, 960, 1280].map((width) => `${artworkUrl(image, width)} ${width}w`).join(", ")}
      sizes={sizes}
      alt=""
      loading="lazy"
      decoding="async"
      referrerPolicy="no-referrer"
      onLoad={() => setLoaded(true)}
      onError={onFail}
      className={cn("object-cover transition-opacity duration-500", !loaded && "opacity-0", className)}
    />
  );
}
