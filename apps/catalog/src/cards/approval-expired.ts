import type { ComponentCard } from '../gallery/cards.ts';

/** The glyph the page slots into the card, as on the component's page. */
const icon = `<svg slot="icon" viewBox="0 0 24 24" aria-hidden="true">
	<path d="M3.5 7h11v9h-11zM14.5 10h3.5l2.5 3v3h-6" />
	<circle cx="7.5" cy="17.5" r="1.6" />
	<circle cx="17" cy="17.5" r="1.6" />
	<path d="M9 9.5v4M7.3 10.5l3.4 2M10.7 10.5l-3.4 2" />
</svg>`;

export const card: ComponentCard = {
	title: 'ApprovalExpired',
	summary: 'One approval request that counts down and can expire, time out or fail.',
	async preview(stage) {
		const [{ approvalExpiredDatasetNames, approvalExpiredDatasets, demoTiming }] = await Promise.all([
			import('../../../../tests/components/approval-expired/dataset.ts'),
			import('beautiful-ui-web-components/components/approval-expired'),
		]);
		const { heading, detail, labels } = approvalExpiredDatasets[approvalExpiredDatasetNames[0]];
		const element = document.createElement('bui-approval-expired');
		element.innerHTML = icon;
		const amount = document.createElement('span');
		amount.className = 'figures';
		amount.textContent = detail.amount;
		const slotted = document.createElement('span');
		slotted.slot = 'detail';
		slotted.append(detail.text, ' ', amount);
		element.append(slotted);
		element.setLabels(labels);
		element.heading = heading;
		// The host decides when an approval expires. This one gives it the time the page's demo does.
		element.expiresAt = Date.now() + demoTiming.countdownSeconds * 1000;
		stage.append(element);
	},
};
