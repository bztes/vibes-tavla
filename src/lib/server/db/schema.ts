import {
	type AnySQLiteColumn,
	foreignKey,
	index,
	integer,
	primaryKey,
	sqliteTable,
	text,
	uniqueIndex
} from 'drizzle-orm/sqlite-core';
import {
	DEVICE_DEFAULTS,
	type AmbientAfter,
	type HomeAfter,
	type SchemeId,
	type ScreenOffAfter,
	type ThemeChoice
} from '#lib/types.js';
import type { NotificationAction } from '#lib/integrations/types.js';

const id = () =>
	text('id')
		.primaryKey()
		.$defaultFn(() => crypto.randomUUID());

const createdAt = () =>
	integer('created_at', { mode: 'timestamp_ms' })
		.notNull()
		.$defaultFn(() => new Date());

/** A connected service (Vibes Materia hub, Subsonic server …) shown as a view in the dock. */
export const connection = sqliteTable('connection', {
	id: id(),
	/** id of an integration, as it registers itself (`#lib/services/integration`) */
	integration: text('integration').notNull(),
	name: text('name').notNull(),
	/** key of an icon in `#lib/icons.ts` */
	icon: text('icon').notNull().default('globe'),
	/** who added it: they and admins change it; none once the user is gone (then only admins) */
	ownerId: text('owner_id').references((): AnySQLiteColumn => user.id, { onDelete: 'set null' }),
	/** position in the dock, ascending */
	sort: integer('sort').notNull().default(0),
	/** connection settings of the integration, secrets included: never sent to the browser */
	config: text('config', { mode: 'json' }).$type<Record<string, unknown>>().notNull(),
	/**
	 * Whatever the integration keeps between requests (pinned albums …), shape up to it: see
	 * `#lib/server/integrations/state.ts`. Never sent to the browser as is.
	 */
	state: text('state', { mode: 'json' }).$type<Record<string, unknown>>().notNull().default({}),
	createdAt: createdAt()
});

/** Key/value settings. Values are JSON. */
export const setting = sqliteTable('setting', {
	key: text('key').primaryKey(),
	value: text('value').notNull()
});

/** A login for the dashboard. Admins manage users; settings also need the user's own PIN. */
export const user = sqliteTable('user', {
	id: id(),
	/** lower case */
	username: text('username').notNull().unique(),
	/** scrypt hash, see `hashSecret` */
	passwordHash: text('password_hash').notNull(),
	/** scrypt hash of the PIN that unlocks settings; null until the user chooses one */
	pinHash: text('pin_hash'),
	role: text('role', { enum: ['admin', 'user'] })
		.notNull()
		.default('user'),
	createdAt: createdAt()
});

