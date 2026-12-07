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
