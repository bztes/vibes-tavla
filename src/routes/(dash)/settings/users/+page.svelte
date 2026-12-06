<script lang="ts">
	import {
		Grid3x3,
		KeyRound,
		LockKeyholeOpen,
		ShieldCheck,
		ShieldOff,
		Trash2,
		UserPlus
	} from '@lucide/svelte';
	import { getMe } from '#lib/remote/login.remote.js';
	import {
		createUser,
		deleteUser,
		listUsers,
		resetMfa,
		resetPassword,
		resetPin,
		setRole,
		setUserPin
	} from '#lib/remote/users.remote.js';
	import Badge from '#lib/components/ui/Badge.svelte';
	import Button from '#lib/components/ui/Button.svelte';
	import Card from '#lib/components/ui/Card.svelte';
	import Dialog from '#lib/components/ui/Dialog.svelte';
	import Field from '#lib/components/ui/Field.svelte';
	import Input from '#lib/components/ui/Input.svelte';
	import Segmented from '#lib/components/ui/Segmented.svelte';
	import { confirm } from '#lib/components/ui/confirm.svelte.js';
	import { toast } from '#lib/notifications.svelte.js';

	type Role = 'admin' | 'user';
	type Row = Awaited<ReturnType<typeof listUsers>>[number];

	const me = $derived(await getMe());
	const users = $derived(me.role === 'admin' ? await listUsers() : []);

	const roles = [
		{ value: 'user', label: 'User' },
		{ value: 'admin', label: 'Admin' }
	] satisfies { value: Role; label: string }[];

	let newRole = $state<Role>('user');

	const add = createUser.enhance(async ({ element, submit }) => {
		if (!(await submit())) return;
		if (!createUser.result?.created) return;
		toast.success(`${createUser.result.created} can log in now`);
		element.reset();
		newRole = 'user';
	});

	async function changeRole(u: Row, role: Role) {
		try {
			await setRole({ id: u.id, role });
		} catch (e) {
			toast.error('Could not change the role', e);
		}
	}

	async function remove(u: Row) {
		const ok = await confirm({
			title: `Delete ${u.username}?`,
			description: 'Every device logged in with this account is logged out.',
			confirmLabel: 'Delete'
		});
		if (!ok) return;
		try {
			await deleteUser(u.id);
		} catch (e) {
			toast.error('Could not delete the user', e);
		}
	}

	async function clearMfa(u: Row) {
		const ok = await confirm({
			title: `Turn off two-factor auth for ${u.username}?`,
			description: 'For a lost phone: logging in only needs the password until it is set up again.',
			confirmLabel: 'Turn off'
		});
		if (!ok) return;
		try {
			await resetMfa(u.id);
			toast.success(`Two-factor auth of ${u.username} is off`);
		} catch (e) {
			toast.error('Could not turn off two-factor auth', e);
		}
	}

	async function clearPin(u: Row) {
		const ok = await confirm({
			title: `Reset the PIN of ${u.username}?`,
			description:
				'For a forgotten PIN: their settings lock, and they choose a new PIN when they open them.',
			confirmLabel: 'Reset PIN'
		});
		if (!ok) return;
		try {
			await resetPin(u.id);
			toast.success(`${u.username} chooses a new PIN`);
		} catch (e) {
			toast.error('Could not reset the PIN', e);
		}
	}

	let resetFor = $state<Row | null>(null);
	let resetOpen = $state(false);
	let newPassword = $state('');
	let resetting = $state(false);

	function askReset(u: Row) {
		resetFor = u;
		newPassword = '';
		resetOpen = true;
	}

	async function doReset(e: SubmitEvent) {
		e.preventDefault();
		if (!resetFor) return;
		resetting = true;
		try {
			await resetPassword({ id: resetFor.id, password: newPassword });
			toast.success(`New password for ${resetFor.username}`, 'Their devices have to log in again.');
			resetOpen = false;
		} catch (err) {
			toast.error('Could not set the password', err);
		} finally {
			resetting = false;
		}
	}

	let pinFor = $state<Row | null>(null);
	let pinOpen = $state(false);
	let newPin = $state('');
	let settingPin = $state(false);

	function askPin(u: Row) {
		pinFor = u;
		newPin = '';
		pinOpen = true;
	}

	async function doSetPin(e: SubmitEvent) {
		e.preventDefault();
		if (!pinFor) return;
		settingPin = true;
		try {
			await setUserPin({ id: pinFor.id, pin: newPin });
			toast.success(`New PIN for ${pinFor.username}`, 'Their settings lock on all devices.');
			pinOpen = false;
		} catch (err) {
			toast.error('Could not set the PIN', err);
		} finally {
			settingPin = false;
		}
	}
</script>

<h1 class="text-2xl font-bold tracking-tight">Users</h1>

