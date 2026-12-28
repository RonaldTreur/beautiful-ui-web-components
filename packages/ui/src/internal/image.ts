// Image helper that components share. StreamingText's source images and
// AgentAsk's marks load only from a safe address.

/**
 * The URL an image may load: `url` as given if it resolves, against the
 * document, to an http: or https: URL or to an image data: URL. Else null.
 */
export function imageSrc(url: string): string | null {
	let parsed: URL;
	try {
		parsed = new URL(url, document.baseURI);
	} catch {
		return null;
	}
	const { protocol, pathname } = parsed;
	return protocol === 'http:' || protocol === 'https:' || (protocol === 'data:' && pathname.toLowerCase().startsWith('image/')) ? url : null;
}
