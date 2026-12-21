import { useState, type FormEvent } from "react";
import { Captions, Trash2 } from "lucide-react";
import type { WatchMovie } from "@shared/watch/media";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { watchApi } from "@/watch/api";
import { decodeSubtitleFile, SUBTITLE_LANGUAGES, toWebVtt } from "@/watch/subtitles";
import { DIALOG_LOOK } from "./AddMovieDialog";
import { RoseButton, RoundButton, TextField } from "./ui";

interface MovieOptionsDialogProps {
  movie: WatchMovie;
  onClose: () => void;
}

/** Name, subtitles and removal. The shelf refreshes itself after each change. */
export default function MovieOptionsDialog({ movie, onClose }: MovieOptionsDialogProps) {
  const [title, setTitle] = useState(movie.title);
  const [language, setLanguage] = useState<string>("ar");
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function run(action: () => Promise<unknown>): Promise<boolean> {
    setBusy(true);
    setError(null);
    try {
      await action();
      return true;
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : "Try again in a moment.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  function rename(event: FormEvent) {
    event.preventDefault();
    if (title.trim()) void run(() => watchApi.rename(movie.id, title.trim()));
  }

  function addSubtitle(file: File | undefined) {
    if (!file) return;
    const chosen = SUBTITLE_LANGUAGES.find((option) => option.code === language)!;
    void run(async () => {
      if (file.size > 2_000_000) throw new Error("That file is too big to be subtitles.");
      const vtt = toWebVtt(decodeSubtitleFile(await file.arrayBuffer(), language));
      await watchApi.addSubtitle(movie.id, { language, label: chosen.label, vtt });
    });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className={DIALOG_LOOK}>
        <DialogTitle className="pr-6 font-display text-2xl font-medium">{movie.title}</DialogTitle>
        <DialogDescription className="sr-only">Name, subtitles and removal</DialogDescription>

        <form onSubmit={rename}>
          <label className="block text-sm font-medium text-white/80">
            Title
            <span className="mt-1.5 flex gap-2">
              <TextField
                value={title}
                maxLength={200}
                onChange={(event) => setTitle(event.target.value)}
              />
              <RoseButton
                type="submit"
                quiet
                disabled={busy || !title.trim() || title.trim() === movie.title}
              >
                Save
              </RoseButton>
            </span>
          </label>
        </form>

        <section>
          <h3 className="text-sm font-medium text-white/80">Subtitles</h3>
          {movie.subtitles.length > 0 ? (
            <ul className="mt-2 space-y-1">
              {movie.subtitles.map((track) => (
                <li
                  key={track.id}
                  className="flex items-center gap-3 rounded-xl bg-white/[0.05] pl-4 pr-1 text-sm"
                >
                  <Captions className="h-4 w-4 text-[#f9a3ac]" />
                  <span className="flex-1">{track.label}</span>
                  <RoundButton
                    label={`Remove ${track.label} subtitles`}
                    disabled={busy}
                    onClick={() => void run(() => watchApi.removeSubtitle(movie.id, track.id))}
                  >
                    <Trash2 className="!h-4 !w-4" />
                  </RoundButton>
                </li>
              ))}
            </ul>
          ) : (
            <p className="mt-1.5 text-sm text-white/55">None yet. Add an .srt or .vtt file.</p>
          )}
          <div className="mt-3 flex gap-2">
            <select
              value={language}
              aria-label="Subtitle language"
              onChange={(event) => setLanguage(event.target.value)}
              className="h-11 rounded-xl border border-white/12 bg-[#0d0809] px-3 text-base text-white focus-visible:border-[#f47f8c] focus-visible:outline-none"
            >
              {SUBTITLE_LANGUAGES.map((option) => (
                <option key={option.code} value={option.code}>
                  {option.label}
                </option>
              ))}
            </select>
            <label
              className={cn(
                "inline-flex h-11 flex-1 cursor-pointer items-center justify-center rounded-full border border-white/12 bg-white/[0.05] px-5 text-sm font-semibold text-white/85 transition-colors focus-within:border-[#f47f8c] hover:bg-white/[0.1]",
                busy && "pointer-events-none opacity-50",
              )}
            >
              {busy ? "Saving…" : "Add subtitles"}
              <input
                type="file"
                accept=".srt,.vtt"
                className="sr-only"
                disabled={busy}
                onChange={(event) => {
                  addSubtitle(event.target.files?.[0]);
                  event.target.value = "";
                }}
              />
            </label>
          </div>
        </section>

        {error ? (
          <p role="alert" className="text-sm leading-6 text-[#ffb1ba]">
            {error}
          </p>
        ) : null}

        <div className="border-t border-white/[0.08] pt-4">
          {confirming ? (
            <div className="space-y-3">
              <p className="text-sm leading-6 text-white/75">
                Delete this movie for both of you? The file is removed for good.
              </p>
              <div className="flex gap-2">
                <RoseButton
                  disabled={busy}
                  onClick={() =>
                    void run(() => watchApi.remove(movie.id)).then((done) => done && onClose())
                  }
                >
                  Delete movie
                </RoseButton>
                <RoseButton quiet onClick={() => setConfirming(false)}>
                  Keep it
                </RoseButton>
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirming(true)}
              className="inline-flex h-10 items-center gap-2 text-sm font-medium text-[#ffa3ad] hover:text-white"
            >
              <Trash2 className="h-4 w-4" /> Delete this movie
            </button>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
