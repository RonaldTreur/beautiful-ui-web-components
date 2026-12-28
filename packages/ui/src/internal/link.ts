// Link helpers that components share. StreamingText's sources, ThinkingState's
// search rows, CredentialSetup's setup link and RecordsTable's names and links
// become links only for a safe address.

/** The URL a link may point to: `href` if it is an absolute http: or https: URL, else null. */
export function linkHref(href: string): string | null {
	let url: URL;
	try {
		url = new URL(href);
	} catch {
		return null;
	}
	return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
}

/** Makes `link` a link to `href`, or text when `href` is not an http: or https: URL. */
export function setLink(link: HTMLAnchorElement, href: string): void {
	const url = linkHref(href);
	if (url === null) {
		link.removeAttribute('href');
	} else if (link.getAttribute('href') !== url) {
		link.setAttribute('href', url);
	}
}