/** Logins. `id` is the sha256 of the cookie token. */
export const session = sqliteTable(
	'session',
	{
		id: text('id').primaryKey(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		expiresAt: integer('expires_at', { mode: 'timestamp_ms' }).notNull(),
		/** 'mfa' = password ok, second factor still missing */
		stage: text('stage', { enum: ['full', 'mfa'] })
			.notNull()
			.default('full'),
		/** wrong second-factor codes entered in this (pending) session */
		mfaFailures: integer('mfa_failures').notNull().default(0)
	},
	(t) => [index('session_user').on(t.userId)]
);

/**
 * A tablet or browser, known by its long-lived cookie (see `#lib/server/device.ts`). Added on the
 * first request with a login. Its settings are per user, see `userDevice`.
 */
export const device = sqliteTable('device', {
	id: id(),
	/** sha256 of the cookie token */
	tokenHash: text('token_hash').notNull().unique(),
	/** "Kitchen tablet"; at first the browser and system, e.g. "Chrome on Android" */
	name: text('name').notNull(),
	createdAt: createdAt()
});

/** The settings of a user on a device: another user on the same tablet has their own. */
export const userDevice = sqliteTable(
	'user_device',
	{
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		deviceId: text('device_id')
			.notNull()
			.references(() => device.id, { onDelete: 'cascade' }),
		/** settings are unlocked with the user's PIN until then */
		unlockedUntil: integer('unlocked_until', { mode: 'timestamp_ms' }),
		// the settings, see `DeviceSettings`
		ambientAfter: integer('ambient_after')
			.$type<AmbientAfter>()
			.notNull()
			.default(DEVICE_DEFAULTS.ambientAfter),
		homeAfter: integer('home_after')
			.$type<HomeAfter>()
			.notNull()
			.default(DEVICE_DEFAULTS.homeAfter),
		screenOffAfter: integer('screen_off_after')
			.$type<ScreenOffAfter>()
			.notNull()
			.default(DEVICE_DEFAULTS.screenOffAfter),
		theme: text('theme').$type<ThemeChoice>().notNull().default(DEVICE_DEFAULTS.theme),
		scheme: text('scheme').$type<SchemeId>().notNull().default(DEVICE_DEFAULTS.scheme),
		/** updated at most hourly, see `useDevice` */
		lastSeenAt: integer('last_seen_at', { mode: 'timestamp_ms' }).notNull()
	},
	(t) => [
		primaryKey({ columns: [t.userId, t.deviceId] }),
		index('user_device_device').on(t.deviceId)
	]
);

export type TotpData = { secret: string; lastStep: number };
/** sha256 of a one-time recovery code */
export type RecoveryData = { hash: string };

/** Login credentials besides the password (TOTP, recovery codes). */
export const credential = sqliteTable(
	'credential',
	{
		id: id(),
		userId: text('user_id')
			.notNull()
			.references(() => user.id, { onDelete: 'cascade' }),
		/** totp_pending = setup started but not confirmed with a code yet */
		type: text('type', { enum: ['totp', 'totp_pending', 'recovery'] }).notNull(),
		data: text('data', { mode: 'json' }).$type<TotpData | RecoveryData>().notNull(),
		createdAt: createdAt(),
		lastUsedAt: integer('last_used_at', { mode: 'timestamp_ms' })
	},
	(t) => [index('credential_user_type_idx').on(t.userId, t.type)]
);

/** A connection a user sees on a device; without a row it is hidden there. */
export const userDeviceConnection = sqliteTable(
	'user_device_connection',
	{
		userId: text('user_id').notNull(),
		deviceId: text('device_id').notNull(),
		connectionId: text('connection_id')
			.notNull()
			.references(() => connection.id, { onDelete: 'cascade' })
	},
	(t) => [
		primaryKey({ columns: [t.userId, t.deviceId, t.connectionId] }),
		foreignKey({
			columns: [t.userId, t.deviceId],
			foreignColumns: [userDevice.userId, userDevice.deviceId]
		}).onDelete('cascade'),
		index('user_device_connection_connection').on(t.connectionId)
	]
);

/**
 * A notification that is open on every device that shows its connection, until someone closes it
 * on one of them (see `#lib/server/notifications.ts`).
 */
export const notification = sqliteTable(
	'notification',
	{
		id: id(),
		connectionId: text('connection_id')
			.notNull()
			.references(() => connection.id, { onDelete: 'cascade' }),
		/** what it is about, unique within the connection, e.g. `reminder:<event>|<at>` */
		key: text('key').notNull(),
		title: text('title').notNull(),
		description: text('description'),
		/** URL of a picture shown in place of the icon, e.g. a new photo */
		image: text('image'),
		/** where a tap on it leads */
		action: text('action', { mode: 'json' }).$type<NotificationAction>(),
		/** the integration's own, to change it later (see `openNotification`); tablets do not get it */
		data: text('data', { mode: 'json' }).$type<Record<string, unknown>>(),
		createdAt: createdAt(),
		/** when it was opened or last changed: a tablet rings again for a newer one */
		updatedAt: integer('updated_at', { mode: 'timestamp_ms' })
			.notNull()
			.$defaultFn(() => new Date())
	},
	(t) => [uniqueIndex('notification_connection_key').on(t.connectionId, t.key)]
);
