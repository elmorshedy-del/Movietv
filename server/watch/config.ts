import type { OnDemandSettings } from "./on-demand";

export interface S3Settings {
  bucket: string;
  endpoint: string;
  region: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
}

export interface TurnSettings {
  keyId: string;
  apiToken: string;
}

export interface WatchConfig {
  s3: S3Settings | null;
  /** Keeps movies in a folder instead of a bucket. For running at home. */
  mediaDir: string | null;
  turn: TurnSettings | null;
  /** The TV provider's films. Needs the login and the video relay. */
  onDemand: OnDemandSettings | null;
}

/**
 * Reads the server-only settings. Bucket names accept both Railway's own
 * variable names and the ones its "AWS SDK" preset fills in.
 */
export function readWatchConfig(env: NodeJS.ProcessEnv = process.env): WatchConfig {
  const read = (...names: string[]) => {
    for (const name of names) {
      const value = env[name]?.trim();
      if (value) return value;
    }
    return null;
  };

  const bucket = read("BUCKET", "AWS_S3_BUCKET_NAME", "AWS_S3_BUCKET", "S3_BUCKET");
  const endpoint = read("ENDPOINT", "AWS_ENDPOINT_URL", "AWS_ENDPOINT_URL_S3", "S3_ENDPOINT");
  const accessKeyId = read("ACCESS_KEY_ID", "AWS_ACCESS_KEY_ID");
  const secretAccessKey = read("SECRET_ACCESS_KEY", "AWS_SECRET_ACCESS_KEY");
  const turnKeyId = read("CLOUDFLARE_TURN_KEY_ID");
  const turnToken = read("CLOUDFLARE_TURN_API_TOKEN");
  const tvUrl = read("TV_URL");
  const tvUsername = read("TV_USERNAME");
  const tvPassword = read("TV_PASSWORD");
  const relayUrl = read("VIDEO_RELAY_URL");

  return {
    s3:
      bucket && endpoint && accessKeyId && secretAccessKey
        ? {
            bucket,
            endpoint,
            region: read("REGION", "AWS_DEFAULT_REGION", "AWS_REGION") ?? "auto",
            accessKeyId,
            secretAccessKey,
            forcePathStyle: read("WATCH_S3_PATH_STYLE") === "1",
          }
        : null,
    mediaDir: read("WATCH_MEDIA_DIR"),
    turn: turnKeyId && turnToken ? { keyId: turnKeyId, apiToken: turnToken } : null,
    onDemand:
      tvUrl && tvUsername && tvPassword && relayUrl
        ? { url: tvUrl, username: tvUsername, password: tvPassword, relayUrl }
        : null,
  };
}
