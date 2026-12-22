import { useParams } from "react-router-dom";
import ChannelGrid, { ChannelGridLoading } from "@/components/tv/ChannelGrid";
import ChannelsDown from "@/components/tv/ChannelsDown";
import PageHeading from "@/components/tv/PageHeading";
import { SECTIONS } from "@/lib/sections";
import { useSection } from "@/lib/tv-api";

export default function Browse() {
  const { sectionId = "all" } = useParams();
  const section = useSection(sectionId);
  const title = section.data?.title ?? SECTIONS.find(({ id }) => id === sectionId)?.label ?? "Channels";

  return (
    <div className="mx-auto w-full max-w-[1223px] px-5 pb-16 sm:px-7">
      <PageHeading>{title}</PageHeading>
      {section.isPending ? (
        <ChannelGridLoading />
      ) : section.isError ? (
        <ChannelsDown onRetry={() => void section.refetch()} />
      ) : section.data.channels.length ? (
        <ChannelGrid channels={section.data.channels} />
      ) : (
        <p className="text-[15px] text-white/65">Nothing here is on right now.</p>
      )}
    </div>
  );
}
