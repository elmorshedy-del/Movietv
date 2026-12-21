export const WATCH_PROTOCOL_VERSION = 1 as const;
export const INITIAL_ROOM_EPOCH = 1 as const;
export const INITIAL_TIMELINE_SEQ = 1 as const;
export const NORMAL_PLAYBACK_RATE = 1 as const;

/** There is one permanent room, shared by the two people who know the code. */
export const OUR_ROOM_ID = "ours" as const;
export const MAX_CHAT_MESSAGES = 200 as const;
export const MAX_CHAT_LENGTH = 1000 as const;
