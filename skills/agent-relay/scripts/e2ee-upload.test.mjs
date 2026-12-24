/** Runs e2ee-upload.mjs against a stub relay and decrypts the file type it declares. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { webcrypto } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const SCRIPT = fileURLToPath(new URL('./e2ee-upload.mjs', import.meta.url));
const ECDH = { name: 'ECDH', namedCurve: 'P-256' };
const bytes = (value) => Buffer.from(value, 'base64url');

async function decrypt(envelope, privateKey) {
	const publicKey = await webcrypto.subtle.importKey('jwk', envelope.epk, ECDH, false, []);
	const key = await webcrypto.subtle.deriveKey(
		{ name: 'ECDH', public: publicKey },
		privateKey,
		{ name: 'AES-GCM', length: 256 },
		false,
		['decrypt']
	);
	const plain = await webcrypto.subtle.decrypt(
		{ name: 'AES-GCM', iv: bytes(envelope.iv) },
		key,
		bytes(envelope.ciphertext)
	);
	return new TextDecoder().decode(plain);
}

test('declares the file type from the extension', async () => {
	const pair = await webcrypto.subtle.generateKey(ECDH, true, ['deriveKey']);
	const publicKeyJwk = await webcrypto.subtle.exportKey('jwk', pair.publicKey);
	let upload;
	const server = createServer(async (req, res) => {
		let body = '';
		for await (const chunk of req) body += chunk;
		res.setHeader('content-type', 'application/json');
		if (req.url.endsWith('/config')) {
			res.end(JSON.stringify({ configured: true, publicKeyJwk }));
		} else if (req.url.endsWith('/artifacts')) {
			upload = JSON.parse(body);
			res.end(JSON.stringify({ artifact: { id: 'a' } }));
		} else {
			res.end(JSON.stringify({ session: { id: 's' } }));
		}
	});
	await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
	const env = {
		...process.env,
		ARELAY_TOKEN: 'ar_test',
		ARELAY_URL: `http://127.0.0.1:${server.address().port}`
	};
	try {
		for (const [filename, expected] of [
			['report.md', 'text/markdown'],
			['page.html', 'text/html'],
			['PAGE.HTML', 'text/html'],
			['data.csv', 'text/csv'],
			['data.json', 'application/json'],
			['chart.svg', 'image/svg+xml'],
			['notes.txt', 'text/plain'],
			['server.log', 'text/plain'],
			['README', 'text/plain']
		]) {
			await promisify(execFile)(process.execPath, [SCRIPT, 'Title', filename, 'x'], { env });
			assert.equal(await decrypt(upload.encrypted_content_type, pair.privateKey), expected, filename);
			assert.equal(await decrypt(upload.encrypted_filename, pair.privateKey), filename);
		}
	} finally {
		server.close();
	}
});
