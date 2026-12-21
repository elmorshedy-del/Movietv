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
  const session = useQuery({
    queryKey: ["watch", "session"],
    queryFn: watchApi.session,
    gcTime: 0,
  });
  const [inside, setInside] = useState<{ name: string; media: MediaElements } | null>(null);
  const mediaRef = useRef<MediaElements | null>(null);

  const release = useCallback(() => {
    if (mediaRef.current) releaseMediaElements(mediaRef.current);
    mediaRef.current = null;
  }, []);
  useEffect(() => release, [release]);

  const { refetch } = session;
  const leave = useCallback(() => {
    setInside(null);
    release();
    void refetch();
  }, [refetch, release]);

  if (inside) {
    return (
      <Room
        name={inside.name}
        media={inside.media}
        hasStorage={session.data?.hasStorage ?? false}
        onLeave={leave}
      />
    );
  }
  if (session.isPending) {
    return <div className="min-h-[72vh]" aria-busy="true" />;
  }
  if (session.isError) {
    return (
      <EntranceCard title="Movie night">
        <p className="mt-4 text-[15px] leading-6 text-white/65">{session.error.message}</p>
        <RoseButton className="mt-6" onClick={() => void refetch()}>
          Try again
        </RoseButton>
      </EntranceCard>
    );
  }
  if (!session.data.hasPasscode) {
    return (
      <EntranceCard title="Almost ready">
        <p className="mt-4 text-[15px] leading-6 text-white/65">
          This room needs a secret code before anyone can come in. Set WATCH_PASSCODE (at least 6
          characters) in the site's settings, then open this page again.
        </p>
      </EntranceCard>
    );
  }
  return (
    <Entrance
      needsCode={!session.data.signedIn}
      onTap={() => {
        release();
        mediaRef.current = createMediaElements();
      }}
      onCancel={release}
      onEnter={(name) => {
        const media = mediaRef.current ?? createMediaElements();
        mediaRef.current = media;
        setInside({ name, media });
      }}
    />
  );
}
