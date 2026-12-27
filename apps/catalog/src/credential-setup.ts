// The CredentialSetup catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes these URL options:
// ?theme=light|dark, ?dataset=demo|one|two|three and
// ?frame=default|constrained.
//
// The page is the host. Its handler plays the service: it takes 1600ms, as
// upstream's fake check does, and then answers by the dataset's rule. Nothing
// is sent anywhere. The element has no way to put a value into a field, so the
// page does not play by itself.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/credential-setup';
import type { BuiCredentialSetup, ConnectHandler } from 'beautiful-ui-web-components/components/credential-setup';
import {
	type Dataset,
	checkMs,
	credentialSetupDatasetNames,
	credentialSetupDatasets,
} from '../../../tests/components/credential-setup/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

function log(text: string): void {
	const entry = document.createElement('li');
	entry.textContent = text;
	document.querySelector('[role="log"] ol')?.append(entry);
}

/** A made-up service. It logs the names of the fields and how long each value is, never a value. */
function serviceFor({ verify, hints }: Dataset): ConnectHandler {
	return (values, { signal }) => new Promise((resolve, reject) => {
		log(`connectHandler ${Object.entries(values).map(([name, value]) => `${name}:${value.length}`).join(' ')}`);
		const timer = window.setTimeout(() => {
			const fieldErrors = verify(values);
			resolve(Object.keys(fieldErrors).length === 0 ? { status: 'connected', hints } : { status: 'rejected', fieldErrors });
		}, checkMs);
		signal.addEventListener('abort', () => {
			window.clearTimeout(timer);
			reject(new Error('The check was given up.'));
		});
	});
}

function supply(element: BuiCredentialSetup, dataset: Dataset): void {
	element.service = dataset.service;
	element.setupHref = dataset.setupHref;
	element.setFields(dataset.fields);
	element.connectHandler = serviceFor(dataset);
}

function supplyExample(name: string, dataset: Dataset, then?: (element: BuiCredentialSetup) => void): void {
	for (const element of document.querySelectorAll<BuiCredentialSetup>(`bui-credential-setup[data-example="${name}"]`)) {
		supply(element, dataset);
		then?.(element);
	}
}

async function main(): Promise<void> {
	const { search } = window.location;
	const theme = parseChoice(search, 'theme', themes);
	const frame = parseChoice(search, 'frame', frames);
	const name = parseChoice(search, 'dataset', credentialSetupDatasetNames);
	if (theme instanceof Error || frame instanceof Error || name instanceof Error) {
		const [problem] = [theme, frame, name].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'credential-setup',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: credentialSetupDatasetNames, value: name },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-credential-setup');
	const { one, two, three } = credentialSetupDatasets;
	supplyExample('fixture', credentialSetupDatasets[name], (element) => {
		for (const type of ['credentials-connected', 'credentials-replace-started', 'credentials-replace-cancelled'] as const) {
			element.addEventListener(type, (event) => log(`${event.type} ${JSON.stringify(event.detail)}`));
		}
	});
	supplyExample('three', three);
	supplyExample('connected', three, (element) => element.showConnected(three.hints));
	supplyExample('rejected', two, (element) => {
		element.connectHandler = () => Promise.resolve({ status: 'rejected', message: 'The service is down for maintenance. Try again in an hour.' });
	});
	supplyExample('labels', one, (element) => {
		element.setLabels({
			connectTitle: '{service} verbinden',
			connectedTitle: '{service} ist verbunden',
			setupLink: '{service} öffnen',
			checking: '{service} prüft…',
			connect: 'Verbinden',
			cancel: 'Abbrechen',
			replace: 'Schlüssel ersetzen',
			showValue: '{label} zeigen',
			hideValue: '{label} verbergen',
		});
		element.setFields(one.fields.map((field) => ({ ...field, label: 'Zugangsschlüssel', where: 'Schlüsselseite' })));
	});
	supplyExample('theme', one);
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => document.querySelector('[role="log"] ol')?.replaceChildren());
	document.body.dataset.ready = '';
}

void main();
