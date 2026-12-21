import type { RepeatMode, Track } from './player.store';

/**
 * Last playback session, persisted locally so reopening the app
 * restores the mini-player paused where the user left off (never
 * autoplay: browsers block it and it would surprise anyway).
 */
export type PlayerSession = {
	version: 1;
	savedAt: number;
	queue: Track[];
	queueIndex: number;
	/** Playback position of the current track, in seconds. */
	position: number;
	duration: number;
};

export const PLAYER_SESSION_STORAGE_KEY = 'wavesplayer:session:v1';

/**
 * Repeat mode is a preference, persisted under its own key rather
 * than inside the session: it survives starting a new queue,
 * emptying the queue (which clears the session) and reopening the
 * app, unlike shuffle, which is session-only and never persisted.
 */
export const REPEAT_MODE_STORAGE_KEY = 'wavesplayer:repeat-mode:v1';

/** Anything unrecognized (corrupt or future data) degrades to off. */
export function parseRepeatMode(value: unknown): RepeatMode {
	return value === 'all' || value === 'one' ? value : 'off';
}

/** Load the saved repeat preference; defaults to off. */
export function loadRepeatMode(): RepeatMode {
	try {
		return parseRepeatMode(
			window.localStorage.getItem(REPEAT_MODE_STORAGE_KEY)
		);
	} catch {
		return 'off';
	}
}

export function saveRepeatMode(mode: RepeatMode) {
	try {
		window.localStorage.setItem(REPEAT_MODE_STORAGE_KEY, mode);
	} catch {
		// Storage full/blocked: the preference simply will not stick.
	}
}

/** Signed preview URLs rotate; refresh restored ones older than this. */
export const SESSION_PREVIEW_REFRESH_AFTER_MS = 60 * 60 * 1000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
	typeof value === 'object' && value !== null;

const isNonEmptyString = (value: unknown): value is string =>
	typeof value === 'string' && value.trim().length > 0;

function parseTrack(value: unknown): Track | null {
	if (!isRecord(value)) return null;
	const { id, title, artist, album, albumId, cover, previewUrl, duration } =
		value;
	if (
		!isNonEmptyString(title) ||
		!isNonEmptyString(artist) ||
		!isNonEmptyString(cover) ||
		!isNonEmptyString(previewUrl)
	) {
		return null;
	}
	return {
		id:
			typeof id === 'number' && Number.isSafeInteger(id) && id > 0
				? id
				: undefined,
		title,
		artist,
		album: isNonEmptyString(album) ? album : undefined,
		albumId:
			typeof albumId === 'number' &&
			Number.isSafeInteger(albumId) &&
			albumId > 0
				? albumId
				: undefined,
		cover,
		previewUrl,
		duration:
			typeof duration === 'number' && Number.isFinite(duration) && duration > 0
				? duration
				: undefined
	};
}

export function parsePlayerSession(value: unknown): PlayerSession | null {
	if (!isRecord(value) || value.version !== 1) return null;
	if (!Array.isArray(value.queue)) return null;

	const queue = value.queue
		.map(parseTrack)
		.filter((track): track is Track => track !== null);
	if (queue.length === 0) return null;

	const rawIndex =
		typeof value.queueIndex === 'number' && Number.isFinite(value.queueIndex)
			? Math.trunc(value.queueIndex)
			: 0;
	const queueIndex = Math.min(Math.max(rawIndex, 0), queue.length - 1);
	const duration =
		typeof value.duration === 'number' &&
		Number.isFinite(value.duration) &&
		value.duration > 0
			? value.duration
			: (queue[queueIndex].duration ?? 0);
	const rawPosition =
		typeof value.position === 'number' && Number.isFinite(value.position)
			? Math.max(0, value.position)
			: 0;
	// A finished queue restores at the start of the last track, ready
	// to replay, instead of parked at the exact end.
	const position =
		duration > 0 && rawPosition >= duration - 0.5
			? 0
			: duration > 0
				? Math.min(rawPosition, duration)
				: rawPosition;

	return {
		version: 1,
		savedAt:
			typeof value.savedAt === 'number' && Number.isFinite(value.savedAt)
				? value.savedAt
				: 0,
		queue,
		queueIndex,
		position,
		duration
	};
}

/** Load the saved session; corrupt data degrades to no session. */
export function loadPlayerSession(): PlayerSession | null {
	try {
		const raw = window.localStorage.getItem(PLAYER_SESSION_STORAGE_KEY);
		if (!raw) return null;
		return parsePlayerSession(JSON.parse(raw));
	} catch {
		return null;
	}
}

export function savePlayerSession(session: PlayerSession) {
	try {
		window.localStorage.setItem(
			PLAYER_SESSION_STORAGE_KEY,
			JSON.stringify(session)
		);
	} catch {
		// Storage full/blocked: restore simply will not happen.
	}
}

export function clearPlayerSession() {
	try {
		window.localStorage.removeItem(PLAYER_SESSION_STORAGE_KEY);
	} catch {
		// Ignore storage failures.
	}
}
