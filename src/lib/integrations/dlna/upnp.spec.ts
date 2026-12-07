import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterAll, beforeAll, describe as group, expect, it } from 'vitest';
import {
	describe,
	didl,
	escapeXml,
	formatTime,
	parseDescription,
	parseTime,
	soap,
	tag,
	ReceiverRefused
} from './upnp.server';

const DESCRIPTION = `<?xml version="1.0"?>
<root xmlns="urn:schemas-upnp-org:device-1-0">
	<device>
		<deviceType>urn:schemas-upnp-org:device:MediaRenderer:1</deviceType>
		<friendlyName>Living room &amp; TV</friendlyName>
		<manufacturer>Acme</manufacturer>
		<modelName>Q90</modelName>
		<UDN>uuid:1234</UDN>
		<serviceList>
			<service>
				<serviceType>urn:schemas-upnp-org:service:RenderingControl:1</serviceType>
				<controlURL>/upnp/control/RenderingControl1</controlURL>
			</service>
			<service>
				<serviceType>urn:schemas-upnp-org:service:AVTransport:1</serviceType>
				<controlURL>upnp/control/AVTransport1</controlURL>
			</service>
		</serviceList>
	</device>
</root>`;

group('xml', () => {
	it('reads elements with and without a namespace prefix', () => {
		expect(tag('<s:Body><u:X><a>1 &lt; 2</a></u:X></s:Body>', 'a')).toBe('1 < 2');
		expect(tag('<u:CurrentVolume>17</u:CurrentVolume>', 'CurrentVolume')).toBe('17');
		expect(tag('<TrackURI/>', 'TrackURI')).toBe('');
		expect(tag('<a>1</a>', 'b')).toBeUndefined();
	});

	it('reads metadata escaped inside an answer', () => {
		const meta = escapeXml(didl({ url: 'http://x/a', mime: 'audio/mpeg', title: 'Fish & Chips' }));
		expect(tag(tag(`<TrackMetaData>${meta}</TrackMetaData>`, 'TrackMetaData')!, 'title')).toBe(
			'Fish & Chips'
		);
	});
});

group('parseDescription', () => {
	it('finds name, id and control addresses', () => {
		const r = parseDescription(DESCRIPTION, 'http://10.0.0.5:9197/dmr/desc.xml')!;
		expect(r.name).toBe('Living room & TV');
		expect(r.model).toBe('Acme Q90');
		expect(r.udn).toBe('uuid:1234');
		expect(r.avTransport).toEqual({
			type: 'urn:schemas-upnp-org:service:AVTransport:1',
			control: 'http://10.0.0.5:9197/dmr/upnp/control/AVTransport1'
		});
		expect(r.rendering?.control).toBe('http://10.0.0.5:9197/upnp/control/RenderingControl1');
	});

	it('skips devices that cannot play', () => {
		const xml = DESCRIPTION.replace(/AVTransport/g, 'ConnectionManager');
		expect(parseDescription(xml, 'http://10.0.0.5/')).toBeUndefined();
	});
});

group('time', () => {
	it('converts both ways', () => {
		expect(parseTime('1:02:03')).toBe(3723);
		expect(parseTime('0:00:07.500')).toBe(7.5);
		expect(parseTime('NOT_IMPLEMENTED')).toBe(0);
		expect(formatTime(3723.9)).toBe('1:02:03');
	});
});

group('didl', () => {
	it('describes a song with its cover and length', () => {
		const xml = didl({
			url: 'http://h/cast/a?b&c',
			mime: 'audio/flac',
			title: 'T',
			artist: 'A',
			cover: 'http://h/cast/c',
			duration: 65
		});
		expect(xml).toContain('<upnp:class>object.item.audioItem.musicTrack</upnp:class>');
		expect(xml).toContain('protocolInfo="http-get:*:audio/flac:DLNA.ORG_OP=01');
		expect(xml).toContain('duration="0:01:05.000"');
		expect(xml).toContain('>http://h/cast/a?b&amp;c</res>');
		expect(xml).toContain('<upnp:albumArtURI>http://h/cast/c</upnp:albumArtURI>');
	});
});

group('a receiver on the network', () => {
	let server: Server;
	let base: string;
	const calls: { action: string; body: string }[] = [];

	beforeAll(async () => {
		server = createServer((req, res) => {
			if (req.method === 'GET') return res.end(DESCRIPTION);
			let body = '';
			req.on('data', (c: Buffer) => (body += c.toString()));
			req.on('end', () => {
				const action = /#(\w+)"/.exec(String(req.headers.soapaction ?? ''))?.[1] ?? '';
				calls.push({ action, body });
				if (action === 'Seek') {
					res.statusCode = 500;
					return res.end(
						'<s:Envelope><s:Body><s:Fault><detail><UPnPError><errorCode>710</errorCode><errorDescription>Seek mode not supported</errorDescription></UPnPError></detail></s:Fault></s:Body></s:Envelope>'
					);
				}
				res.end(
					`<s:Envelope><s:Body><u:${action}Response><CurrentTransportState>PLAYING</CurrentTransportState></u:${action}Response></s:Body></s:Envelope>`
				);
			});
		});
		await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
		base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
	});

	afterAll(() => new Promise<void>((r) => server.close(() => r())));

	it('is described and controlled', async () => {
		const r = await describe(`${base}/desc.xml`);
		const answer = await soap(r.avTransport, 'GetTransportInfo', { InstanceID: 0 });
		expect(tag(answer, 'CurrentTransportState')).toBe('PLAYING');
		await soap(r.avTransport, 'SetAVTransportURI', {
			InstanceID: 0,
			CurrentURI: 'http://h/cast/x',
			CurrentURIMetaData: '<DIDL-Lite/>'
		});
		expect(calls.at(-1)?.body).toContain(
			'<CurrentURIMetaData>&lt;DIDL-Lite/&gt;</CurrentURIMetaData>'
		);
	});

	it('reports what it refused', async () => {
		const r = await describe(`${base}/desc.xml`);
		const seek = soap(r.avTransport, 'Seek', {
			InstanceID: 0,
			Unit: 'REL_TIME',
			Target: '0:01:00'
		});
		await expect(seek).rejects.toBeInstanceOf(ReceiverRefused);
		await expect(seek).rejects.toThrow('Seek mode not supported');
	});
});
