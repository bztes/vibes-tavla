import net from 'node:net';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { ServiceError, fetchLenient } from './http';

/** A server answering like old radio servers do: bare LF, `ICY 200 OK`, a redirect. */
let server: net.Server;
let base = '';

beforeAll(async () => {
	server = net.createServer((socket) => {
		socket.once('data', (data) => {
			const path = data.toString().split(' ')[1];
			if (path === '/move') socket.end('HTTP/1.0 302 Found\nLocation: /icy\n\n');
			else if (path === '/icy') socket.end('ICY 200 OK\r\ncontent-type: audio/mpeg\r\n\r\nsound');
			else socket.end('HTTP/1.0 200 OK\ncontent-type: audio/aac\n\nmore sound');
		});
	});
	await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));
	base = `http://127.0.0.1:${(server.address() as net.AddressInfo).port}`;
});

afterAll(() => server.close());

describe('fetchLenient', () => {
	it('reads answers with bare line feeds', async () => {
		const res = await fetchLenient(`${base}/lf`);
		expect(res.status).toBe(200);
		expect(res.headers.get('content-type')).toBe('audio/aac');
		expect(await res.text()).toBe('more sound');
	});

	it('follows redirects to an ICY answer', async () => {
		const res = await fetchLenient(`${base}/move`);
		expect(res.headers.get('content-type')).toBe('audio/mpeg');
		expect(await res.text()).toBe('sound');
	});

	it('fails with a ServiceError when nobody answers', async () => {
		const closed = net.createServer();
		await new Promise<void>((resolve) => closed.listen(0, '127.0.0.1', resolve));
		const { port } = closed.address() as net.AddressInfo;
		await new Promise((resolve) => closed.close(resolve));
		await expect(fetchLenient(`http://127.0.0.1:${port}/`)).rejects.toBeInstanceOf(ServiceError);
	});
});
