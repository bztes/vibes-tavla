<!--
	Looks for new photos in the pinned albums of one Immich connection every minute and tells
	people about them. Each tablet keeps its own cursor, so it also tells about the photos that
	came while it was off.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { checkPinned } from '../immich.remote';
	import { notifier } from '#lib/notifications.svelte.js';
	import type { ConnectionInfo } from '../../types';
	import { viewer } from '../viewer.svelte';
	import { count, photoUrl } from '../types';

	let { connection }: { connection: ConnectionInfo } = $props();

	const CHECK_MS = 60_000;

	const notify = $derived(notifier(connection));
	const key = $derived(`tavla:immich-cursor:${connection.id}`);

	function readCursor() {
		try {
			const v = Number(localStorage.getItem(key));
			return Number.isFinite(v) && v > 0 ? v : undefined;
		} catch {
			return undefined;
		}
	}

	function writeCursor(v: number) {
		try {
			localStorage.setItem(key, String(v));
		} catch {
			// private mode: this tablet starts over after a reload
		}
	}

	let cursor: number | undefined;
	/** when the new photos were last looked at, as the last check saw it */
	let seenAt: number | undefined;

	async function check() {
		if (document.visibilityState !== 'visible') return;
		try {
			const since = cursor ?? readCursor();
			const r = await checkPinned({ connection: connection.id, since, seenAt });
			cursor = r.cursor;
			seenAt = r.seenAt;
			writeCursor(r.cursor);
			for (const n of r.news) {
				const what = [
					n.photos ? count(n.photos, 'new photo', 'new photos') : '',
					n.videos ? count(n.videos, 'new video', 'new videos') : ''
				]
					.filter(Boolean)
					.join(' and ');
				notify.info(n.album, what, {
					key: `news:${n.pin}`,
					image: n.assets.length ? photoUrl(connection.id, n.assets[0]) : undefined,
					duration: 30_000,
					action: n.assets.length
						? {
								label: 'Show',
								run: () =>
									viewer.show({
										connection,
										albums: [{ album: n.albumId, name: n.album }],
										at: n.assets
									})
							}
						: undefined
				});
			}
		} catch {
			// the server is away for a moment: the next check catches up
		}
	}

	$effect(() => {
		void connection.id;
		// untracked: calling a command bumps its reactive pending count, which would make this
		// effect depend on it and re-run (and call the command again) whenever it changes
		const run = () => void untrack(check);
		run();
		const id = setInterval(run, CHECK_MS);
		const visible = () => run();
		document.addEventListener('visibilitychange', visible);
		return () => {
			clearInterval(id);
			document.removeEventListener('visibilitychange', visible);
		};
	});
</script>
