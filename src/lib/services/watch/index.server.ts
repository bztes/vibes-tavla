/**
 * The watch service: looks after a connection of the integration, whether a tablet is on or not:
 * checks the service and opens notifications (`#lib/server/notifications`). Called about every
 * minute by `./watch.server`, never twice at once for a connection, outside of any request. What it
 * throws is logged.
 */
import { Service } from '../service';

export const watchService = new Service<(connectionId: string) => Promise<void>>('watch');
