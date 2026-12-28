<script lang="ts">
	import { Check, Download, Monitor, Moon, Sun } from '@lucide/svelte';
	import { getApkDownload, getDeviceSettings } from '#lib/remote/settings.remote.js';
	import { setDeviceSettings } from '#lib/remote/devices.remote.js';
	import { page } from '$app/state';
	import { theme } from '#lib/theme.svelte.js';
	import { toast } from '#lib/notifications.svelte.js';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import QrCode from '#lib/components/ui/QrCode.svelte';
	import Segmented from '#lib/components/ui/Segmented.svelte';
	import {
		AMBIENT_AFTER,
		afterLabel,
		HOME_AFTER,
		SCHEMES,
		SCREEN_OFF_AFTER,
		type AmbientAfter,
		type HomeAfter,
		type SchemeId,
		type ScreenOffAfter,
		type ThemeChoice
	} from '#lib/types.js';

	const {
		theme: current,
		scheme: currentScheme,
		ambientAfter,
		homeAfter,
		screenOffAfter
	} = $derived(await getDeviceSettings());
	const apkDownload = $derived(await getApkDownload(page.url.origin));

	/** Saves a setting of this tablet; `failed` is the toast when that does not work. */
	async function save(patch: Parameters<typeof setDeviceSettings>[0], failed: string) {
		try {
			await setDeviceSettings(patch);
		} catch (e) {
			toast.error(failed, e);
		}
	}

	const options = [
		{
			value: 'system',
			label: 'System',
			icon: Monitor,
			preview: 'linear-gradient(135deg, #fff 50%, #1b1917 50%)'
		},
		{
			value: 'light',
			label: 'Light',
			icon: Sun,
			preview: 'linear-gradient(90deg, #e7e5e4 0 26%, #fff 26%)'
		},
		{
			value: 'dark',
			label: 'Dark',
			icon: Moon,
			preview: 'linear-gradient(90deg, #2a2723 0 26%, #1b1917 26%)'
		}
	] satisfies { value: ThemeChoice; label: string; icon: unknown; preview: string }[];

	async function choose(value: ThemeChoice) {
		const before = current;
		theme.use(value);
		try {
			await setDeviceSettings({ theme: value });
		} catch (e) {
			theme.use(before);
			toast.error('Could not save the theme', e);
		}
	}

	async function chooseScheme(value: SchemeId) {
		const before = currentScheme;
		theme.useScheme(value);
		try {
			await setDeviceSettings({ scheme: value });
		} catch (e) {
			theme.useScheme(before);
			toast.error('Could not save the color scheme', e);
		}
	}
</script>

<h1 class="text-2xl font-bold tracking-tight">Appearance</h1>

<Card
	class="border border-line"
	title="Theme"
	description="For you on this tablet. System follows the light or dark setting of the device."
>
	<div class="grid grid-cols-3 gap-3">
		{#each options as o (o.value)}
			<button
				class={[
					'grid gap-2 rounded-2xl border bg-surface p-2 text-left transition-colors',
					current === o.value
						? 'border-primary ring-1 ring-primary'
						: 'border-line hover:border-muted'
				]}
				aria-pressed={current === o.value}
				onclick={() => choose(o.value)}
			>
				<span class="block h-16 rounded-xl border border-line" style:background={o.preview}></span>
				<span class="flex items-center gap-1.5 px-1 pb-0.5 text-sm font-medium">
					<o.icon class="size-4" />
					{o.label}
				</span>
			</button>
		{/each}
	</div>
</Card>

<Card
	class="border border-line"
	title="Color scheme"
	description="For you on this tablet. Accent color for buttons, highlights and controls."
>
	<div class="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-3">
		{#each SCHEMES as s (s.id)}
			{const active = $derived(currentScheme === s.id)}
			<button
				data-scheme={s.id}
				class={[
					'grid justify-items-center gap-2 rounded-2xl border bg-surface p-3 transition-colors',
					active ? 'border-primary ring-1 ring-primary' : 'border-line hover:border-muted'
				]}
				aria-pressed={active}
				onclick={() => chooseScheme(s.id)}
			>
				<span
					class="grid size-10 place-items-center rounded-full bg-accent-500 text-white shadow-inner ring-4 ring-accent-200 dark:ring-accent-900"
				>
					{#if active}<Check class="size-5" />{/if}
				</span>
				<span class="text-sm font-medium">{s.label}</span>
			</button>
		{/each}
	</div>
</Card>

<Card
	class="border border-line"
	title="Ambient screen"
	description="For you on this tablet. When nobody touches it for this long, it shows the ambient screen."
>
	<Segmented
		label="Ambient screen after"
		options={AMBIENT_AFTER.map((s) => ({ value: s, label: afterLabel(s) }))}
		value={ambientAfter}
		onchange={(s: AmbientAfter) =>
			save({ ambientAfter: s }, 'Could not save the ambient screen setting')}
	/>
</Card>

<Card
	class="border border-line"
	title="Home screen"
	description="For you on this tablet. When nobody touches it for this long, it goes back to the home screen, behind the ambient screen if that shows. The apps stay as they were."
>
	<Segmented
		label="Home screen after"
		options={HOME_AFTER.map((s) => ({ value: s, label: afterLabel(s) }))}
		value={homeAfter}
		onchange={(s: HomeAfter) => save({ homeAfter: s }, 'Could not save the home screen setting')}
	/>
</Card>

<Card
	class="border border-line"
	title="Screen"
	description="For you on this tablet. When nobody touches it for this long, its screen turns off."
>
	<Segmented
		label="Screen off after"
		options={SCREEN_OFF_AFTER.map((s) => ({ value: s, label: afterLabel(s) }))}
		value={screenOffAfter}
		onchange={(s: ScreenOffAfter) =>
			save({ screenOffAfter: s }, 'Could not save the screen setting')}
	/>
</Card>

{#if apkDownload}
	<Card
		class="border border-line"
		title="Android app"
		description="Shows Tavla full screen on an Android tablet and turns its screen off with the setting above. Scan the code with the tablet or open the link there, then install the downloaded file."
	>
		<div class="grid items-center gap-5 sm:grid-cols-[8rem_1fr]">
			<QrCode svg={apkDownload.qr} />
			<div class="grid content-start gap-2 text-sm">
				<Button variant="primary" href={apkDownload.url} download="tavla.apk" class="w-fit">
					<Download />
					Download tavla.apk
				</Button>
				<code class="font-mono text-xs break-all text-muted select-all">{apkDownload.url}</code>
				<p class="mt-2 text-muted">On first start the app asks for the server address. Enter:</p>
				<code class="font-mono text-base break-all select-all">{page.url.origin}</code>
			</div>
		</div>
	</Card>
{/if}
