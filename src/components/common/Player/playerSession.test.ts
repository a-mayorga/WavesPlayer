import { beforeEach, describe, expect, it } from 'vitest';

import {
	clearPlayerSession,
	loadPlayerSession,
	parsePlayerSession,
	PLAYER_SESSION_STORAGE_KEY,
	savePlayerSession,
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
});
