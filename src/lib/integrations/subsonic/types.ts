export interface Album {
	id: string;
	name: string;
	artist?: string;
	artistId?: string;
	year?: number;
	coverArt?: string;
	songCount?: number;
}

export interface Artist {
	id: string;
	name: string;
	albumCount?: number;
	coverArt?: string;
}

export interface ArtistDetail extends Artist {
	albums: Album[];
}

export interface Song {
	id: string;
	title: string;
	artist?: string;
	album?: string;
	albumId?: string;
	artistId?: string;
	/** s */
	duration?: number;
	track?: number;
	coverArt?: string;
}

export interface Playlist {
	id: string;
	name: string;
	songCount?: number;
	coverArt?: string;
}

export interface AlbumDetail extends Album {
	songs: Song[];
}

export interface PlaylistDetail extends Playlist {
	songs: Song[];
}

/** Song and cover URLs go through the dashboard, which adds the app password. */
export const streamUrl = (connection: string, song: string) =>
	`/media/${encodeURIComponent(connection)}/stream/${encodeURIComponent(song)}`;

export const coverUrl = (connection: string, cover: string | undefined, size = 300) =>
	cover
		? `/media/${encodeURIComponent(connection)}/cover/${encodeURIComponent(cover)}?size=${size}`
		: undefined;
