<!-- The audio element of the tablet's music player; lives in the dashboard layout. -->
<script lang="ts">
	import { notifier, type ToastHandle } from '#lib/notifications.svelte.js';
	import type { ConnectionInfo } from '../types';
	import { screen } from '#lib/screen.svelte.js';
	import { followCast } from '#lib/services/cast/index.js';
	import { takeAudio } from '#lib/audio-focus.js';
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
		audio.volume = player.tabletVolume / 100;
	});

	$effect(() => {
		if (!player.src) return audio.pause();
		if (player.playing) {
			takeAudio('subsonic', () => (player.playing = false));
			audio.play().catch(blocked);
		} else audio.pause();
	});

	// on a receiver: follow what it plays, also while the screen is off (the next song has to start)
	$effect(() => {
		const receiver = player.receiver;
		if (!receiver || !player.current) return;
		return followCast(receiver, () => void player.sync());
	});

	// the receiver tells only what changes: the position counts on here
	$effect(() => {
		if (!player.receiver || !player.playing) return;
		const id = setInterval(() => player.tick(), 1000);
		return () => clearInterval(id);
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
		if (!screen.off && audio && player.src) player.progress(audio.currentTime);
	});
</script>

<audio
	bind:this={audio}
	src={player.src}
	preload="auto"
	ontimeupdate={() => player.src && player.progress(audio.currentTime)}
	ondurationchange={() => {
		if (player.src) player.duration = Number.isFinite(audio.duration) ? audio.duration : 0;
	}}
	onloadedmetadata={() => {
		// back from a receiver: on where it was
		if (player.resumeAt) audio.currentTime = player.resumeAt;
		player.resumeAt = 0;
	}}
	onended={() => player.src && player.next()}
	onplay={() => (player.playing = true)}
	onpause={() => {
		// a receiver taking over pauses the audio, but the music plays on
		if (!audio.ended && player.src) player.playing = false;
	}}
	onerror={failed}
	onplaying={() => {
		failures = 0;
		autoplayHint?.dismiss();
	}}
></audio>
