// Emits type declarations for the public entries only: the aggregate entry and
// each supported component, plus what they import. A component folder that is
// not on the supported list gets no declarations, as it gets no JavaScript.

import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { publicEntries } from './supported-components.ts';

const packageDir = fileURLToPath(new URL('../', import.meta.url));
const formatHost: ts.FormatDiagnosticsHost = {
	getCanonicalFileName: (fileName) => fileName,
	getCurrentDirectory: () => packageDir,
	getNewLine: () => ts.sys.newLine,
};

function fail(diagnostics: readonly ts.Diagnostic[]): never {
	console.error(ts.formatDiagnosticsWithColorAndContext(diagnostics, formatHost));
	process.exit(1);
}

const config = ts.getParsedCommandLineOfConfigFile(join(packageDir, 'tsconfig.build.json'), {}, {
	...ts.sys,
	onUnRecoverableConfigFileDiagnostic: (diagnostic) => fail([diagnostic]),
});
if (!config) {
	process.exit(1);
}
if (config.errors.length > 0) {
	fail(config.errors);
}

// Ambient declarations, such as the `?raw` and `?inline` module types, stay in the program.
const ambient = config.fileNames.filter((fileName) => fileName.endsWith('.d.ts'));
const program = ts.createProgram({
	rootNames: [...Object.values(publicEntries(packageDir)), ...ambient],
	options: config.options,
});
const result = program.emit();
const diagnostics = [...ts.getPreEmitDiagnostics(program), ...result.diagnostics];
if (diagnostics.length > 0 || result.emitSkipped) {
	fail(diagnostics);
}
