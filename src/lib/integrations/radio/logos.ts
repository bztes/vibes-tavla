/**
 * Loads the stations' logos a few at a time. A browser opens only some six connections to the
 * dashboard; many logos come from slow servers, and would hold them all while the lists wait.
 */
const TIMEOUT_MS = 8_000;
const TRIES = 2;

let free = 3;
const waiting: (() => void)[] = [];

/** Runs `job` once one of the few slots is free. */
async function inSlot<T>(job: () => Promise<T>) {
	if (free) free--;
	else await new Promise<void>((resolve) => waiting.push(resolve));
	try {
		return await job();
	} finally {
		const next = waiting.shift();
		if (next) next();
		else free++;
	}
}

/** Loads `url` into the image; resolves with whether it worked before `signal` aborted. */
const load = (img: HTMLImageElement, url: string, signal: AbortSignal) =>
	new Promise<boolean>((resolve) => {
		if (signal.aborted) return resolve(false);
		img.onload = () => resolve(true);
		img.onerror = () => resolve(false);
		signal.onabort = () => {
			// without an address the browser drops the request, which frees the connection
			if (!img.complete) img.removeAttribute('src');
			resolve(false);
		};
		img.src = url;
	});

/** Loads `url` into an image once it comes into view; `onloaded` tells whether it is there. */
export const loadLogo =
	(url: string, onloaded: (loaded: boolean) => void) => (img: HTMLImageElement) => {
		const gone = new AbortController();
		onloaded(false);
		async function start() {
			for (let i = 0; i < TRIES && !gone.signal.aborted; i++) {
				const loaded = await inSlot(() =>
					load(img, url, AbortSignal.any([gone.signal, AbortSignal.timeout(TIMEOUT_MS)]))
				);
				if (loaded) return onloaded(true);
			}
		}
		const io = new IntersectionObserver((entries) => {
			if (!entries.some((e) => e.isIntersecting)) return;
			io.disconnect();
			void start();
		});
		io.observe(img);
		return () => {
			io.disconnect();
			gone.abort();
		};
	};
