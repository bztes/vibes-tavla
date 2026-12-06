import * as v from 'valibot';

export const username = v.pipe(
	v.string(),
	v.trim(),
	v.toLowerCase(),
	v.minLength(3, 'At least 3 characters'),
	v.maxLength(32, 'At most 32 characters'),
	v.regex(/^[a-z0-9._-]+$/, 'Only letters, numbers, . _ and -')
);

export const password = v.pipe(
	v.string(),
	v.minLength(8, 'At least 8 characters'),
	v.maxLength(200, 'At most 200 characters')
);

/** Trimmed text of at most `max` characters. */
export const text = (max: number) =>
	v.pipe(v.string(), v.trim(), v.maxLength(max, 'That is too long'));

/** A required http(s) address; `label` names it in the messages. */
export const address = (label: string) =>
	v.pipe(
		text(500),
		v.nonEmpty(`Enter the ${label}`),
		v.regex(/^https?:\/\/[^\s/]+/i, `The ${label} has to start with http:// or https://`)
	);

export const pin = v.pipe(v.string(), v.regex(/^\d{4,8}$/, 'Use 4 to 8 digits'));
