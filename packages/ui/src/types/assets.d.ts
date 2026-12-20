// Vite turns these imports into strings at build time.

declare module '*.html?raw' {
	const content: string;
	export default content;
}

declare module '*.css?inline' {
	const content: string;
	export default content;
}
