// Makes screen.png and clip.webm, the synthetic image and video of an agent's
// screen that both AgentScreen fixtures show. The image is a plain drawing of
// a window with a form, 1600 by 900 pixels. The clip is 2 seconds of a window
// in which rows fill in, 640 by 400 pixels, 10 frames a second, VP8, no sound.
// Both are drawn here, so nothing with unclear rights enters the repository.
//
// Run it only to change them:
//
//   FFMPEG=<path to an ffmpeg with VP8> node tests/components/agent-screen/make-media.ts
//
// Some versions of the ffmpeg that `playwright install ffmpeg` downloads have
// VP9 only. Revision 1011 has VP8.

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

interface Box {
	x: number;
	y: number;
	width: number;
	height: number;
	color: string;
}

interface Picture {
	width: number;
	height: number;
	boxes: Box[];
}

const path = (name: string): string => fileURLToPath(new URL(name, import.meta.url));

const image: Picture = {
	width: 1600,
	height: 900,
	boxes: [
		{ x: 0, y: 0, width: 1600, height: 900, color: '#2f6f8f' },
		{ x: 160, y: 90, width: 1280, height: 720, color: '#ffffff' },
		{ x: 160, y: 90, width: 1280, height: 60, color: '#d5dde3' },
		{ x: 190, y: 108, width: 24, height: 24, color: '#c0574f' },
		{ x: 226, y: 108, width: 24, height: 24, color: '#d9a441' },
		{ x: 262, y: 108, width: 24, height: 24, color: '#5b9a5b' },
		{ x: 160, y: 150, width: 280, height: 660, color: '#eef2f5' },
		...Array.from({ length: 6 }, (_, row) => ({ x: 190, y: 190 + row * 60, width: 160 + (row % 3) * 30, height: 20, color: '#b8c4cd' })),
		...Array.from({ length: 5 }, (_, row) => ({ x: 500, y: 200 + row * 100, width: 860, height: 64, color: row === 2 ? '#cfe3ee' : '#eef2f5' })),
		{ x: 1160, y: 710, width: 200, height: 60, color: '#2f6f8f' },
	],
};

const frames = 20;
const framesPerSecond = 10;

function clipFrame(frame: number): Picture {
	const rows = Math.floor(frame / 4);
	return {
		width: 640,
		height: 400,
		boxes: [
			{ x: 0, y: 0, width: 640, height: 400, color: '#5a4b7c' },
			{ x: 60, y: 40, width: 520, height: 320, color: '#ffffff' },
			{ x: 60, y: 40, width: 520, height: 32, color: '#d9d5e3' },
			...Array.from({ length: 5 }, (_, row) => ({ x: 90, y: 100 + row * 48, width: 460, height: 28, color: row < rows ? '#8f7fb8' : '#eeebf5' })),
		],
	};
}

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
await page.setContent('<body style="margin: 0"><canvas style="display: block"></canvas></body>');

async function draw({ width, height, boxes }: Picture): Promise<void> {
	await page.setViewportSize({ width, height });
	await page.evaluate(({ width, height, boxes }) => {
		const canvas = document.querySelector('canvas');
		const context = canvas?.getContext('2d');
		if (!canvas || !context) {
			throw new Error('No 2D canvas context.');
		}
		canvas.width = width;
		canvas.height = height;
		for (const { x, y, width, height, color } of boxes) {
			context.fillStyle = color;
			context.fillRect(x, y, width, height);
		}
	}, { width, height, boxes });
}

await draw(image);
await page.screenshot({ path: path('./screen.png') });

const ffmpeg = spawn(process.env.FFMPEG ?? 'ffmpeg', [
	'-y', '-loglevel', 'error',
	'-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(framesPerSecond), '-i', 'pipe:0',
	'-c:v', 'vp8', '-b:v', '200k', '-an',
	path('./clip.webm'),
], { stdio: ['pipe', 'inherit', 'inherit'] });
const encoded = new Promise<void>((resolve, reject) => {
	ffmpeg.on('error', reject);
	ffmpeg.on('close', (code) => code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}.`)));
});
for (let frame = 0; frame < frames; frame++) {
	await draw(clipFrame(frame));
	ffmpeg.stdin.write(await page.screenshot({ type: 'jpeg', quality: 90 }));
}
ffmpeg.stdin.end();
await encoded;
await browser.close();
