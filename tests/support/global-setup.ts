import { existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { buildWithLibraryConfig } from '../../packages/ui/build/library-config.ts';
import { buildBundledConsumer } from '../consumer/build-bundled.ts';
import { installPackedPackage } from '../consumer/install-package.ts';

const path = (relative: string): string => fileURLToPath(new URL(relative, import.meta.url));

export default async function globalSetup(): Promise<void> {
	const built = [
		'packages/ui/dist/index.js',
		'packages/ui/dist/fonts/fonts.css',
		'apps/catalog/dist/index.html',
		'apps/reference/dist/search-list/index.html',
		'apps/catalog/dist/search-list.html',
		'apps/reference/dist/approval-card/index.html',
		'apps/catalog/dist/approval-card.html',
		'apps/reference/dist/streaming-text/index.html',
		'apps/catalog/dist/streaming-text.html',
		'apps/reference/dist/thinking-state/index.html',
		'apps/catalog/dist/thinking-state.html',
		'apps/reference/dist/loading-state/index.html',
		'apps/catalog/dist/loading-state.html',
		'apps/reference/dist/approval-expired/index.html',
		'apps/catalog/dist/approval-expired.html',
		'apps/reference/dist/tool-chips/index.html',
		'apps/catalog/dist/tool-chips.html',
		'apps/reference/dist/sidebar-nav/index.html',
		'apps/catalog/dist/sidebar-nav.html',
		'apps/reference/dist/chat-composer/index.html',
		'apps/catalog/dist/chat-composer.html',
		'apps/reference/dist/prompt-bar/index.html',
		'apps/catalog/dist/prompt-bar.html',
		'apps/reference/dist/filter-table/index.html',
		'apps/catalog/dist/filter-table.html',
		'apps/reference/dist/code-block/index.html',
		'apps/catalog/dist/code-block.html',
		'apps/reference/dist/context-cards/index.html',
		'apps/catalog/dist/context-cards.html',
		'apps/reference/dist/recommendation-card/index.html',
		'apps/catalog/dist/recommendation-card.html',
		'apps/reference/dist/diff-table/index.html',
		'apps/catalog/dist/diff-table.html',
		'apps/reference/dist/task-rows/index.html',
		'apps/catalog/dist/task-rows.html',
		'apps/reference/dist/credential-setup/index.html',
		'apps/catalog/dist/credential-setup.html',
		'apps/reference/dist/fine-tune-card/index.html',
		'apps/catalog/dist/fine-tune-card.html',
		'apps/reference/dist/agent-screen/index.html',
		'apps/catalog/dist/agent-screen.html',
		'apps/reference/dist/selection-actions/index.html',
		'apps/catalog/dist/selection-actions.html',
		'apps/reference/dist/automation-sentence/index.html',
		'apps/catalog/dist/automation-sentence.html',
		'apps/reference/dist/agent-ask/index.html',
		'apps/catalog/dist/agent-ask.html',
		'apps/reference/dist/task-rows-plan/index.html',
		'apps/catalog/dist/task-rows-plan.html',
		'apps/reference/dist/flowchart/index.html',
		'apps/catalog/dist/flowchart.html',
		'apps/catalog/dist/records-table.html',
		'apps/reference/dist/insight-cards/index.html',
		'apps/catalog/dist/insight-cards.html',
		'apps/reference/dist/agent-avatar/index.html',
		'apps/catalog/dist/agent-avatar.html',
		'apps/reference/dist/records-table/index.html',
		'apps/catalog/dist/prototypes/records-table/index.html',
	];
	for (const file of built) {
		if (!existsSync(path(`../../${file}`))) {
			throw new Error(`${file} is missing. Run \`pnpm build\` before \`pnpm test\`.`);
		}
	}
	// The consumer tests load the packed package as a host installs it, and a host's production build of it.
	installPackedPackage();
	await buildBundledConsumer();
	await buildWithLibraryConfig({
		root: path('../build/'),
		entries: { probe: path('../build/probe/test-build-probe.ts') },
		outDir: 'dist',
	});
	await buildWithLibraryConfig({
		root: path('../styles/'),
		entries: { 'style-probe': path('../styles/probe/test-style-probe.ts') },
		outDir: 'dist',
	});
	// Test-only elements for the base class regressions in tests/base/.
	const baseElements = ['attributes', 'lifecycle', 'upgrade', 'upgrade-override', 'reapply', 'rebind', 'registration-same', 'registration-conflict'];
	await buildWithLibraryConfig({
		root: path('../base/'),
		entries: Object.fromEntries(baseElements.map((name) => [name, path(`../base/elements/${name}.ts`)])),
		outDir: 'dist',
	});
}
