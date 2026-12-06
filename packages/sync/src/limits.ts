/** Bumped on any change a server of the previous version could not read. */
export const SYNC_PROTOCOL_VERSION = 1

/** Request header carrying SYNC_PROTOCOL_VERSION, so a server can refuse a client it cannot read before parsing the body. */
export const SYNC_PROTOCOL_HEADER = 'x-continuum-sync-protocol'

/** Events in one push. Keeps a request well inside a serverless function's body and time limits. */
export const MAX_BATCH_EVENTS = 500

/** Serialized size of one push's events, in bytes (UTF-8). */
export const MAX_BATCH_BYTES = 1_000_000

/** Serialized size of one event. A larger event is refused rather than split: events are atomic. */
export const MAX_EVENT_BYTES = 256_000

/** Upper bound for short identifiers such as a source or a client id. */
export const MAX_ID_CHARS = 200
