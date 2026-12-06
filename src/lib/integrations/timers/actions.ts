import { notifier } from '#lib/notifications.svelte.js';
import type { ConnectionInfo } from '../types';
import { addTimer, alarmAct, putAlarm, removePreset, timerAct } from './timers.remote';

type TimerAction = Parameters<typeof timerAct>[0]['action'];
type AlarmInput = Omit<Parameters<typeof putAlarm>[0], 'id'>;

/** What can be done to the timers and alarms of a connection; a failure shows as a toast. */
export function timerActions(connection: () => ConnectionInfo) {
	async function run(p: () => Promise<unknown>, failed: string) {
		try {
			await p();
			return true;
		} catch (e) {
			notifier(connection()).error(failed, e);
			return false;
		}
	}
	const id = () => connection().id;

	return {
		start: (label: string, duration: number) =>
			run(() => addTimer({ id: id(), label, duration }), 'Could not start the timer'),
		timer: (timer: string, action: TimerAction) =>
			run(() => timerAct({ id: id(), timer, action }), 'Could not change the timer'),
		forget: (label: string) =>
			run(() => removePreset({ id: id(), label }), 'Could not remove the timer'),
		saveAlarm: (alarm: AlarmInput) =>
			run(() => putAlarm({ id: id(), ...alarm }), 'Could not save the alarm'),
		alarm: (alarm: string, action: 'stop' | 'snooze' | 'delete') =>
			run(() => alarmAct({ id: id(), alarm, action }), 'Could not change the alarm')
	};
}
