/**
 * The wall clock to the minute, shared by everything that shows it. Ticks at the start of each
 * minute, and only while something on screen reads it.
 */
import { createSubscriber } from 'svelte/reactivity';

const subscribe = createSubscriber((update) => {
	let timer: ReturnType<typeof setTimeout>;
	const tick = () => {
		update();
		timer = setTimeout(tick, 60_000 - (Date.now() % 60_000));
	};
	timer = setTimeout(tick, 60_000 - (Date.now() % 60_000));
	return () => clearTimeout(timer);
});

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
