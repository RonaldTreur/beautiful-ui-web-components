// Makes clip.webm, the synthetic clip both LoadingState fixtures pass as the
// `surfer` variant's video: 2 seconds of colour bars with a white block moving
// across them, 224 by 126 pixels, 10 frames a second, VP8, no sound. It is
// drawn here, so nothing with unclear rights enters the repository.
//
// Run it only to change the clip:
//
//   FFMPEG=<path to an ffmpeg with libvpx> node tests/components/loading-state/make-clip.ts
//
// The ffmpeg that `playwright install ffmpeg` downloads is enough.

import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const width = 224;
const height = 126;
const frames = 20;
const framesPerSecond = 10;
const bars = ['#c0c0c0', '#c0c000', '#00c0c0', '#00c000', '#c000c0', '#c00000', '#0000c0'];

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 1 });
await page.setContent('<body style="margin: 0"><canvas></canvas></body>');

const ffmpeg = spawn(process.env.FFMPEG ?? 'ffmpeg', [
	'-y', '-loglevel', 'error',
	'-f', 'image2pipe', '-c:v', 'mjpeg', '-r', String(framesPerSecond), '-i', 'pipe:0',
	'-c:v', 'vp8', '-b:v', '120k', '-an',
	fileURLToPath(new URL('./clip.webm', import.meta.url)),
], { stdio: ['pipe', 'inherit', 'inherit'] });
const encoded = new Promise<void>((resolve, reject) => {
	ffmpeg.on('error', reject);
	ffmpeg.on('close', (code) => code === 0 ? resolve() : reject(new Error(`ffmpeg exited with ${code}.`)));
});

for (let frame = 0; frame < frames; frame++) {
	await page.evaluate(({ width, height, bars, progress }) => {
		const canvas = document.querySelector('canvas');
		const context = canvas?.getContext('2d');
		if (!canvas || !context) {
			throw new Error('No 2D canvas context.');
		}
		canvas.width = width;
		canvas.height = height;
		bars.forEach((color, index) => {
			context.fillStyle = color;
			context.fillRect(index * width / bars.length, 0, width / bars.length + 1, height);
		});
		context.fillStyle = '#ffffff';
		context.fillRect(progress * (width - 24), height / 2 - 12, 24, 24);
	}, { width, height, bars, progress: frame / (frames - 1) });
	ffmpeg.stdin.write(await page.screenshot({ type: 'jpeg', quality: 90 }));
}
ffmpeg.stdin.end();
await encoded;
await browser.close();
