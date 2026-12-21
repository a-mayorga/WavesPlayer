import { beforeEach, describe, expect, it } from 'vitest';

import {
	clearPlayerSession,
	loadPlayerSession,
	loadRepeatMode,
	parsePlayerSession,
	parseRepeatMode,
	PLAYER_SESSION_STORAGE_KEY,
	REPEAT_MODE_STORAGE_KEY,
	savePlayerSession,
	saveRepeatMode,
	type PlayerSession
} from './playerSession';

const session: PlayerSession = {
	version: 1,
	savedAt: 1_700_000_000_000,
	queue: [
		{
			id: 1,
			title: 'Enjoy the Silence',
			artist: 'Depeche Mode',
			album: 'Violator',
			cover: 'https://example.com/1.jpg',
			previewUrl: 'https://example.com/1.mp3',
			duration: 30
		},
		{
			id: 2,
			title: 'Krieger',
			artist: 'And One',
			cover: 'https://example.com/2.jpg',
			previewUrl: 'https://example.com/2.mp3'
		}
	],
	queueIndex: 0,
	position: 12.5,
	duration: 30
};

describe('playerSession persistence', () => {
	beforeEach(() => {
		window.localStorage.clear();
	});

	it('round-trips a saved session', () => {
		savePlayerSession(session);
		expect(loadPlayerSession()).toEqual(session);
	});

	it('returns null when nothing is saved', () => {
		expect(loadPlayerSession()).toBeNull();
	});

	it('degrades corrupt data to no session', () => {
		window.localStorage.setItem(PLAYER_SESSION_STORAGE_KEY, '{not json');
		expect(loadPlayerSession()).toBeNull();

		window.localStorage.setItem(
			PLAYER_SESSION_STORAGE_KEY,
			JSON.stringify({ version: 2, queue: session.queue })
		);
		expect(loadPlayerSession()).toBeNull();

		window.localStorage.setItem(
			PLAYER_SESSION_STORAGE_KEY,
			JSON.stringify({ version: 1, queue: [{ title: 'x' }] })
		);
		expect(loadPlayerSession()).toBeNull();
	});

	it('clamps the queue index and position', () => {
		const parsed = parsePlayerSession({
			...session,
			queueIndex: 99,
			position: 999
		});
		expect(parsed?.queueIndex).toBe(1);
		// Position beyond the end restores ready to replay.
		expect(parsed?.position).toBe(0);
	});

	it('restores a finished queue at the start of the last track', () => {
		const parsed = parsePlayerSession({
			...session,
			queueIndex: 1,
			position: 30,
			duration: 30
		});
		expect(parsed?.position).toBe(0);
		expect(parsed?.queueIndex).toBe(1);
	});

	it('clears the saved session', () => {
		savePlayerSession(session);
		clearPlayerSession();
		expect(loadPlayerSession()).toBeNull();
	});

	it('persists the repeat preference under its own key', () => {
		expect(loadRepeatMode()).toBe('off');

		saveRepeatMode('all');
		expect(loadRepeatMode()).toBe('all');
		saveRepeatMode('one');
		expect(loadRepeatMode()).toBe('one');
		saveRepeatMode('off');
		expect(loadRepeatMode()).toBe('off');

		// Clearing the playback session leaves the preference alone.
		saveRepeatMode('one');
		savePlayerSession(session);
		clearPlayerSession();
		expect(loadPlayerSession()).toBeNull();
		expect(loadRepeatMode()).toBe('one');
	});

	it('degrades an unrecognized repeat preference to off', () => {
		expect(parseRepeatMode('all')).toBe('all');
		expect(parseRepeatMode('one')).toBe('one');
		expect(parseRepeatMode('off')).toBe('off');
		expect(parseRepeatMode('sometimes')).toBe('off');
		expect(parseRepeatMode(null)).toBe('off');
		expect(parseRepeatMode(42)).toBe('off');

		window.localStorage.setItem(REPEAT_MODE_STORAGE_KEY, '{corrupt');
		expect(loadRepeatMode()).toBe('off');
	});
});
