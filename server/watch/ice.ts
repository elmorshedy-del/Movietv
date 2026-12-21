import type { TurnSettings } from "./config";

export interface IceServer {
  urls: string[];
  username?: string;
  credential?: string;
}

const PUBLIC_STUN: IceServer[] = [
  { urls: ["stun:stun.cloudflare.com:3478", "stun:stun.l.google.com:19302"] },
];
const CREDENTIAL_SECONDS = 6 * 60 * 60;

/**
 * Servers that help two browsers reach each other for voice. STUN is enough on
 * most home connections; phone networks often need the relay (TURN) as well.
 */
export async function getIceServers(turn: TurnSettings | null): Promise<IceServer[]> {
  if (!turn) return PUBLIC_STUN;
  try {
    const response = await fetch(
      `https://rtc.live.cloudflare.com/v1/turn/keys/${encodeURIComponent(turn.keyId)}/credentials/generate-ice-servers`,
      {
        method: "POST",
        headers: {
          Authorization: `Bearer ${turn.apiToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ ttl: CREDENTIAL_SECONDS }),
        signal: AbortSignal.timeout(5_000),
      },
    );
    if (!response.ok) throw new Error(`relay answered ${response.status}`);
    const data = (await response.json()) as { iceServers?: IceServer | IceServer[] };
    const servers = [data.iceServers ?? []].flat();
    if (servers.length === 0) throw new Error("relay sent no servers");
    return servers;
  } catch (error) {
    console.warn("Watch Together: voice relay unavailable, using direct only", error);
    return PUBLIC_STUN;
  }
}
