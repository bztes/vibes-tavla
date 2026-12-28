<!--
	One photo or video full screen; swipe or the arrows go through the list. Played (the slideshow), it goes on to
	the next photo by itself, skipping videos, and keeps the screen on. A tap shows or hides the buttons.
	A photo can be pinned to the picture frame.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { fade } from 'svelte/transition';
	import { ChevronLeft, ChevronRight, Pause, Pin, PinOff, Play, X } from '@lucide/svelte';
	import { screen } from '#lib/screen.svelte.js';
	import Button from '#lib/components/ui/Button.svelte';
	import OutputButton from '#lib/services/output/OutputButton.svelte';
	import { remote, type OutputTarget, type RemoteStatus } from '#lib/services/output/index.js';
	import { notifier, toast } from '#lib/notifications.svelte.js';
	import { liveFrame } from '../frame.svelte';
	import { pinSinglePhoto, unpinSinglePhoto } from '../immich.remote';
	import { formatDay, photoUrl, type Photo } from '../types';

	interface Props {
		connection: string;
		photos: Photo[];
		/** the album they are from, shown under the date */
		album?: string;
		index: number;
		onclose: () => void;
		/** the last few photos are shown: load more */
		onnearend?: () => void;
	}

	let { connection, photos, album, index = $bindable(), onclose, onnearend }: Props = $props();

	/** how long each photo is shown while playing */
	const SECONDS = 12;

	const photo = $derived(photos[index]);
	let playing = $state(false);
	/** the buttons and the date */
	let chrome = $state(true);
	/** bumped by a touch: the buttons stay a while longer */
	let touched = $state(0);

	$effect(() => {
		// untracked: loading more changes state the caller reads
		if (index >= photos.length - 3) untrack(() => onnearend?.());
	});

	/** where playing goes next: round to the first after the last, skipping videos */
	const upcoming = $derived.by(() => {
		for (let i = 1; i <= photos.length; i++) {
			const to = (index + i) % photos.length;
			if (!photos[to].video) return to;
		}
	});

	// the neighbours load while this one is looked at; while playing, the one that comes next
	$effect(() => {
		const near = playing ? [photos[upcoming ?? -1]] : [photos[index + 1], photos[index - 1]];
		for (const p of near) {
			if (p && !p.video) new Image().src = photoUrl(connection, p.id, 'preview');
		}
	});

	const go = (step: number) => {
		const to = index + step;
		if (to >= 0 && to < photos.length) index = to;
	};

	function next() {
		if (upcoming !== undefined) index = upcoming;
	}

	function toggle() {
		playing = !playing;
		if (playing && photo?.video) next();
		poke();
	}

	function poke() {
		chrome = true;
		touched++;
	}

	// the screen stays on while the photos play; paused, it goes off after the usual time
	$effect(() => {
		if (playing) return screen.hold();
	});

	// a boolean, so more photos loading does not restart the count
	const several = $derived(photos.length > 1);

	$effect(() => {
		// counts anew from each photo
		void index;
		if (!playing || screen.off || !several) return;
		const id = setTimeout(next, SECONDS * 1000);
		return () => clearTimeout(id);
	});

	// while playing the buttons go away after a while
	$effect(() => {
		void touched;
		if (!playing || !chrome) return;
		const id = setTimeout(() => (chrome = false), 5000);
		return () => clearTimeout(id);
	});

	const frame = liveFrame(() => connection);
	const pinned = $derived(!!photo && !!frame.current?.single.some((p) => p.id === photo.id));
	/** a change is on its way: further taps wait for it */
	let pinning = false;

	async function togglePin() {
		if (!photo || pinning) return;
		const changed = photo;
		const input = { connection, photo: changed.id };
		const unpin = pinned;
		pinning = true;
		poke();
		try {
			// shown at once; the frame the command brings back replaces it
			await (unpin ? unpinSinglePhoto(input) : pinSinglePhoto(input)).updates(
				frame.withOverride((f) => {
					if (!f) return f;
					const others = f.single.filter((p) => p.id !== changed.id);
					return { ...f, single: unpin ? others : [changed, ...others] };
				})
			);
		} catch (e) {
			toast.error(unpin ? 'Could not unpin the photo' : 'Could not pin the photo', e, {
				key: `pin:${input.photo}`
			});
		} finally {
			pinning = false;
		}
	}

	/** the target that shows the photos too; null: only this tablet */
	let output = $state<OutputTarget | null>(null);
	/** how long a photo has to stay before the target gets it, so swiping through does not flood it */
	const SEND_AFTER_MS = 600;

	$effect(() => {
		const target = output;
		const p = photo;
		if (!target || !p) return;
		const id = setTimeout(() => {
			remote
				.send(target, {
					connection,
					kind: p.video ? 'video' : 'preview',
					item: p.id,
					title: p.name ?? formatDay(p.takenAt)
				})
				.catch((e) =>
					notifier(target.connection).error(`Could not show it on ${target.name}`, e, {
						key: 'output'
					})
				);
		}, SEND_AFTER_MS);
		return () => clearTimeout(id);
	});

	/** the target's state while it plays a video of this lightbox; undefined: no video on a target */
	let outputState = $derived<RemoteStatus['state'] | undefined>(
		output && photo?.video ? 'loading' : undefined
	);
	const outputPlaying = $derived(outputState === 'playing' || outputState === 'loading');

	// follows the video on the target, so its button shows play or pause
	$effect(() => {
		const target = output;
		const p = photo;
		if (!target || !p?.video) return;
		const update = async () => {
			const s = await remote.status(target).catch(() => undefined);
			if (output !== target || photo !== p) return;
			outputState = s && remote.has(s, connection, p.id) ? s.state : 'loading';
		};
		return remote.follow(target, () => void update());
	});

	function toggleOutput() {
		if (!output) return;
		outputState = outputPlaying ? 'paused' : 'playing';
		void remote.control(output, { do: outputState === 'playing' ? 'play' : 'pause' });
	}

	function stopOutput() {
		const target = output;
		if (target) void remote.stop(target);
	}

	// closed: the target stops showing the photos
	$effect(() => stopOutput);

	/**
	 * A removed video keeps downloading until the browser collects it: dropping its source ends the
	 * download when the video closes.
	 */
	function releaseOnDestroy(video: HTMLVideoElement) {
		return () => {
			video.pause();
			video.removeAttribute('src');
			video.load();
		};
	}

	let startX: number | undefined;
