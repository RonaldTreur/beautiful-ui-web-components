import type { ComponentCard } from '../gallery/cards.ts';

/** A neutral mark, as on the component's page. */
const mark = `<svg slot="logo" class="service-mark" viewBox="0 0 24 24">
	<rect x="3" y="3" width="18" height="18" rx="5" />
	<path d="M8 12h8M12 8v8" />
</svg>`;

export const card: ComponentCard = {
	title: 'CredentialSetup',
	summary: 'Connects a service by hand. A key pasted into the wrong field moves to its own.',
	async preview(stage) {
		const [{ credentialSetupDatasetNames, credentialSetupDatasets }] = await Promise.all([
			import('../../../../tests/components/credential-setup/dataset.ts'),
			import('beautiful-ui-web-components/components/credential-setup'),
		]);
		const { service, setupHref, fields } = credentialSetupDatasets[credentialSetupDatasetNames[0]];
		const element = document.createElement('bui-credential-setup');
		element.innerHTML = mark;
		element.service = service;
		element.setupHref = setupHref;
		element.setFields(fields);
		stage.append(element);
	},
};
