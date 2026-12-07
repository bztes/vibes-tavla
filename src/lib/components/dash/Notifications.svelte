<!--
	The notifications the server holds (see `#lib/server/notifications`), as toasts that stay until
	someone closes one: on any tablet, which closes it on all. Lives in the dashboard layout.
-->
<script lang="ts">
	import { untrack } from 'svelte';
	import { goto } from '$app/navigation';
	import { notifier, type ToastHandle } from '#lib/notifications.svelte.js';
	import { refreshOn } from '#lib/server-events.js';
	import { dismissNotification, getNotifications } from '#lib/remote/notifications.remote.js';
	import { poll } from '#lib/integrations/poll.svelte.js';
	import type { ConnectionInfo, NotificationInfo } from '#lib/integrations/types.js';

	/** the connections shown on this tablet */
	let { connections }: { connections: ConnectionInfo[] } = $props();

	/** in case an event of the server was missed; the events bring changes at once */
	const POLL_MS = 60_000;

	const query = getNotifications();
	// polled while the screen is off too: a notification turns it on
	poll(() => query, POLL_MS, { background: true });
	$effect(() => refreshOn('notifications', () => query));

	/** the toasts shown here, by notification, with the version each shows */
	// not state: only the handles live here
	// eslint-disable-next-line svelte/prefer-svelte-reactivity
	const shown = new Map<string, { at: number; toast: ToastHandle }>();
	/** what is open when the page loads rang before: it shows without a chime */
	let loaded = false;

	/** a notification's link: a path of the dashboard the server made, resolved already */
	// eslint-disable-next-line svelte/no-navigation-without-resolve
	const go = (href: string) => goto(href);

	function show(connection: ConnectionInfo, n: NotificationInfo, silent: boolean) {
		return notifier(connection).notify({
			tone: 'info',
			title: n.title,
			description: n.description ?? undefined,
			image: n.image ?? undefined,
			action: n.action ? { label: n.action.label, run: () => go(n.action!.href) } : undefined,
			key: `notification:${n.id}`,
			duration: 0,
			silent,
			// closed on all tablets; it stays gone here even while the server is away
			onclose: () => void dismissNotification(n.id).catch(() => {})
		});
	}

	$effect(() => {
		const list = query.current;
		const byId = new Map(connections.map((c) => [c.id, c]));
		if (!list) return;
		// untracked: a toast changes the toasts, which must not run this again
		untrack(() => {
			const silent = !loaded;
			loaded = true;
			const open = new Set(list.map((n) => n.id));
			for (const [id, s] of shown) {
				if (open.has(id)) continue;
				s.toast.dismiss();
				shown.delete(id);
			}
			for (const n of list) {
				const connection = byId.get(n.connection);
				if (!connection || shown.get(n.id)?.at === n.updatedAt) continue;
				shown.set(n.id, { at: n.updatedAt, toast: show(connection, n, silent) });
			}
		});
	});
</script>
