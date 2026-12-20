// Fails when the token files, the inventory, the font stylesheet or a
// stylesheet that reads tokens break the rules in tokens.ts. The build runs the
// same checks before it copies the styles.

import { fileURLToPath } from 'node:url';
import { checkPackageTokens } from './tokens.ts';

let problems: string[];
try {
	problems = checkPackageTokens(fileURLToPath(new URL('../', import.meta.url)));
} catch (error) {
	console.error(error instanceof Error ? error.message : String(error));
	process.exit(1);
}

if (problems.length > 0) {
	console.error(['The design tokens and the stylesheets disagree:', ...problems.map((problem) => `- ${problem}`)].join('\n'));
	process.exit(1);
}
console.log('The design tokens, the inventory and the stylesheets agree.');
