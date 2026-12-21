import { useState, type FormEvent, type ReactNode } from "react";
import { Heart } from "lucide-react";
import { watchApi } from "@/watch/api";
import { RoseButton, TextField } from "./ui";

const NAME_KEY = "watch-together:name";

function savedName(): string {
  try {
    return localStorage.getItem(NAME_KEY) ?? "";
  } catch {
    return "";
  }
}

export function EntranceCard({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="grid min-h-[72vh] place-items-center bg-[radial-gradient(circle_at_50%_30%,rgba(150,58,72,.24),transparent_55%)] px-5 py-14">
      <div className="w-full max-w-md rounded-3xl border border-white/[0.07] bg-[#140e0f]/90 p-7 text-center shadow-2xl sm:p-9">
        <Heart className="mx-auto h-8 w-8 -rotate-6 text-[#ef6f7d]" strokeWidth={1.6} />
        <h1 className="mt-4 font-script text-[44px] leading-none text-[#f5e7df]">{title}</h1>
        {children}
      </div>
    </div>
  );
}

interface EntranceProps {
  needsCode: boolean;
  /** Runs inside the tap, so sound may be unlocked there. */
  onTap: () => void;
  onEnter: (name: string) => void;
  onCancel: () => void;
}

export default function Entrance({ needsCode, onTap, onEnter, onCancel }: EntranceProps) {
  const [name, setName] = useState(savedName);
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed || busy) return;
    onTap();
    setError(null);
    setBusy(true);
    try {
      if (needsCode) await watchApi.signIn(code);
      try {
        localStorage.setItem(NAME_KEY, trimmed);
      } catch {
        // Private browsing: the name is simply asked again next time.
      }
      onEnter(trimmed);
    } catch (problem) {
      onCancel();
      setError(problem instanceof Error ? problem.message : "Try again in a moment.");
      setBusy(false);
    }
  }

  return (
    <EntranceCard title="Movie night">
      <p className="mt-3 text-[15px] leading-6 text-white/65">
        Same movie, same moment, wherever you both are.
      </p>
      <form onSubmit={submit} className="mt-7 space-y-3 text-left">
        <label className="block text-sm font-medium text-white/80">
          Your name
          <TextField
            className="mt-1.5"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={40}
            autoComplete="given-name"
            required
          />
        </label>
        {needsCode ? (
          <label className="block text-sm font-medium text-white/80">
            Your secret code
            <TextField
              className="mt-1.5"
              type="password"
              value={code}
              onChange={(event) => setCode(event.target.value)}
              autoComplete="current-password"
              required
            />
          </label>
        ) : null}
        {error ? (
          <p role="alert" className="text-sm text-[#ffa3ad]">
            {error}
          </p>
        ) : null}
        <RoseButton type="submit" disabled={busy} className="!mt-5 w-full">
          {busy ? "Opening…" : "Come in"}
        </RoseButton>
      </form>
    </EntranceCard>
  );
}
