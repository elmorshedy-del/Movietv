export interface MediaElements {
  video: HTMLVideoElement;
  voice: HTMLAudioElement;
  audioContext: AudioContext | null;
}

/**
 * Must be called directly from a tap. Browsers only let a page start sound on
 * elements a person has touched, and the movie may later be started by the
 * other person, so the elements are created and "touched" on the way in.
 */
export function createMediaElements(): MediaElements {
  const video = document.createElement("video");
  video.playsInline = true;
  video.preload = "auto";
  video.className = "h-full w-full bg-black object-contain";
  const voice = document.createElement("audio");
  voice.autoplay = true;
  video.play().catch(() => {});
  voice.play().catch(() => {});

  let audioContext: AudioContext | null = null;
  try {
    audioContext = new AudioContext();
    void audioContext.resume();
  } catch {
    // Only used to notice who is speaking; everything else works without it.
  }
  return { video, voice, audioContext };
}

export function releaseMediaElements({ video, voice, audioContext }: MediaElements): void {
  video.pause();
  video.removeAttribute("src");
  video.load();
  voice.srcObject = null;
  void audioContext?.close();
}
