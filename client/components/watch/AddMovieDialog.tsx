import { useEffect, useRef, useState, type DragEvent } from "react";
import { Film, Loader2, TriangleAlert } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@/components/ui/dialog";
import { cn } from "@/lib/utils";
import { formatLength, formatSize } from "@/watch/format";
import { describeFileProblems, inspectMovieFile, titleFromFileName } from "@/watch/mp4";
import { probeMovie, type MovieProbe } from "@/watch/upload";
import { RoseButton, TextField } from "./ui";

export const DIALOG_LOOK =
  "max-h-[88dvh] w-[calc(100vw-2rem)] max-w-md overflow-y-auto rounded-3xl border-white/[0.08] bg-[#171011] p-6 text-white";

interface AddMovieDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onStart: (file: File, title: string, probe: MovieProbe) => void;
}

type Choice =
  | { step: "empty" }
  | { step: "checking"; file: File }
  | { step: "refused"; reason: string }
  | { step: "ready"; file: File; probe: MovieProbe; warnings: string[] };

export default function AddMovieDialog({ open, onOpenChange, onStart }: AddMovieDialogProps) {
  const [choice, setChoice] = useState<Choice>({ step: "empty" });
  const [title, setTitle] = useState("");
  const [cover, setCover] = useState<string | null>(null);
  const [dropping, setDropping] = useState(false);
  const checkRef = useRef(0);

  useEffect(() => {
    if (open) return;
    checkRef.current += 1;
    setChoice({ step: "empty" });
    setTitle("");
  }, [open]);

  const poster = choice.step === "ready" ? choice.probe.poster : null;
  useEffect(() => {
    if (!poster) {
      setCover(null);
      return;
    }
    const url = URL.createObjectURL(poster);
    setCover(url);
    return () => URL.revokeObjectURL(url);
  }, [poster]);

  async function choose(file: File | undefined) {
    if (!file) return;
    const check = ++checkRef.current;
    setChoice({ step: "checking", file });
    setTitle(titleFromFileName(file.name));
    let next: Choice;
    try {
      const { blocking, warnings } = describeFileProblems(await inspectMovieFile(file));
      next = blocking
        ? { step: "refused", reason: blocking }
        : { step: "ready", file, probe: await probeMovie(file), warnings };
    } catch (error) {
      next = {
        step: "refused",
        reason: error instanceof Error ? error.message : "That file couldn't be opened.",
      };
    }
    if (check === checkRef.current) setChoice(next);
  }

  function drop(event: DragEvent) {
    event.preventDefault();
    setDropping(false);
    void choose(event.dataTransfer.files[0]);
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={DIALOG_LOOK}>
        <DialogTitle className="font-display text-2xl font-medium">Add a movie</DialogTitle>
        <DialogDescription className="text-sm leading-6 text-white/65">
          Choose an MP4 from this device. You can keep watching and chatting while it uploads.
        </DialogDescription>

        {choice.step !== "ready" ? (
          <label
            onDragOver={(event) => {
              event.preventDefault();
              setDropping(true);
            }}
            onDragLeave={() => setDropping(false)}
            onDrop={drop}
            className={cn(
              "grid cursor-pointer place-items-center gap-3 rounded-2xl border border-dashed border-white/20 px-5 py-9 text-center text-sm text-white/75 transition-colors focus-within:border-[#f47f8c] hover:border-[#f47f8c]/70",
              dropping && "border-[#f47f8c] bg-[#f47f8c]/10",
            )}
          >
            {choice.step === "checking" ? (
              <>
                <Loader2 className="h-7 w-7 animate-spin text-[#f9a3ac]" />
                Checking {choice.file.name}…
              </>
            ) : (
              <>
                <Film className="h-7 w-7 text-[#f9a3ac]" strokeWidth={1.6} />
                <span>
                  <span className="font-semibold text-white">Choose a movie</span>
                  <span className="hidden sm:inline"> or drop it here</span>
                </span>
              </>
            )}
            <input
              type="file"
              accept="video/mp4,video/x-m4v,video/*,.mkv"
              className="sr-only"
              disabled={choice.step === "checking"}
              onChange={(event) => {
                void choose(event.target.files?.[0]);
                event.target.value = "";
              }}
            />
          </label>
        ) : null}

        {choice.step === "refused" ? (
          <p role="alert" className="text-sm leading-6 text-[#ffb1ba]">
            {choice.reason}
          </p>
        ) : null}

        {choice.step === "ready" ? (
          <form
            className="space-y-4"
            onSubmit={(event) => {
              event.preventDefault();
              if (!title.trim()) return;
              onStart(choice.file, title.trim(), choice.probe);
              onOpenChange(false);
            }}
          >
            {cover ? (
              <img src={cover} alt="" className="aspect-video w-full rounded-xl object-cover" />
            ) : null}
            <label className="block text-sm font-medium text-white/80">
              Title
              <TextField
                className="mt-1.5"
                value={title}
                maxLength={200}
                onChange={(event) => setTitle(event.target.value)}
              />
            </label>
            <p className="text-sm text-white/60">
              {formatLength(choice.probe.durationMs)} · {formatSize(choice.file.size)}
            </p>
            {choice.warnings.map((warning) => (
              <p
                key={warning}
                className="flex gap-2.5 rounded-xl bg-amber-300/10 px-3.5 py-3 text-sm leading-6 text-amber-100"
              >
                <TriangleAlert className="mt-1 h-4 w-4 shrink-0" />
                <span>{warning} Try it on both of your devices before movie night.</span>
              </p>
            ))}
            <div className="flex gap-2">
              <RoseButton type="submit" className="flex-1" disabled={!title.trim()}>
                Upload
              </RoseButton>
              <RoseButton quiet onClick={() => setChoice({ step: "empty" })}>
                Other file
              </RoseButton>
            </div>
          </form>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
