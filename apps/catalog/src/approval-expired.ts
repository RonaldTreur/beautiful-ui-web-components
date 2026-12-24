// The ApprovalExpired catalog page. It is the demo, the test fixture and the
// documentation example. The fixture instance takes the same URL options as
// the React reference route: ?theme=light|dark, ?dataset=restock and
// ?frame=default|constrained.
//
// The fixture's page plays the host of upstream's demo: it gives the card 12
// seconds each time it starts to wait, and answers a request to approve after
// 900ms. Upstream's component does both by itself. The element does neither:
// a host decides when an approval expires and what becomes of one that is sent.

import 'beautiful-ui-web-components/fonts.css';
import 'beautiful-ui-web-components/tokens/global.css';
import 'beautiful-ui-web-components/tokens/theme.css';
import 'beautiful-ui-web-components/components/approval-expired';
import type { BuiApprovalExpired } from 'beautiful-ui-web-components/components/approval-expired';
import {
	type ApprovalExpiredDataset,
	approvalExpiredDatasetNames,
	approvalExpiredDatasets,
	demoTiming,
} from '../../../tests/components/approval-expired/dataset.ts';
import { setUpComponentPage } from './gallery/component-page.ts';
import { frames, parseChoice, showProblem, themes } from './page.ts';
import './catalog.css';

declare global {
	interface Window {
		/** The host's side of a test scenario, as on the reference route. */
		approvalExpiredFixture?: { setStatus: (status: string) => void };
	}
}

function examples(name: string): BuiApprovalExpired[] {
	return [...document.querySelectorAll<BuiApprovalExpired>(`bui-approval-expired[data-example="${name}"]`)];
}

function setUpFixture(fixture: BuiApprovalExpired, { heading, detail, labels }: ApprovalExpiredDataset): void {
	fixture.setLabels(labels);
	fixture.heading = heading;
	// The detail is the host's own markup: text, a space and the amount in the mono face. The space is a text node
	// of its own, as upstream's JSX writes it ({" "}). In one node with the text, Chromium sets the amount 1/64px
	// further left, and the paired screenshots differ.
	const amount = document.createElement('span');
	amount.className = 'figures';
	amount.textContent = detail.amount;
	fixture.querySelector('[slot="detail"]')?.replaceChildren(detail.text, ' ', amount);

	const log = document.querySelector('[role="log"] ol');
	const record = (event: Event): void => {
		if (log && event instanceof CustomEvent) {
			const entry = document.createElement('li');
			entry.textContent = `${event.type} ${JSON.stringify(event.detail)}`;
			log.append(entry);
		}
	};
	for (const type of ['approve-requested', 'decline-requested', 'recovery-requested', 'undo-requested', 'countdown-ended']) {
		fixture.addEventListener(type, record);
	}
	document.querySelector('[data-action="clear-log"]')?.addEventListener('click', () => log?.replaceChildren());

	// The host of upstream's demo.
	const wait = (): void => {
		fixture.expiresAt = Date.now() + demoTiming.countdownSeconds * 1000;
	};
	let sending: number | undefined;
	const send = (): void => {
		window.clearTimeout(sending);
		sending = window.setTimeout(() => {
			// The host may have set another state in the meantime, as a failed delivery would.
			if (fixture.status === 'sending') {
				fixture.status = 'approved';
			}
		}, demoTiming.sendingMs);
	};
	fixture.addEventListener('approve-requested', send);
	fixture.addEventListener('recovery-requested', (event) => {
		if (event.detail.from === 'failed') {
			send();
		} else {
			wait();
		}
	});
	fixture.addEventListener('undo-requested', wait);
	window.approvalExpiredFixture = {
		setStatus: (status) => {
			fixture.setAttribute('status', status);
			if (status === 'waiting') {
				wait();
			}
		},
	};
	for (const button of document.querySelectorAll<HTMLButtonElement>('[data-set-status]')) {
		button.addEventListener('click', () => window.approvalExpiredFixture?.setStatus(button.dataset.setStatus ?? 'waiting'));
	}
	wait();
}

async function main(): Promise<void> {
	const search = window.location.search;
	const theme = parseChoice(search, 'theme', themes);
	const frame = parseChoice(search, 'frame', frames);
	const dataset = parseChoice(search, 'dataset', approvalExpiredDatasetNames);
	if (theme instanceof Error || frame instanceof Error || dataset instanceof Error) {
		const [problem] = [theme, frame, dataset].filter((value) => value instanceof Error);
		showProblem(problem);
		return;
	}
	setUpComponentPage({
		component: 'approval-expired',
		theme,
		options: [
			{ name: 'dataset', label: 'Dataset', choices: approvalExpiredDatasetNames, value: dataset },
			{ name: 'frame', label: 'Frame', choices: frames, value: frame },
		],
	});
	document.querySelector('.fixture-section')?.setAttribute('data-frame', frame);

	await customElements.whenDefined('bui-approval-expired');
	const [fixture] = examples('fixture');
	setUpFixture(fixture, approvalExpiredDatasets[dataset]);

	for (const element of examples('labels')) {
		element.setLabels({
			whyLabel: 'Reason',
			whyText: 'The change touches the billing tables',
			approve: 'Deploy',
			decline: 'Hold',
			sending: 'Deploying…',
			groupLabel: 'Deploy approval',
		});
	}
	document.body.dataset.ready = '';
}

void main();