{#if me.role !== 'admin'}
	<Card class="border border-line">
		<p class="text-sm text-muted">Only admins can manage users.</p>
	</Card>
{:else}
	<Card
		class="border border-line"
		title="Accounts"
		description="Everyone who opens the dashboard logs in with one of these. Admins can manage users; settings also need each user's own PIN."
		flush
	>
		<ul class="mt-2 divide-y divide-line">
			{#each users as u (u.id)}
				<li class="flex flex-wrap items-center gap-3 px-5 py-3">
					<div class="flex min-w-0 flex-1 items-center gap-2">
						<span class="truncate font-medium">{u.username}</span>
						{#if u.id === me.id}<Badge>You</Badge>{/if}
						{#if u.role === 'admin'}<Badge tone="primary">Admin</Badge>{/if}
						{#if u.mfa}<Badge><ShieldCheck />2FA</Badge>{/if}
					</div>
					{#if u.id !== me.id}
						<div class="flex gap-1">
							<Button
								size="sm"
								variant="ghost"
								onclick={() => changeRole(u, u.role === 'admin' ? 'user' : 'admin')}
							>
								{u.role === 'admin' ? 'Make user' : 'Make admin'}
							</Button>
							<Button
								size="icon-sm"
								variant="ghost"
								aria-label="Set a new password"
								title="Set a new password"
								onclick={() => askReset(u)}
							>
								<KeyRound />
							</Button>
							<Button
								size="icon-sm"
								variant="ghost"
								aria-label="Set a new PIN"
								title="Set a new PIN"
								onclick={() => askPin(u)}
							>
								<Grid3x3 />
							</Button>
							{#if u.pinSet}
								<Button
									size="icon-sm"
									variant="ghost"
									aria-label="Reset PIN"
									title="Reset PIN"
									onclick={() => clearPin(u)}
								>
									<LockKeyholeOpen />
								</Button>
							{/if}
							{#if u.mfa}
								<Button
									size="icon-sm"
									variant="ghost"
									aria-label="Turn off two-factor auth"
									title="Turn off two-factor auth"
									onclick={() => clearMfa(u)}
								>
									<ShieldOff />
								</Button>
							{/if}
							<Button
								size="icon-sm"
								variant="danger-ghost"
								aria-label="Delete"
								title="Delete"
								onclick={() => remove(u)}
							>
								<Trash2 />
							</Button>
						</div>
					{/if}
				</li>
			{/each}
		</ul>
	</Card>

	<Card class="border border-line" title="Add user">
		<form class="grid max-w-sm gap-4" {...add}>
			<Field label="Username" for="new-user" issues={createUser.fields.username.issues()}>
				<Input
					id="new-user"
					{...createUser.fields.username.as('text')}
					autocomplete="off"
					autocapitalize="none"
					required
				/>
			</Field>
			<Field
				label="Password"
				for="new-pw"
				hint="At least 8 characters. They can change it on their account page."
				issues={createUser.fields._password.issues()}
			>
				<Input
					id="new-pw"
					{...createUser.fields._password.as('password')}
					autocomplete="new-password"
					required
				/>
			</Field>
			<input {...createUser.fields.role.as('hidden', newRole)} />
			<Segmented
				label="Role"
				options={roles}
				value={newRole}
				onchange={(r: Role) => (newRole = r)}
			/>
			<div>
				<Button type="submit" variant="primary" loading={!!createUser.pending}>
					<UserPlus /> Add user
				</Button>
			</div>
		</form>
	</Card>
{/if}

<Dialog
	bind:open={resetOpen}
	size="sm"
	title="New password for {resetFor?.username ?? ''}"
	description="All their devices are logged out."
>
	<form class="grid gap-4" onsubmit={doReset}>
		<Field label="New password" for="reset-pw" hint="At least 8 characters">
			<Input
				id="reset-pw"
				type="password"
				autocomplete="new-password"
				minlength={8}
				required
				bind:value={newPassword}
			/>
		</Field>
		<div class="flex justify-end gap-2">
			<Button variant="ghost" onclick={() => (resetOpen = false)}>Cancel</Button>
			<Button type="submit" variant="primary" loading={resetting}>Set password</Button>
		</div>
	</form>
</Dialog>

<Dialog
	bind:open={pinOpen}
	size="sm"
	title="New PIN for {pinFor?.username ?? ''}"
	description="Their settings lock on all devices until they enter the new PIN."
>
	<form class="grid gap-4" onsubmit={doSetPin}>
		<Field label="New PIN" for="set-pin" hint="4 to 8 digits">
			<Input
				id="set-pin"
				type="password"
				inputmode="numeric"
				autocomplete="off"
				pattern={'\\d{4,8}'}
				required
				bind:value={newPin}
			/>
		</Field>
		<div class="flex justify-end gap-2">
			<Button variant="ghost" onclick={() => (pinOpen = false)}>Cancel</Button>
			<Button type="submit" variant="primary" loading={settingPin}>Set PIN</Button>
		</div>
	</form>
</Dialog>
