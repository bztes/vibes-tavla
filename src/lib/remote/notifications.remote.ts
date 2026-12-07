import * as v from 'valibot';
import { command, query } from '$app/server';
import { currentDevice } from '#lib/server/device.js';
import { closeNotification, notificationsOn } from '#lib/server/notifications.js';

/** The open notifications of the connections shown on this device. */
export const getNotifications = query(() => notificationsOn(currentDevice()));

/** Someone closed a notification on this tablet: it closes on all (they learn of it by an event). */
export const dismissNotification = command(v.string(), (id) => closeNotification(id));
