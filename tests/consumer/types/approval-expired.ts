// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/approval-expired';
import type {
	ApprovalExpiredEventMap,
	ApprovalExpiredLabels,
	ApprovalExpiredLapsedStatus,
	ApprovalExpiredStatus,
	BuiApprovalExpired,
} from 'beautiful-ui-web-components/components/approval-expired';

const status: ApprovalExpiredStatus = 'timed-out';
const labels: Partial<ApprovalExpiredLabels> = { approve: 'Deploy', askedAt: 'Asked at 9:15' };

const card = document.querySelector('bui-approval-expired');
if (card) {
	card.status = status;
	card.heading = 'Deploy the schema change?';
	card.expiresAt = Date.now() + 60_000;
	card.setLabels(labels);

	card.addEventListener('approve-requested', (event) => {
		const detail: null = event.detail;
		console.log(detail);
		card.status = 'approved';
	});
	card.addEventListener('recovery-requested', (event) => {
		const from: ApprovalExpiredLapsedStatus = event.detail.from;
		console.log(from);
	});
	card.addEventListener('undo-requested', (event) => {
		const from: 'approved' | 'declined' = event.detail.from;
		console.log(from);
	});
	const ended = (event: ApprovalExpiredEventMap['countdown-ended']): void => console.log(event.type);
	card.addEventListener('countdown-ended', ended);
	card.removeEventListener('countdown-ended', ended);
	card.addEventListener('decline-requested', () => card.remove());

	// Native events keep their own types.
	card.addEventListener('click', (event) => console.log(event.clientX));

	// @ts-expect-error approve-requested has no detail to read from.
	card.addEventListener('approve-requested', (event) => console.log(event.detail.from));
	// @ts-expect-error a recovery never comes from an answered card.
	card.addEventListener('recovery-requested', (event) => console.log(event.detail.from === 'approved'));
}

const created: BuiApprovalExpired = document.createElement('bui-approval-expired');
// @ts-expect-error a status is not any string.
created.status = 'paused';
// @ts-expect-error the time of expiry is a number.
created.expiresAt = '2030-01-01';
// @ts-expect-error a label is a string.
created.setLabels({ approve: 3 });
// @ts-expect-error there is no label of this name.
created.setLabels({ title: 'Approve' });
