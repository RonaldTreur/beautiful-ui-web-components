// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/credential-setup';
import type {
	BuiCredentialSetup,
	ConnectHandler,
	ConnectResult,
	CredentialField,
	CredentialSetupLabels,
	CredentialSetupState,
} from 'beautiful-ui-web-components/components/credential-setup';

const field: CredentialField = {
	name: 'key',
	label: 'Access key',
	where: 'Keys page',
	placeholder: 'Key',
	masked: true,
	recognize: (value) => value.startsWith('harbor/key/'),
	check: (value) => value === '' ? 'Enter the key.' : null,
	movedMessage: 'That was the key.',
};
const rejected: ConnectResult = { status: 'rejected', fieldErrors: { key: 'Unknown key.' }, message: 'Try again.' };
const handler: ConnectHandler = async (values, { signal }) => signal.aborted || values.key === '' ? rejected : { status: 'connected', hints: { key: '••••lamp' } };
const labels: Partial<CredentialSetupLabels> = { replace: 'Change keys' };

const setup = document.querySelector('bui-credential-setup');
if (setup) {
	setup.service = 'Harborlight';
	setup.setupHref = 'https://harborlight.example/keys';
	setup.connectHandler = handler;
	setup.connectHandler = null;
	setup.setFields([field, { name: 'site', label: 'Site' }]);
	setup.setLabels(labels);
	setup.showConnected({ key: '••••lamp' });
	setup.showDisconnected();
	const state: CredentialSetupState = setup.state;
	console.log(state, setup.hasSavedCredentials === true);
	setup.addEventListener('credentials-connected', (event) => console.log(event.detail === null, event.type));
	// Native events keep their own types.
	setup.addEventListener('click', (event) => console.log(event.clientX));
	// @ts-expect-error the state is read-only.
	setup.state = 'form';
}

const created: BuiCredentialSetup = document.createElement('bui-credential-setup');
// @ts-expect-error a name is required.
created.setFields([{ label: 'Access key' }]);
// @ts-expect-error a value cannot be set.
created.setFields([{ ...field, value: 'text' }]);
// @ts-expect-error a connected result has hints.
created.connectHandler = () => Promise.resolve({ status: 'connected' });
// @ts-expect-error hints are strings.
created.showConnected({ key: 1 });
// @ts-expect-error a label the element does not have.
created.setLabels({ title: 'Keys' });
