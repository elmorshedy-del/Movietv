import { createContext, useContext, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "react-router-dom";
import type { TvGuideResponse } from "@shared/tv";
import { onNowAt, type OnNow } from "@/lib/guide";
import { fetchGuide } from "@/lib/tv-api";

interface Guide {
  channels: TvGuideResponse["channels"];
  /** Still fetching for the first time: too early to say a channel has no schedule. */
  isLoading: boolean;
  at: number;
}

const GuideContext = createContext<Guide>({ channels: {}, isLoading: true, at: 0 });

/** One shared copy of "what's on now", so many cards don't each ask the server. */
export function GuideProvider({ children }: { children: ReactNode }) {
  const inMovieRoom = useLocation().pathname.startsWith("/watch-together");
  const guide = useQuery({
    queryKey: ["tv", "now"],
    queryFn: ({ signal }) => fetchGuide(signal),
    enabled: !inMovieRoom,
    retry: false,
    refetchInterval: (query) => (query.state.data?.ready === false ? 4_000 : 60_000),
  });

  return (
    <GuideContext.Provider
      value={{
        channels: guide.data?.channels ?? {},
        isLoading: guide.isPending || guide.data?.ready === false,
        // The refresh each minute is also what moves the progress bars.
        at: guide.dataUpdatedAt,
      }}
    >
      {children}
    </GuideContext.Provider>
  );
}

export function useGuide() {
  const { channels, isLoading, at } = useContext(GuideContext);
  return {
    isLoading,
    at,
    onNow: (channelId: string): OnNow | null => onNowAt(channels[channelId], at),
  };
}
