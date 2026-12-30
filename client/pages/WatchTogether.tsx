import { useCallback, useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import Entrance, { EntranceCard } from "@/components/watch/Entrance";
import Room from "@/components/watch/Room";
import { RoseButton } from "@/components/watch/ui";
import { watchApi } from "@/watch/api";
import {
  createMediaElements,
  releaseMediaElements,
  type MediaElements,
} from "@/watch/media-elements";

export default function WatchTogether() {
  const info = useQuery({
    queryKey: ["watch", "info"],
    queryFn: watchApi.info,
    gcTime: 0,
  });
  const [inside, setInside] = useState<{ name: string; media: MediaElements } | null>(null);
  const mediaRef = useRef<MediaElements | null>(null);

  const release = useCallback(() => {
    if (mediaRef.current) releaseMediaElements(mediaRef.current);
    mediaRef.current = null;
  }, []);
  useEffect(() => release, [release]);

  const leave = useCallback(() => {
    setInside(null);
    release();
  }, [release]);

  if (inside) {
    return (
      <Room
        name={inside.name}
        media={inside.media}
        hasStorage={info.data?.hasStorage ?? false}
        onLeave={leave}
      />
    );
  }
  if (info.isPending) {
    return <div className="min-h-[72vh]" aria-busy="true" />;
  }
  if (info.isError) {
    return (
      <EntranceCard title="Movie night">
        <p className="mt-4 text-[15px] leading-6 text-white/65">{info.error.message}</p>
        <RoseButton className="mt-6" onClick={() => void info.refetch()}>
          Try again
        </RoseButton>
      </EntranceCard>
    );
  }
  return (
    <Entrance
      onTap={() => {
        release();
        mediaRef.current = createMediaElements();
      }}
      onEnter={(name) => {
        const media = mediaRef.current ?? createMediaElements();
        mediaRef.current = media;
        setInside({ name, media });
      }}
    />
  );
}
