/**
 * The tablet plays one thing at a time: a player that starts on the tablet takes the sound, and the
 * player that had it pauses (music stops when the radio starts, and the other way round).
 */
let holder: { owner: string; pause: () => void } | null = null;

/** Takes the sound for `owner`; `pause` is called once another player takes it. */
export function takeAudio(owner: string, pause: () => void) {
	if (holder && holder.owner !== owner) holder.pause();
	holder = { owner, pause };
}