</script>

<svelte:window
	onkeydown={(e: KeyboardEvent) => {
		if (e.key === 'Escape') onclose();
		else if (e.key === 'ArrowRight') go(1);
		else if (e.key === 'ArrowLeft') go(-1);
		else if (e.key === ' ') toggle();
	}}
/>

<div
	class="fixed inset-0 z-[45] animate-fade-in overflow-hidden bg-black text-white select-none"
	role="dialog"
	aria-modal="true"
	aria-label={photo?.name ?? 'Photo'}
>
	<div
		class="absolute inset-0 touch-pan-y"
		onpointerdown={(e) => (startX = e.clientX)}
		onpointerup={(e) => {
			if (startX === undefined) return;
			const dx = e.clientX - startX;
			startX = undefined;
			if (Math.abs(dx) > 60) go(dx < 0 ? 1 : -1);
			else if (Math.abs(dx) < 10 && !(e.target as Element).closest('button, video')) {
				if (chrome) chrome = false;
				else poke();
			}
		}}
		role="presentation"
	>
		{#if photo}
			{#key photo.id}
				{const src = $derived(photoUrl(connection, photo.id, 'preview'))}
				<div class="absolute inset-0" transition:fade={{ duration: playing ? 1200 : 150 }}>
					{#if photo.video && !output}
						<!-- svelte-ignore a11y_media_has_caption, a11y_autoplay -->
						<video
							src={photoUrl(connection, photo.id, 'video')}
							poster={src}
							class="absolute inset-0 size-full object-contain"
							controls
							autoplay
							playsinline
							{@attach releaseOnDestroy}
						></video>
					{:else}
						<!-- a blurred copy fills what the photo leaves empty; the small thumb is enough for a blur -->
						<img
							src={photoUrl(connection, photo.id, 'thumb')}
							alt=""
							aria-hidden="true"
							class="absolute inset-0 size-full scale-110 object-cover opacity-60 blur-2xl"
							draggable="false"
						/>
						<img
							{src}
							alt={photo.name ?? ''}
							class="absolute inset-0 size-full object-contain"
							draggable="false"
						/>
					{/if}
				</div>
			{/key}
			{#if output && outputState}
				<!-- the video plays on the target: its play and pause, always in reach -->
				<div
					class="pointer-events-none absolute inset-0 grid place-items-center"
					transition:fade={{ duration: 150 }}
				>
					<div class="grid justify-items-center gap-3">
						<Button
							size="icon-lg"
							class="pointer-events-auto size-20 bg-black/50 text-white hover:bg-black/70 [&_svg]:size-9"
							aria-label={outputPlaying ? `Pause on ${output.name}` : `Play on ${output.name}`}
							onclick={toggleOutput}
						>
							{#if outputPlaying}<Pause />{:else}<Play />{/if}
						</Button>
						<span class="rounded-full bg-black/50 px-3 py-1 text-sm text-white/80">
							{outputState === 'loading'
								? 'Starting on'
								: outputPlaying
									? 'Playing on'
									: 'Paused on'}
							{output.name}
						</span>
					</div>
				</div>
			{/if}
		{/if}

		{#if chrome}
			<div transition:fade={{ duration: 150 }}>
				{#if index > 0}
					<Button
						size="icon-lg"
						class="absolute top-1/2 left-3 -translate-y-1/2 bg-black/40 text-white hover:bg-black/60"
						aria-label="Previous"
						onclick={() => {
							go(-1);
							poke();
						}}
					>
						<ChevronLeft />
					</Button>
				{/if}
				{#if index < photos.length - 1}
					<Button
						size="icon-lg"
						class="absolute top-1/2 right-3 -translate-y-1/2 bg-black/40 text-white hover:bg-black/60"
						aria-label="Next"
						onclick={() => {
							go(1);
							poke();
						}}
					>
						<ChevronRight />
					</Button>
				{/if}
			</div>
		{/if}
	</div>

	<!-- over the photo, so it can use the whole screen -->
	{#if chrome}
		<header
			class="absolute inset-x-0 top-0 flex items-center gap-3 bg-gradient-to-b from-black/60 to-transparent p-3 pb-8"
			transition:fade={{ duration: 150 }}
		>
			<div class="min-w-0 flex-1 px-2">
				<p class="truncate font-medium">{formatDay(photo?.takenAt)}</p>
				{#if album}<p class="truncate text-xs text-white/60">{album}</p>{/if}
			</div>
			<span class="text-sm text-white/60 tabular-nums">{index + 1} / {photos.length}</span>
			{#if photo && !photo.video}
				<Button
					size="icon"
					class="bg-white/10 hover:bg-white/20 {pinned ? 'text-primary' : 'text-white'}"
					aria-label={pinned ? 'Unpin from the picture frame' : 'Pin to the picture frame'}
					aria-pressed={pinned}
					onclick={togglePin}
				>
					{#if pinned}<PinOff />{:else}<Pin />{/if}
				</Button>
			{/if}
			<OutputButton
				kind="image"
				target={output}
				class="bg-white/10 hover:bg-white/20 {output ? 'text-primary' : 'text-white'}"
				onpick={(t: OutputTarget | null) => {
					stopOutput();
					output = t;
					poke();
				}}
			/>
			{#if photos.length > 1}
				<Button
					size="icon"
					class="bg-white/10 text-white hover:bg-white/20"
					aria-label={playing ? 'Pause' : 'Play'}
					onclick={toggle}
				>
					{#if playing}<Pause />{:else}<Play />{/if}
				</Button>
			{/if}
			<Button
				size="icon"
				class="bg-white/10 text-white hover:bg-white/20"
				aria-label="Close"
				onclick={onclose}
			>
				<X />
			</Button>
		</header>
	{/if}
</div>
