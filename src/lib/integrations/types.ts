/** The shapes shared by every integration, on the client and the server. */

/** The id of an integration; a stored connection can name one this build does not have. */
export type IntegrationId = string;

/** A notification's button: a link within the dashboard. */
export interface NotificationAction {
	label: string;
	href: string;
}

/** A notification of the server, open on every tablet that shows its connection. */
export interface NotificationInfo {
	id: string;
	/** the connection's id */
	connection: string;
	title: string;
	description: string | null;
	/** URL of a picture shown in place of the icon, e.g. a new photo */
	image: string | null;
	/** where a tap on it leads */
	action: NotificationAction | null;
	/** epoch ms; a newer one rings again */
	updatedAt: number;
}

/** What every tablet gets to know about a connection. */
export interface ConnectionInfo {
	id: string;
	integration: IntegrationId;
	name: string;
	icon: string;
}
