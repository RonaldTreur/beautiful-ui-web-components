// Fails when supported-components.json, the aggregate entry and the component
// folders disagree. The build runs the same check before it writes anything.

import { fileURLToPath } from 'node:url';
import { checkPackage, formatProblems } from './supported-components.ts';

let problems: string[];
try {
	problems = checkPackage(fileURLToPath(new URL('../', import.meta.url)));
} catch (error) {
	console.error(error instanceof Error ? error.message : String(error));
	process.exit(1);
}

if (problems.length > 0) {
	console.error(formatProblems(problems));
	process.exit(1);
}
console.log('supported-components.json and src/index.ts agree.');
