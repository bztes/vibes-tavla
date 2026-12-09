/** A receiver found on the network. */
export interface FoundReceiver {
	name: string;
	model: string;
	location: string;
	udn: string;
}

/** A receiver of a connection, as the browser knows it. */
export interface ReceiverInfo {
	id: string;
	name: string;
}

/** The start of the server-event topics of receivers (`#lib/server-events`). */
export const RECEIVER_TOPIC = 'dlna:';

/** The server-event topic that tells that what plays on a receiver changed. */
export const receiverTopic = (connection: string, receiver: string) =>
	`${RECEIVER_TOPIC}${connection}/${receiver}`;
