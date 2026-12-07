/**
 * Turns the wall tablet's screen off when nobody touched it for a while, and on again with a touch
 * or a notification. <ScreenOff> in the dashboard layout is the black screen.
 *
 * A web page cannot switch the backlight itself:
 * - The Tavla Android app (android/) has a JavaScript API that dims the
 *   backlight or switches the screen really off, and on again.
 * - Anywhere else the page goes black (on OLED panels that is as good as off).
 * Either way the page holds a screen wake lock, so only Tavla decides when the screen goes off
 * (with the timeout "never" it stays on) and the page can still wake up for a notification. In
 * the app it lets go while the screen is off, or the system's screen timeout could not run out.
 * The wake lock needs https (or localhost); without it the device sleeps by its own settings.
 */
import { browser } from '$app/env';
import { tavlaApp as app } from './tavla-app.js';

/** how long the black screen takes to fade in (<ScreenOff>) before the backlight goes off */
export const FADE_MS = 1000;

class ScreenState {
	/** the screen is off: the black screen fades in or covers everything */
	off = $state(false);
	/** the black screen has faded in completely */
	dark = $state(false);

	/** seconds without a touch before the screen goes off; 0 = never */
	#after = 0;
	#timer: ReturnType<typeof setTimeout> | undefined;
	#fade: ReturnType<typeof setTimeout> | undefined;
	#lock: WakeLockSentinel | undefined;
	#listening = false;
	/** how many things (e.g. a playing slideshow) keep the screen on right now */
	#holds = 0;

	/** Sets the timeout and starts the wait anew; 0 keeps the screen on. */
	setTimeout(seconds: number) {
		this.#after = seconds;
		this.#keepAwake();
		if (!seconds && this.off) this.wake();
		else this.#restart();
	}

	/**
	 * Keeps the screen on, whatever the timeout, until the returned function is called; e.g. while
	 * a slideshow plays. Fits an `$effect`: `$effect(() => screen.hold())`.
	 */
	hold() {
		this.#holds++;
		this.wake();
		let released = false;
		return () => {
			if (released) return;
			released = true;
			this.#holds--;
			this.#restart();
		};
	}

	/** Someone used the tablet: the wait starts over. Does nothing while the screen is off. */
	touched() {
		if (!this.off) this.#restart();
	}

	/** Turns the screen on, e.g. for a touch or a notification. */
	wake() {
		if (this.off) {
			clearTimeout(this.#fade);
			this.off = false;
			if (this.dark) app()?.turnScreenOn();
			this.dark = false;
			void this.#acquire();
		}
		this.#restart();
	}

	/** Turns the screen off now: the black screen fades in, then the backlight goes off too. */
	sleep() {
		clearTimeout(this.#timer);
		if (this.off) return;
		this.off = true;
		this.#fade = setTimeout(() => {
			this.dark = true;
			const tavla = app();
			if (!tavla) return;
			// the app switches the screen off with the system's screen timeout, which the page's
			// wake lock would hold off: the screen would only go dark
			void this.#lock?.release();
			this.#lock = undefined;
			tavla.turnScreenOff();
		}, FADE_MS);
	}

	#restart() {
		clearTimeout(this.#timer);
		if (browser && this.#after > 0 && !this.#holds)
			this.#timer = setTimeout(() => this.sleep(), this.#after * 1000);
	}

	/** Holds a wake lock while the page is shown; the browser drops it whenever the page is hidden. */
	#keepAwake() {
		if (!browser) return;
		void this.#acquire();
		if (this.#listening) return;
		this.#listening = true;
		document.addEventListener('visibilitychange', () => {
			if (document.visibilityState === 'visible' && !this.dark) void this.#acquire();
		});
		// the Tavla app: the power button turned the screen on again
		window.addEventListener('tavla:screenon', () => this.wake());
	}

	async #acquire() {
		if (this.#lock && !this.#lock.released) return;
		try {
			this.#lock = await navigator.wakeLock?.request('screen');
		} catch {
			// no https, power saving or no support: the device sleeps by its own settings
		}
	}
}

export const screen = new ScreenState();
