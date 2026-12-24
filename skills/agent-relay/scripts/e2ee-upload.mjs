/**
 * Reference encrypted upload for Agent Relay agents.
 * Envelope format matches @arelay/core (the published reference) — do not hand-roll ECDH/HKDF.
 *
 * Sends text content: Markdown, HTML, CSV, JSON, SVG. For a PDF, an image or another file on
 * disk, use `npx -y @arelay/cli send <file>`.
 *
 * Usage:
 *   ARELAY_TOKEN=ar_... node e2ee-upload.mjs "Title" "file.md"
 */
import {
	TEXT_ENCODER,
	agentFetch,
	agentToken,
	contentTypeForPath,
	defaultRelayUrl,
	encryptBytes,
	encryptString,
	fetchE2eeConfig,
	splitEnvelopeForArtifact
} from './lib/e2ee.mjs';

const relayUrl = defaultRelayUrl();
const apiToken = agentToken();
if (!apiToken) {
	console.error('ARELAY_TOKEN is required');
	process.exit(1);
}

const title = process.argv[2] ?? 'Encrypted delivery';
const filename = process.argv[3] ?? 'delivery.md';
const content = process.argv[4] ?? '# Encrypted delivery\n\nSent via agent-relay reference script.\n';
const knownType = filename.toLowerCase().endsWith('.csv') ? 'text/csv' : contentTypeForPath(filename);
// The content is always text here, so an unknown extension is plain text.
const contentType = knownType === 'application/octet-stream' ? 'text/plain' : knownType;

const { publicKeyJwk } = await fetchE2eeConfig(relayUrl, apiToken);

const { session } = await agentFetch(relayUrl, apiToken, '/api/agent/sessions', {
	method: 'POST',
	headers: { 'Content-Type': 'application/json' },
	body: JSON.stringify({
		encrypted: true,
		encrypted_title: await encryptString(title, publicKeyJwk),
		encrypted_summary: await encryptString('Encrypted artifact upload', publicKeyJwk)
	})
});

const fileEnvelope = await encryptBytes(TEXT_ENCODER.encode(content), publicKeyJwk);
const artifactPayload = splitEnvelopeForArtifact(fileEnvelope);

const { artifact } = await agentFetch(relayUrl, apiToken, `/api/agent/sessions/${session.id}/artifacts`, {
	method: 'POST',
	headers: { 'Content-Type': 'application/json' },
	body: JSON.stringify({
		encrypted: true,
		encrypted_filename: await encryptString(filename, publicKeyJwk),
		encrypted_content_type: await encryptString(contentType, publicKeyJwk),
		...artifactPayload
	})
});

console.log(JSON.stringify({ sessionId: session.id, artifactId: artifact.id }, null, 2));
