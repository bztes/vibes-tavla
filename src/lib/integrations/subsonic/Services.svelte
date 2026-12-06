<!-- The audio element of the tablet's music player; lives in the dashboard layout. -->
<script lang="ts">
	import { notifier, type ToastHandle } from '#lib/notifications.svelte.js';
	import type { ConnectionInfo } from '../types';
	import { screen } from '#lib/screen.svelte.js';
	import { player } from './player.svelte';

	/** the Subsonic connections */
	let { connections }: { connections: ConnectionInfo[] } = $props();

	let audio: HTMLAudioElement;

	// the player outlives the music view, so its toasts name the server it plays from
	const source = $derived(
		connections.find((i) => i.id === player.connection) ?? {
			id: 'player',
			name: 'Music',
			icon: 'music'
		}
	);
	const notify = $derived(notifier(source));

	/** After this many songs in a row failed, the server is likely gone: stop instead of skipping on. */
	const MAX_FAILURES = 3;
	let failures = 0;
	let autoplayHint: ToastHandle | undefined;

	$effect(() => {
		player.audio = audio;
		return () => (player.audio = null);
	});

	$effect(() => {
		if (!player.src) return;
		if (player.playing) audio.play().catch(blocked);
		else audio.pause();
	});

	function blocked(e: unknown) {
		// a newer play() or pause() took over: not an error
		if (e instanceof DOMException && e.name === 'AbortError') return;
		player.playing = false;
		// browsers only start audio after a tap, e.g. after the tablet reloaded
		if (e instanceof DOMException && e.name === 'NotAllowedError')
			autoplayHint = notify.info('Tap to keep playing', player.current?.title, {
				key: 'autoplay',
				duration: 0,
				action: { label: 'Play', run: () => audio.play().catch(blocked) }
			});
	}

	function failed() {
		if (!player.src) return;
		const title = player.current?.title;
		if (++failures < MAX_FAILURES) {
			notify.error('Could not play this song', title, { key: 'playback' });
			player.next();
			return;
		}
		failures = 0;
		player.playing = false;
		notify.error(
			'Music stopped',
			`${MAX_FAILURES} songs in a row could not be played. Is the music server reachable?`,
			{
				key: 'playback',
				duration: 0,
				action: {
					label: 'Retry',
					run: () => {
						audio.load();
						player.playing = true;
					}
				}
			}
		);
	}

	// lock screen and headset buttons
	$effect(() => {
		const song = player.current;
		if (!('mediaSession' in navigator)) return;
		navigator.mediaSession.metadata = song
			? new MediaMetadata({
					title: song.title,
					artist: song.artist ?? '',
					album: song.album ?? '',
					artwork: player.cover ? [{ src: player.cover, sizes: '600x600' }] : []
				})
			: null;
		navigator.mediaSession.setActionHandler('play', () => (player.playing = true));
		navigator.mediaSession.setActionHandler('pause', () => (player.playing = false));
		navigator.mediaSession.setActionHandler('nexttrack', () => player.next());
		navigator.mediaSession.setActionHandler('previoustrack', () => player.previous());
	});

	// the time stood still while the screen was off
	$effect(() => {
		if (!screen.off && audio) player.progress(audio.currentTime);
	});
</script>

<audio
	bind:this={audio}
	src={player.src}
	preload="auto"
	ontimeupdate={() => player.progress(audio.currentTime)}
	ondurationchange={() => (player.duration = Number.isFinite(audio.duration) ? audio.duration : 0)}
	onended={() => player.next()}
	onplay={() => (player.playing = true)}
	onpause={() => {
		if (!audio.ended) player.playing = false;
	}}
	onerror={failed}
	onplaying={() => {
		failures = 0;
		autoplayHint?.dismiss();
	}}
></audio>
