// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not, which proves the detail types are
// not `any`.

import 'beautiful-ui-web-components/components/selection-actions';
import type {
	BuiSelectionActions,
	SelectionActionSet,
	SelectionActionsLabels,
	SelectionActionsPassage,
	SelectionActionsRequestedDetail,
	SelectionActionsStatus,
} from 'beautiful-ui-web-components/components/selection-actions';

const passage: SelectionActionsPassage = { before: 'Pistachio sells. ', selected: 'Churn it first.' };
const actions: SelectionActionSet = {
	primary: [{ id: 'improve', label: 'Improve', busyLabel: 'Improving' }],
	more: [{ id: 'shorten', label: 'Shorten' }],
};
const labels: Partial<SelectionActionsLabels> = { keep: 'Accept', editing: 'Working' };

const selection = document.querySelector('bui-selection-actions');
if (selection) {
	selection.setPassage(passage);
	selection.setActions(actions);
	selection.setLabels(labels);
	selection.setRewrite('Churn pistachio first.');
	const status: SelectionActionsStatus = selection.status;
	console.log(status);
	selection.status = 'thinking';
	// @ts-expect-error there is no status of this name.
	selection.status = 'busy';

	selection.addEventListener('action-requested', (event) => {
		const id: string | null = event.detail.id;
		const prompt: string | null = event.detail.prompt;
		const retry: boolean = event.detail.retry;
		// @ts-expect-error action-requested has no text.
		console.log(id, prompt, retry, event.detail.text);
	});
	selection.addEventListener('rewrite-kept', (event) => {
		const text: string = event.detail.text;
		// @ts-expect-error rewrite-kept has no id.
		console.log(text, event.detail.id);
	});
	selection.addEventListener('rewrite-discarded', (event) => {
		const detail: null = event.detail;
		console.log(detail);
	});
	const onRequested = (event: CustomEvent<SelectionActionsRequestedDetail>): void => {
		console.log(event.detail.id);
	};
	selection.addEventListener('action-requested', onRequested);
	selection.removeEventListener('action-requested', onRequested);

	// Native events keep their own types.
	selection.addEventListener('keydown', (event) => console.log(event.key));
}

const created: BuiSelectionActions = document.createElement('bui-selection-actions');
// @ts-expect-error a passage has a selected part.
created.setPassage({ before: 'Pistachio sells. ' });
// @ts-expect-error both groups are given.
created.setActions({ primary: [] });
// @ts-expect-error an action has a label.
created.setActions({ primary: [{ id: 'improve' }], more: [] });
// @ts-expect-error there is no label of this name.
created.setLabels({ title: 'Edit' });
