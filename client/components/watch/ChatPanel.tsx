import { useEffect, useRef, useState, type FormEvent } from "react";
import { Send } from "lucide-react";
import { MAX_CHAT_LENGTH } from "@shared/watch/constants";
import type { WatchChatMessage } from "@shared/watch/types";
import { cn } from "@/lib/utils";
import { RoundButton } from "./ui";

const QUICK = ["❤️", "😂", "😮", "😭", "🍿"];

function clock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

interface ChatPanelProps {
  messages: WatchChatMessage[];
  myName: string;
  disabled: boolean;
  onSend: (text: string) => void;
  className?: string;
}

export default function ChatPanel({
  messages,
  myName,
  disabled,
  onSend,
  className,
}: ChatPanelProps) {
  const [draft, setDraft] = useState("");
  const listRef = useRef<HTMLDivElement>(null);
  const followRef = useRef(true);

  useEffect(() => {
    const list = listRef.current;
    if (list && followRef.current) list.scrollTop = list.scrollHeight;
  }, [messages]);

  function send(text: string) {
    const trimmed = text.trim();
    if (!trimmed || disabled) return;
    followRef.current = true;
    onSend(trimmed);
  }

  function submit(event: FormEvent) {
    event.preventDefault();
    if (disabled) return;
    send(draft);
    setDraft("");
  }

  return (
    <section
      aria-label="Chat"
      className={cn("flex min-h-0 flex-col overflow-hidden bg-[#130d0e]", className)}
    >
      <div
        ref={listRef}
        role="log"
        onScroll={(event) => {
          const list = event.currentTarget;
          followRef.current = list.scrollHeight - list.scrollTop - list.clientHeight < 60;
        }}
        className="min-h-0 flex-1 space-y-2 overflow-y-auto overscroll-contain px-4 py-4"
      >
        {messages.length === 0 ? (
          <p className="pt-6 text-center text-sm leading-6 text-white/50">
            Say something sweet.
          </p>
        ) : null}
        {messages.map((message) => {
          const mine =
            message.authorName.toLocaleLowerCase() === myName.toLocaleLowerCase();
          return (
            <div key={message.id} className={cn("flex", mine ? "justify-end" : "justify-start")}>
              <div
                className={cn(
                  "max-w-[85%] rounded-2xl px-3.5 py-2",
                  mine
                    ? "rounded-br-md bg-[#e8707f] text-[#1c0a0d]"
                    : "rounded-bl-md bg-white/[0.09] text-white",
                )}
              >
                {/* "auto" lets each line read right-to-left when it is Arabic. */}
                <p dir="auto" className="whitespace-pre-wrap text-[15px] leading-snug">
                  {message.text}
                </p>
                <p className={cn("mt-0.5 text-[11px]", mine ? "text-black/55" : "text-white/50")}>
                  {mine ? "" : `${message.authorName} · `}
                  {clock(message.sentAtMs)}
                </p>
              </div>
            </div>
          );
        })}
      </div>

      <div className="border-t border-white/[0.06] p-3">
        <div className="mb-2 flex gap-1">
          {QUICK.map((emoji) => (
            <button
              key={emoji}
              type="button"
              disabled={disabled}
              aria-label={`Send ${emoji}`}
              onClick={() => send(emoji)}
              className="h-9 flex-1 rounded-lg text-xl transition-colors hover:bg-white/10 disabled:opacity-40"
            >
              {emoji}
            </button>
          ))}
        </div>
        <form onSubmit={submit} className="flex items-center gap-2">
          <input
            dir="auto"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            maxLength={MAX_CHAT_LENGTH}
            placeholder="Message"
            aria-label="Message"
            autoComplete="off"
            enterKeyHint="send"
            className="h-10 min-w-0 flex-1 rounded-full border border-white/10 bg-black/30 px-4 text-base text-white placeholder:text-white/40 focus-visible:border-[#f47f8c] focus-visible:outline-none"
          />
          <RoundButton type="submit" label="Send" active disabled={disabled || !draft.trim()}>
            <Send />
          </RoundButton>
        </form>
      </div>
    </section>
  );
}
