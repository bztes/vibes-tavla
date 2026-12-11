<!-- The audio element of the tablet's radio; lives in the dashboard layout. -->
<script lang="ts">
	import { notifier, type ToastHandle } from '#lib/notifications.svelte.js';
	import { followCast } from '#lib/services/cast/index.js';
	import { takeAudio } from '#lib/audio-focus.js';
	import type { ConnectionInfo } from '../types';
	import { player } from './player.svelte';
	import { describe } from './types';

	/** the radio connections */
	let { connections }: { connections: ConnectionInfo[] } = $props();

	let audio: HTMLAudioElement;

	// the radio outlives its view, so its toasts name the connection it plays from
	const source = $derived(
		connections.find((i) => i.id === player.connection) ?? {
			id: 'radio',
			name: 'Radio',
			icon: 'radio'
		}
	);
	const notify = $derived(notifier(source));

	/** A stream that broke off is tuned in again, this often in a row before giving up. */
	const MAX_RETRIES = 3;
	const RETRY_MS = 2000;
	let retries = 0;
	let retry: ReturnType<typeof setTimeout> | undefined;
	let autoplayHint: ToastHandle | undefined;

	$effect(() => {
		audio.volume = player.tabletVolume / 100;
	});

	// a live stream is not paused but let go: playing again tunes in anew
	$effect(() => {
		const src = player.src;
		clearTimeout(retry);
		if (!src) {
			audio.pause();
			audio.removeAttribute('src');
			audio.load();
			return;
		}
		takeAudio('radio', () => (player.playing = false));
		audio.src = src;
		audio.play().catch(blocked);
	});

	// on a receiver: follow what it plays
	$effect(() => {
		const receiver = player.receiver;
		if (!receiver || !player.station) return;
		return followCast(receiver, () => void player.sync());
	});

	function blocked(e: unknown) {
		// a newer play() or pause() took over: not an error
		if (e instanceof DOMException && e.name === 'AbortError') return;
		player.playing = false;
		player.loading = false;
		// browsers only start audio after a tap, e.g. after the tablet reloaded
		if (e instanceof DOMException && e.name === 'NotAllowedError')
			autoplayHint = notify.info('Tap to keep listening', player.station?.name, {
				key: 'autoplay',
				duration: 0,
				action: { label: 'Play', run: () => (player.playing = true) }
			});
	}

	/** The stream failed or ended: tune in again a few times, then give up. */
	function broke() {
		if (!player.src) return;
		const src = player.src;
		if (retries++ < MAX_RETRIES) {
			player.loading = true;
			clearTimeout(retry);
			retry = setTimeout(() => {
				if (player.src !== src) return;
				audio.load();
				audio.play().catch(blocked);
			}, RETRY_MS);
			return;
		}
		retries = 0;
		player.playing = false;
		player.loading = false;
		notify.error(
			`${player.station?.name ?? 'The station'} cannot be played`,
			'The station did not answer or sent nothing to play. Try again later or pick another one.',
			{
				key: 'playback',
				duration: 0,
				action: { label: 'Retry', run: () => (player.playing = true) }
			}
		);
	}

	// lock screen and headset buttons
	$effect(() => {
		const station = player.station;
		if (!('mediaSession' in navigator) || !station) return;
		navigator.mediaSession.metadata = new MediaMetadata({
			title: station.name,
			artist: describe(station),
			artwork: player.logo ? [{ src: player.logo }] : []
		});
		navigator.mediaSession.setActionHandler('play', () => (player.playing = true));
		navigator.mediaSession.setActionHandler('pause', () => (player.playing = false));
		navigator.mediaSession.setActionHandler('stop', () => player.stop());
	});
</script>

<audio
	bind:this={audio}
	preload="none"
	onplaying={() => {
		retries = 0;
		player.loading = false;
		autoplayHint?.dismiss();
	}}
	onwaiting={() => player.src && (player.loading = true)}
	onerror={broke}
	onended={broke}
></audio>
