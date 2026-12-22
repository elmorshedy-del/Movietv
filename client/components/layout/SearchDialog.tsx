import { useState } from "react";
import { Search, Tv } from "lucide-react";
import { useNavigate } from "react-router-dom";
import ChannelLogo, { useChannelLogo } from "@/components/tv/ChannelLogo";
import ChannelsDown from "@/components/tv/ChannelsDown";
import { useGuide } from "@/components/tv/GuideProvider";
import { TextField } from "@/components/watch/ui";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { useSection } from "@/lib/tv-api";
import type { TvChannelSummary } from "@shared/tv";

export default function SearchDialog({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger aria-label="Search" className={className}>
        <Search strokeWidth={1.8} />
      </DialogTrigger>
      <DialogContent className="top-4 flex max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-xl translate-y-0 flex-col gap-0 overflow-hidden rounded-2xl border-white/10 bg-[#140e0f] p-0 sm:top-[10vh] sm:max-h-[75vh]">
        <SearchPanel onDone={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  );
}

function SearchPanel({ onDone }: { onDone: () => void }) {
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const all = useSection("all");
  const { onNow } = useGuide();

  const needle = simplify(query);
  const matches = (all.data?.channels ?? []).filter((channel) =>
    [channel.label, onNow(channel.id)?.programme.title ?? ""].some((text) => simplify(text).includes(needle)),
  );

  const open = (channelId: string) => {
    onDone();
    navigate(`/watch/${encodeURIComponent(channelId)}`);
  };

  return (
    <>
      <form
        className="border-b border-white/[0.07] p-4 pr-12"
        onSubmit={(event) => {
          event.preventDefault();
          if (needle && matches[0]) open(matches[0].id);
        }}
      >
        <DialogTitle className="sr-only">Search</DialogTitle>
        <DialogDescription className="sr-only">Find a channel by its name or by what it's playing.</DialogDescription>
        <TextField
          autoFocus
          enterKeyHint="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Channel or show"
          aria-label="Channel or show"
        />
      </form>
      <div className="min-h-0 overflow-y-auto p-2">
        {all.isError ? (
          <ChannelsDown onRetry={() => void all.refetch()} />
        ) : all.isPending ? (
          <p className="p-4 text-[15px] text-white/60">Loading channels…</p>
        ) : matches.length ? (
          <ul>
            {matches.map((channel) => (
              <li key={channel.id}>
                <SearchResult channel={channel} title={onNow(channel.id)?.programme.title} onOpen={open} />
              </li>
            ))}
          </ul>
        ) : (
          <p className="p-4 text-[15px] text-white/60">Nothing matches "{query.trim()}".</p>
        )}
      </div>
    </>
  );
}

function SearchResult({
  channel,
  title,
  onOpen,
}: {
  channel: TvChannelSummary;
  title?: string;
  onOpen: (channelId: string) => void;
}) {
  const logo = useChannelLogo(channel);
  return (
    <button
      type="button"
      onClick={() => onOpen(channel.id)}
      className="flex w-full items-center gap-4 rounded-xl p-2 text-left transition-colors hover:bg-white/[0.06] focus-visible:bg-white/[0.06] focus-visible:outline-none"
    >
      <span className="flex h-12 w-[76px] shrink-0 items-center justify-center overflow-hidden rounded-lg bg-[#241719] px-2">
        {logo.src ? (
          <ChannelLogo channel={channel} logo={logo} className="max-h-[28px] max-w-full" />
        ) : (
          <Tv className="h-5 w-5 text-white/35" aria-hidden="true" />
        )}
      </span>
      <span className="min-w-0">
        <span className="block truncate text-[15px] font-semibold text-white">{channel.label}</span>
        {title ? <span className="block truncate text-[13px] text-white/60">{title}</span> : null}
      </span>
    </button>
  );
}

/** "Rotana Classic", "rotana-classic" and "Beyoncé" / "beyonce" should all find each other. */
function simplify(text: string) {
  return text
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}]+/gu, "");
}
