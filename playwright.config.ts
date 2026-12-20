import { defineConfig, devices } from '@playwright/test';

// Set BUI_TEST_PORT to run several checkouts at once.
const port = Number(process.env.BUI_TEST_PORT ?? 4380);
const baseURL = `http://127.0.0.1:${port}`;
const browserTests = { testIgnore: 'tooling/**' };

export default defineConfig({
	testDir: 'tests',
	globalSetup: './tests/support/global-setup.ts',
	forbidOnly: !!process.env.CI,
	retries: 0,
	reporter: [['list'], ['html', { open: 'never' }]],
	use: {
		baseURL,
		trace: 'retain-on-failure',
		screenshot: 'only-on-failure',
	},
	projects: [
		{ name: 'tooling', testMatch: 'tooling/**/*.spec.ts' },
		{ name: 'chromium', ...browserTests, use: { ...devices['Desktop Chrome'] } },
		{ name: 'firefox', ...browserTests, use: { ...devices['Desktop Firefox'] } },
		{ name: 'webkit', ...browserTests, use: { ...devices['Desktop Safari'] } },
	],
	webServer: {
		command: 'node tests/support/static-server.ts',
		env: { BUI_TEST_PORT: String(port) },
		// Ready only when this checkout's own server prints that it owns the port.
		// There is deliberately no `url`: Playwright would accept any server that
		// answers there, including one another checkout started on the same port.
		// If the port is taken, the server exits and the run fails.
		wait: { stdout: /Test server listening on / },
		reuseExistingServer: false,
	},
});
