import { X } from "lucide-react";
import type { MovieUpload } from "@/watch/use-movie-upload";
import { RoundButton } from "./ui";

function timeLeft(seconds: number): string {
  if (!Number.isFinite(seconds)) return "";
  if (seconds < 60) return "less than a minute left";
  const minutes = Math.round(seconds / 60);
  return minutes < 60 ? `${minutes} min left` : `${(minutes / 60).toFixed(1)} h left`;
}

export default function UploadProgress({ upload }: { upload: MovieUpload }) {
  const { status } = upload;
  if (!status) return null;
  const percent = Math.floor((status.sentBytes / status.totalBytes) * 100);
  return (
    <div role="status" className="rounded-2xl border border-white/[0.07] bg-white/[0.04] p-4">
      <div className="flex items-center gap-3">
        <p className="min-w-0 flex-1 truncate text-sm font-medium text-white">
          {status.state === "sending" ? "Uploading" : "Stopped:"} {status.title}
        </p>
        {status.state === "sending" ? (
          <button
            type="button"
            onClick={upload.cancel}
            className="h-9 px-2 text-sm text-white/65 hover:text-white"
          >
            Cancel
          </button>
        ) : (
          <RoundButton label="Close" onClick={upload.dismiss}>
            <X />
          </RoundButton>
        )}
      </div>
      <div
        role="progressbar"
        aria-label="Upload progress"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10"
      >
        <div className="h-full rounded-full bg-[#f47f8c]" style={{ width: `${percent}%` }} />
      </div>
      <p className="mt-2 text-sm text-white/60">
        {status.state === "failed"
          ? status.error
          : `${percent}%${
              status.bytesPerSecond > 0
                ? ` · ${timeLeft((status.totalBytes - status.sentBytes) / status.bytesPerSecond)}`
                : ""
            } · keep this page open`}
      </p>
    </div>
  );
}
