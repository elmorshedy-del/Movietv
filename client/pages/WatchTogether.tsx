import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import MessageCard from "@/components/watch/MessageCard";
import Room from "@/components/watch/Room";
import { watchApi } from "@/watch/api";

export default function WatchTogether() {
  const info = useQuery({
    queryKey: ["watch", "info"],
    queryFn: watchApi.info,
    gcTime: 0,
  });
  const [opened, setOpened] = useState(0);

  if (info.isPending) {
    return <div className="min-h-[72vh]" aria-busy="true" />;
  }
  if (info.isError) {
    return (
      <MessageCard
        title="The movies didn't load"
        action="Try again"
        onAction={() => void info.refetch()}
      >
        {info.error.message}
      </MessageCard>
    );
  }
  return (
    <Room
      key={opened}
      hasStorage={info.data.hasStorage}
      hasCatalog={info.data.hasCatalog}
      onReopen={() => setOpened((times) => times + 1)}
    />
  );
}
