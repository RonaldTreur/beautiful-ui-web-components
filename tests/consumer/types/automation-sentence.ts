// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/automation-sentence';
import type {
	AutomationKind,
	AutomationOption,
	AutomationRule,
	AutomationSentenceLabels,
	AutomationSentenceValue,
	BuiAutomationSentence,
} from 'beautiful-ui-web-components/components/automation-sentence';

const options: readonly AutomationOption[] = [
	{ id: 'order', kind: 'trigger', label: 'an order ships', hint: 'Trigger' },
	{ id: 'reply', kind: 'action', label: 'draft a reply' },
];
const rules: readonly AutomationRule[] = [
	{ kind: 'trigger', after: /\bwhen\s+$/i },
	{ kind: 'schedule', after: /\s$/, min: 3 },
];
const labels: Partial<AutomationSentenceLabels> = { title: 'New rule', trigger: 'Start' };

const automation = document.querySelector('bui-automation-sentence');
if (automation) {
	automation.activation = 'off';
	automation.setOptions(options);
	automation.setRules(rules);
	automation.setLabels(labels);
	automation.setSentence([{ type: 'text', text: 'When ' }, { type: 'token', optionId: 'order' }]);
	const sentence: AutomationSentenceValue = automation.getSentence();
	automation.setSentence(sentence);
	automation.setSentence(sentence.parts);
	automation.addEventListener('sentence-changed', (event) => {
		for (const part of event.detail.parts) {
			const kind: AutomationKind | undefined = part.type === 'token' ? part.kind : undefined;
			console.log(kind, part.type === 'text' ? part.text.length : part.label.length);
		}
	});
	automation.addEventListener('automation-toggled', (event) => {
		const on: boolean = event.detail.on;
		console.log(on, event.detail.text.length);
	});
	// Native events keep their own types.
	automation.addEventListener('click', (event) => console.log(event.clientX));
	// @ts-expect-error the sentence's own event does not say whether it is on.
	automation.addEventListener('sentence-changed', (event) => console.log(event.detail.on));
}

const created: BuiAutomationSentence = document.createElement('bui-automation-sentence');
// @ts-expect-error a kind the element does not have.
created.setOptions([{ id: 'a', kind: 'person', label: 'A' }]);
// @ts-expect-error a rule needs a pattern.
created.setRules([{ kind: 'trigger' }]);
// @ts-expect-error a tag is named by its option.
created.setSentence([{ type: 'token', label: 'an order ships' }]);
// @ts-expect-error a label the element does not have.
created.setLabels({ heading: 'New rule' });
