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
	parseVolumeRange,
	renewEvents,
	soap,
	subscribeEvents,
	tag,
	unsubscribeEvents,
	volumeLevel,
	volumePercent,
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
				<SCPDURL>/upnp/RenderingControl1.xml</SCPDURL>
			</service>
			<service>
				<serviceType>urn:schemas-upnp-org:service:AVTransport:1</serviceType>
				<controlURL>upnp/control/AVTransport1</controlURL>
				<eventSubURL>/upnp/event/AVTransport1</eventSubURL>
			</service>
		</serviceList>
	</device>
</root>`;

const RENDERING_SCPD = `<?xml version="1.0"?>
<scpd xmlns="urn:schemas-upnp-org:service-1-0">
	<serviceStateTable>
		<stateVariable sendEvents="no">
			<name>Mute</name>
			<dataType>boolean</dataType>
		</stateVariable>
		<stateVariable sendEvents="no">
			<name>Volume</name>
			<dataType>ui2</dataType>
			<allowedValueRange>
				<minimum>0</minimum>
				<maximum>30</maximum>
				<step>1</step>
			</allowedValueRange>
		</stateVariable>
	</serviceStateTable>
</scpd>`;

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
			control: 'http://10.0.0.5:9197/dmr/upnp/control/AVTransport1',
			events: 'http://10.0.0.5:9197/upnp/event/AVTransport1'
		});
		expect(r.rendering?.control).toBe('http://10.0.0.5:9197/upnp/control/RenderingControl1');
		expect(r.rendering?.events).toBeUndefined();
	});

	it('finds where the rendering service is described', () => {
		const r = parseDescription(DESCRIPTION, 'http://10.0.0.5:9197/dmr/desc.xml')!;
		expect(r.rendering?.description).toBe('http://10.0.0.5:9197/upnp/RenderingControl1.xml');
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

group('volume', () => {
	it('reads the range of the volume', () => {
		expect(parseVolumeRange(RENDERING_SCPD)).toEqual({ min: 0, max: 30 });
		expect(
			parseVolumeRange(
				RENDERING_SCPD.replace(/<allowedValueRange>[\s\S]*<\/allowedValueRange>/, '')
			)
		).toBeUndefined();
		expect(parseVolumeRange(RENDERING_SCPD.replace('<maximum>30', '<maximum>0'))).toBeUndefined();
	});

	it('turns percents into levels and back', () => {
		const range = { min: 0, max: 30 };
		expect(volumeLevel(50, range)).toBe(15);
		expect(volumeLevel(100, range)).toBe(30);
		expect(volumeLevel(150, range)).toBe(30);
		expect(volumePercent(15, range)).toBe(50);
		expect(volumePercent(45, range)).toBe(100);
		expect(volumeLevel(37.4)).toBe(37);
		expect(volumePercent(37)).toBe(37);
	});
});

group('didl', () => {
	it('describes a song with its cover and length', () => {
		const xml = didl({
			url: 'http://h/link/a?b&c',
			mime: 'audio/flac',
			title: 'T',
			artist: 'A',
			cover: 'http://h/link/c',
			duration: 65
		});
		expect(xml).toContain('<upnp:class>object.item.audioItem.musicTrack</upnp:class>');
		expect(xml).toContain('protocolInfo="http-get:*:audio/flac:DLNA.ORG_OP=01');
		expect(xml).toContain('duration="0:01:05.000"');
		expect(xml).toContain('>http://h/link/a?b&amp;c</res>');
		expect(xml).toContain('<upnp:albumArtURI>http://h/link/c</upnp:albumArtURI>');
	});
});

group('a receiver on the network', () => {
	let server: Server;
	let base: string;
	const calls: { action: string; body: string }[] = [];
	const subscriptions: { method: string; headers: Record<string, unknown> }[] = [];

	beforeAll(async () => {
		server = createServer((req, res) => {
			if (req.method === 'GET')
				return res.end(req.url?.endsWith('RenderingControl1.xml') ? RENDERING_SCPD : DESCRIPTION);
			if (req.method === 'SUBSCRIBE' || req.method === 'UNSUBSCRIBE') {
				subscriptions.push({ method: req.method, headers: req.headers });
				// a renewal of a subscription it forgot (it restarted)
				if (req.headers.sid === 'uuid:forgotten') res.statusCode = 412;
				else if (req.method === 'SUBSCRIBE') {
					res.setHeader('sid', 'uuid:sub-1');
					res.setHeader('timeout', 'Second-300');
				}
				return res.end();
			}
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
		expect(await r.volume).toEqual({ min: 0, max: 30 });
		const answer = await soap(r.avTransport, 'GetTransportInfo', { InstanceID: 0 });
		expect(tag(answer, 'CurrentTransportState')).toBe('PLAYING');
		await soap(r.avTransport, 'SetAVTransportURI', {
			InstanceID: 0,
			CurrentURI: 'http://h/link/x',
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

	it('sends its events where it is told, for as long as it says', async () => {
		const r = await describe(`${base}/desc.xml`);
		const sub = await subscribeEvents(r.avTransport, 'http://tablet:3000/upnp/abc');
		expect(sub).toEqual({ sid: 'uuid:sub-1', timeout: 300 });
		expect(subscriptions.at(-1)?.headers).toMatchObject({
			callback: '<http://tablet:3000/upnp/abc>',
			nt: 'upnp:event'
		});

		expect(await renewEvents(r.avTransport, sub.sid)).toEqual(sub);
		expect(subscriptions.at(-1)?.headers).toMatchObject({ sid: 'uuid:sub-1' });
		expect(subscriptions.at(-1)?.headers.callback).toBeUndefined();

		await unsubscribeEvents(r.avTransport, sub.sid);
		expect(subscriptions.at(-1)?.method).toBe('UNSUBSCRIBE');
	});

	it('fails to renew what it forgot, and has no events where none are described', async () => {
		const r = await describe(`${base}/desc.xml`);
		await expect(renewEvents(r.avTransport, 'uuid:forgotten')).rejects.toBeInstanceOf(
			ReceiverRefused
		);
		await expect(subscribeEvents(r.rendering!, 'http://t/upnp/x')).rejects.toThrow('no events');
	});
});
