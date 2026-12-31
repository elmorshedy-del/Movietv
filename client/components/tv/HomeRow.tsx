import type { TvHomeRow } from "@shared/tv";
import Shelf from "@/components/Shelf";
import ChannelCard from "./ChannelCard";

export default function HomeRow({ row }: { row: TvHomeRow }) {
  if (!row.items.length) return null;
  return (
    <Shelf
      title={row.title}
      to={row.to}
      count={row.items.length}
      className="mx-auto w-full max-w-[1280px] pt-10"
    >
      {row.items.map((channel) => (
        <ChannelCard key={channel.id} channel={channel} />
      ))}
    </Shelf>
  );
}
