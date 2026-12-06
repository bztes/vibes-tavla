/**
 * The wall clock to the minute, shared by everything that shows it. Ticks at the start of each
 * minute, and only while something on screen reads it.
 */
import { createSubscriber } from 'svelte/reactivity';

/** A subscriber that updates at each multiple of `ms`, only while something on screen reads it. */
function ticker(ms: number) {
	return createSubscriber((update) => {
		let timer: ReturnType<typeof setTimeout>;
		const next = () => {
			timer = setTimeout(
				() => {
					update();
					next();
				},
				ms - (Date.now() % ms)
			);
		};
		next();
		return () => clearTimeout(timer);
	});
}

const subscribe = ticker(60_000);
/** Updates each second while read: for countdowns. */
export const everySecond = ticker(1000);

const timeFormat = new Intl.DateTimeFormat([], { hour: '2-digit', minute: '2-digit' });
/** A time of day, e.g. 14:05 */
export const timeLabel = (t: number) => timeFormat.format(t);
const dateFormat = new Intl.DateTimeFormat([], { weekday: 'long', day: 'numeric', month: 'long' });

export const clock = {
	/** epoch ms, updated each minute */
	get now() {
		subscribe();
		return Date.now();
	},
	/** e.g. 14:05 */
	get time() {
		subscribe();
		return timeLabel(Date.now());
	},
	/** e.g. Sunday, 29 November */
	get date() {
		subscribe();
		return dateFormat.format(Date.now());
	}
};

/** the first day of the week in the tablet's locale: 0 Sunday … 6 Saturday */
export function firstWeekday() {
	try {
		const locale = new Intl.Locale(navigator.language) as Intl.Locale & {
			getWeekInfo?: () => { firstDay: number };
			weekInfo?: { firstDay: number };
		};
		return ((locale.getWeekInfo?.() ?? locale.weekInfo)?.firstDay ?? 1) % 7;
	} catch {
		return 1;
	}
}
