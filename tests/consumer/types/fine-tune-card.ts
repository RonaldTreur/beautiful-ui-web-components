// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not.

import 'beautiful-ui-web-components/components/fine-tune-card';
import type {
	BuiFineTuneCard,
	FineTuneCardLabels,
	FineTuneField,
	FineTuneLayout,
	FineTuneOption,
} from 'beautiful-ui-web-components/components/fine-tune-card';

const fields: readonly FineTuneField[] = [
	{ key: 'width', label: 'W', value: 324, min: 40, max: 999 },
	{ key: 'opacity', label: 'Opacity', value: 100, min: 0, max: 100, step: 5, suffix: '%' },
];
const options: readonly FineTuneOption[] = [{ key: 'classic', label: 'Classic' }];
const labels: Partial<FineTuneCardLabels> = { placeholder: 'Pick one' };

const card = document.querySelector('bui-fine-tune-card');
if (card) {
	card.heading = 'Label';
	card.layout = 'grid';
	card.option = 'classic';
	card.setFields(fields);
	card.setValues({ width: 200 });
	card.setOptions(options);
	card.setLabels(labels);
	card.addEventListener('fine-tune-changed', (event) => {
		const layout: FineTuneLayout = event.detail.layout;
		console.log(layout, event.detail.values.width.toFixed(), event.detail.option?.length);
	});
	// Native events keep their own types.
	card.addEventListener('click', (event) => console.log(event.clientX));
	// @ts-expect-error the detail has no such field.
	card.addEventListener('fine-tune-changed', (event) => console.log(event.detail.segment));
	// @ts-expect-error the option can be null.
	card.addEventListener('fine-tune-changed', (event) => console.log(event.detail.option.length));
}

const created: BuiFineTuneCard = document.createElement('bui-fine-tune-card');
// @ts-expect-error a key is required.
created.setFields([{ label: 'W', value: 1, min: 0, max: 2 }]);
// @ts-expect-error a value is a number.
created.setValues({ width: '200' });
// @ts-expect-error an option is not a text alone.
created.setOptions(['Classic']);
// @ts-expect-error a label the element does not have.
created.setLabels({ title: 'Label' });
