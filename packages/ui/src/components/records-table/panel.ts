// The panel that a column header of <bui-records-table> opens: a dialog in
// the top layer where the column's type, tool, inputs and prompt are set and a
// calculation is asked for. One panel serves every column.

import { GlideHighlight } from '../../internal/glide-highlight.js';
import { orderChildren } from '../../internal/keyed-list.js';
import { type Box, placeOverlay } from '../../internal/placement.js';
import { setText } from '../../internal/text.js';
import type { ParsedConfig, RecordsTableColumnSetting, RecordsTableColumnType, RecordsTableTool } from './config.js';
import type { ParsedColumn } from './data.js';
import { type RecordsTableLabels, fill } from './labels.js';
import { Picker, type PickerContent, type Span } from './picker.js';
import { PromptField } from './prompt-field.js';
import { type HeaderView, type Templates, part, setAttribute } from './views.js';

/** What the panel shows of the table. */
export interface PanelContent {
	readonly columns: readonly ParsedColumn[];
	readonly types: readonly RecordsTableColumnType[];
	readonly tools: ReadonlyArray<Required<RecordsTableTool>>;
	readonly settings: readonly RecordsTableColumnSetting[];
	readonly labels: Readonly<RecordsTableLabels>;
	/** Whether any cell of the table is pending. */
	readonly isCalculating: boolean;
}

/** What the panel asks of the element. */
export interface PanelOwner {
	content(): PanelContent;
	/** The panel opened for this column, or closed. */
	opened(key: string | null): void;
	/** The person changed the column's configuration. */
	configure(key: string, change: Partial<ParsedConfig>): void;
	calculate(key: string): void;
	hide(key: string): void;
}

type PickerName = 'type' | 'tool' | 'inputs';

/** Upstream's numbers: 6px below the header, 16px from the viewport's edge. */
const placement = { gap: 6, margin: 16 };

/** How many inputs the Inputs row names. */
const namedInputs = 2;

function partsOf(node: HTMLElement) {
	return {
		title: part(node, '.panel-title'),
		/** The rows that open a picker. */
		choices: { type: part(node, '#type'), tool: part(node, '#tool'), inputs: part(node, '#inputs') } satisfies Record<PickerName, HTMLElement>,
		grounding: part(node, '#grounding'),
		about: part(node, '.about'),
		help: part(node, '.help'),
		calculate: part(node, '.calculate'),
		pin: part(node, '.pin'),
		more: part(node, '.more-settings'),
		hide: part(node, '.hide'),
		settings: part(node, '.settings'),
		settingsTitle: part(node, '.settings-title'),
	};
}

export class ColumnPanel {
	private readonly parts: ReturnType<typeof partsOf>;
	private readonly settingViews = new Map<string, HTMLElement>();
	private readonly prompt: PromptField;
	private readonly glide: GlideHighlight;
	private readonly picker: Picker;

	/** The column and the header the panel is open for. */
	private open: { readonly key: string; readonly header: HeaderView } | null = null;

	/** The picker that is open or was last. */
	private pickerName: PickerName = 'type';

	private frame = 0;

	/** Where the panel is, from left to right. */
	private span: Span = { left: 0, width: 0 };

	constructor(private readonly node: HTMLElement, private readonly templates: Templates, private readonly owner: PanelOwner) {
		this.parts = partsOf(node);
		this.prompt = new PromptField(part(node, '.prompt'), () => this.reportPrompt());
		const actions = part(node, '.panel-actions');
		this.glide = new GlideHighlight(actions, part(actions, '.highlight'), '.panel-action');
		this.picker = new Picker(part(node, '.picker'), templates, (key) => this.pick(key));
	}

	/** Starts answering the person. The element calls it when it connects. */
	connect(): void {
		this.glide.connect();
		this.picker.connect();
		this.prompt.connect();
		this.node.addEventListener('beforetoggle', this.onBeforeToggle);
		this.node.addEventListener('pointerdown', this.onPointerDown);
		this.node.addEventListener('keydown', this.onKeyDown);
		this.node.addEventListener('click', this.onClick);
	}

	/** Closes the panel and leaves nothing running or listening. */
	disconnect(): void {
		this.close();
		this.glide.disconnect();
		this.picker.disconnect();
		this.prompt.disconnect();
		this.node.removeEventListener('beforetoggle', this.onBeforeToggle);
		this.node.removeEventListener('pointerdown', this.onPointerDown);
		this.node.removeEventListener('keydown', this.onKeyDown);
		this.node.removeEventListener('click', this.onClick);
	}

	/** The key of the column the panel is open for. */
	get openKey(): string | null {
		return this.open?.key ?? null;
	}

	/** Opens the panel under `header` for the column `key`, which has a configuration, and moves focus to its first control. */
	show(key: string, header: HeaderView): void {
		this.close();
		this.open = { key, header };
		this.showHelp(false);
		this.showSettings(false);
		this.update();
		this.node.showPopover();
		header.trigger.setAttribute('aria-expanded', 'true');
		this.follow();
		// Focus can leave the open panel, so Escape is heard wherever it is.
		document.addEventListener('keydown', this.onDocumentKeyDown, true);
		this.owner.opened(key);
		this.parts.choices.type.focus({ preventScroll: true });
	}

	/** Closes the panel. Focus moves from it to its header. */
	close(): void {
		if (this.open) {
			this.node.hidePopover();
		}
		// Removing the element closes the popover without an event.
		this.closed();
	}

	/** Hears the browser close the panel, for a press outside or another popover. */
	private readonly onBeforeToggle = ({ target, newState }: ToggleEvent): void => {
		if (target === this.node && newState === 'closed') {
			this.closed();
		}
	};

	/** Clears the open state, once. A prompt that was not reported yet is reported last. */
	private closed(): void {
		const { open, node } = this;
		if (!open) {
			return;
		}
		this.open = null;
		const prompt = this.prompt.takeChange();
		cancelAnimationFrame(this.frame);
		document.removeEventListener('keydown', this.onDocumentKeyDown, true);
		this.picker.close();
		if (node.matches(':focus-within')) {
			open.header.trigger.focus({ preventScroll: true });
		}
		open.header.trigger.setAttribute('aria-expanded', 'false');
		this.glide.reset();
		this.prompt.clear();
		this.owner.opened(null);
		if (prompt) {
			this.owner.configure(open.key, { prompt });
		}
	}

	// Showing the column

	/** Shows the current data. The element closes the panel before its column goes or loses its configuration. */
	update(): void {
		if (!this.open) {
			return;
		}
		const { key } = this.open;
		const { columns, types, tools, settings, labels, isCalculating } = this.owner.content();
		const column = columns.find((candidate) => candidate.key === key);
		if (!column?.config) {
			return;
		}
		const { config } = column;
		const labelOf = (other: string): string => columns.find((candidate) => candidate.key === other)?.label ?? other;
		const type = types.find((candidate) => candidate.key === config.type);
		const tool = tools.find((candidate) => candidate.key === config.tool);

		setText(this.parts.title, column.label);
		for (const name of ['type', 'tool', 'grounding', 'inputs'] as const) {
			setText(part(this.node, `#${name}-label`), labels[name]);
		}
		// As upstream does for a type it does not know.
		this.showChoice('type', type?.label ?? config.type, type?.icon ?? 'text');
		this.showChoice('tool', tool?.label ?? config.tool, tool?.kind ?? null);
		setAttribute(this.parts.grounding, 'aria-checked', String(config.grounding));
		setAttribute(this.parts.about, 'aria-label', labels.aboutGrounding);
		this.showHelp(this.parts.about.ariaExpanded === 'true');
		this.showInputs(config.inputs.map(labelOf), labels);
		setAttribute(this.prompt.node, 'aria-label', fill(labels.prompt, 'label', column.label));
		setAttribute(this.prompt.node, 'aria-placeholder', labels.promptPlaceholder);
		this.prompt.show(config.prompt, labelOf);
		setText(part(this.parts.calculate, '.calculate-text'), labels.calculate);
		// Not `disabled`, which would take focus from it when a calculation starts.
		setAttribute(this.parts.calculate, 'aria-disabled', String(isCalculating));
		setAttribute(this.parts.pin, 'aria-pressed', String(config.pinned));
		setText(part(this.parts.pin, '.panel-action-text'), config.pinned ? labels.unpin : labels.pin);
		setText(part(this.parts.more, '.panel-action-text'), labels.moreSettings);
		setText(part(this.parts.hide, '.panel-action-text'), labels.hide);
		this.parts.hide.hidden = !column.hideable;
		this.updateSettings(settings, config, labels);
		this.picker.update(this.pickerContent());
	}

	private showChoice(name: 'type' | 'tool', label: string, icon: string | null): void {
		setText(part(this.parts.choices[name], '.choice-value'), label);
		this.templates.showIcon(part(this.parts.choices[name], '.choice-icon'), icon);
	}

	/** Names the first inputs and counts the others. Nothing here takes focus, so the whole of it can be replaced. */
	private showInputs(inputs: readonly string[], labels: Readonly<RecordsTableLabels>): void {
		const texts = inputs.length > namedInputs ? [...inputs.slice(0, namedInputs), `+${inputs.length - namedInputs}`] : inputs;
		const nodes = texts.map((text, index) => {
			const node = document.createElement('span');
			node.className = index < namedInputs ? 'chip' : 'input-count';
			node.textContent = text;
			return node;
		});
		// A space between the names, which a flex row does not show, keeps them apart for assistive technology.
		part(this.parts.choices.inputs, '.input-chips').replaceChildren(...nodes.length > 0 ? nodes.flatMap((node) => [node, ' ']) : [labels.selectInputs]);
	}

	private updateSettings(settings: readonly RecordsTableColumnSetting[], config: ParsedConfig, labels: Readonly<RecordsTableLabels>): void {
		this.parts.more.hidden = settings.length === 0;
		if (settings.length === 0) {
			this.showSettings(false);
		}
		setText(this.parts.settingsTitle, labels.settings);
		const keys = new Set(settings.map(({ key }) => key));
		for (const [key, node] of this.settingViews) {
			if (!keys.has(key)) {
				node.remove();
				this.settingViews.delete(key);
			}
		}
		const nodes = settings.map(({ key, label }) => {
			const node = this.settingViews.get(key) ?? this.templates.copy('setting');
			this.settingViews.set(key, node);
			setText(part(node, '.config-label'), label);
			setAttribute(part(node, '.switch'), 'aria-label', label);
			setAttribute(part(node, '.switch'), 'aria-checked', String(config.settings.get(key) === true));
			return node;
		});
		orderChildren(this.parts.settings, nodes, this.parts.settingsTitle, this.parts.settings.querySelector(':focus'));
	}

	private showHelp(isOpen: boolean): void {
		setAttribute(this.parts.about, 'aria-expanded', String(isOpen));
		setText(this.parts.help, isOpen ? this.owner.content().labels.groundingHelp : '');
	}

	private showSettings(isOpen: boolean): void {
		setAttribute(this.parts.more, 'aria-expanded', String(isOpen));
		this.parts.settings.hidden = !isOpen;
	}

	private pickerContent(): PickerContent {
		const { columns, types, tools, labels } = this.owner.content();
		const config = this.config();
		switch (this.pickerName) {
			case 'type':
				return { heading: labels.typePicker, multiple: false, options: types.map(({ key, label, icon }) => ({ key, label, icon, checked: key === config?.type })) };
			case 'tool':
				return {
					heading: labels.toolPicker,
					multiple: false,
					options: tools.filter(({ selectable }) => selectable).map(({ key, label, kind }) => ({ key, label, icon: kind, checked: key === config?.tool })),
				};
			case 'inputs':
				return {
					heading: labels.inputsPicker,
					multiple: true,
					options: columns.filter(({ key }) => key !== this.openKey).map(({ key, label }) => ({ key, label, icon: null, checked: config?.inputs.includes(key) === true })),
				};
		}
	}

	private config(): ParsedConfig | null {
		return this.owner.content().columns.find(({ key }) => key === this.openKey)?.config ?? null;
	}

	// What the person does

	private configure(change: Partial<ParsedConfig>): void {
		if (this.open) {
			this.owner.configure(this.open.key, change);
		}
	}

	private reportPrompt(): void {
		const prompt = this.open && this.prompt.takeChange();
		if (prompt) {
			this.configure({ prompt });
		}
	}

	/** A press in the panel closes its picker, except on the rows that open one, which their click handles. */
	private readonly onPointerDown = ({ target }: PointerEvent): void => {
		if (target instanceof Node && ![this.picker.node, ...Object.values(this.parts.choices)].some((node) => node.contains(target))) {
			this.picker.close();
		}
	};

	private readonly onKeyDown = (event: KeyboardEvent): void => {
		if (event.key === 'Enter' && event.repeat && event.target !== this.prompt.node) {
			// The Enter that opened the panel or a picker is still held.
			event.preventDefault();
		}
	};

	private readonly onClick = ({ target }: MouseEvent): void => {
		const { open } = this;
		const config = this.config();
		const button = target instanceof Element ? target.closest('button') : null;
		if (!open || !config || !button || this.picker.node.contains(button)) {
			return;
		}
		const name = (['type', 'tool', 'inputs'] as const).find((choice) => this.parts.choices[choice] === button);
		if (name) {
			this.togglePicker(name);
		} else if (button === this.parts.grounding) {
			this.configure({ grounding: !config.grounding });
		} else if (button === this.parts.about) {
			this.showHelp(button.ariaExpanded !== 'true');
		} else if (button === this.parts.calculate) {
			if (button.ariaDisabled !== 'true') {
				this.close();
				this.owner.calculate(open.key);
			}
		} else if (button === this.parts.pin) {
			this.configure({ pinned: !config.pinned });
		} else if (button === this.parts.more) {
			this.showSettings(button.ariaExpanded !== 'true');
		} else if (button === this.parts.hide) {
			this.close();
			this.owner.hide(open.key);
		} else {
			for (const [key, node] of this.settingViews) {
				if (node.contains(button)) {
					this.configure({ settings: new Map(config.settings).set(key, config.settings.get(key) !== true) });
				}
			}
		}
	};

	private togglePicker(name: PickerName): void {
		const choice = this.parts.choices[name];
		if (this.picker.opener === choice) {
			this.picker.close();
			return;
		}
		this.pickerName = name;
		this.picker.open(choice, this.span, this.pickerContent());
	}

	private pick(key: string): void {
		const config = this.config();
		if (!config) {
			return;
		}
		if (this.pickerName === 'inputs') {
			const { inputs } = config;
			this.configure({ inputs: inputs.includes(key) ? inputs.filter((input) => input !== key) : [...inputs, key] });
			return;
		}
		this.picker.close();
		if (key !== config[this.pickerName]) {
			this.configure({ [this.pickerName]: key });
		}
	}

	/**
	 * Escape closes the picker, or else the panel, and returns focus to what
	 * opened it, wherever focus is on the page. Used up, so that a dialog around
	 * the element stays open. While text is composed the key is the editor's.
	 */
	private readonly onDocumentKeyDown = (event: KeyboardEvent): void => {
		const { open } = this;
		if (event.key !== 'Escape' || event.isComposing || !open) {
			return;
		}
		event.preventDefault();
		const opener = this.picker.opener;
		if (opener) {
			this.picker.close();
			opener.focus({ preventScroll: true });
		} else {
			this.close();
			open.header.trigger.focus({ preventScroll: true });
		}
	};

	// Placement

	/** Places the panel now and before every frame while it is open, so that it follows its header through any scrolling or layout change. */
	private follow(): void {
		this.place();
		this.frame = requestAnimationFrame(() => this.follow());
	}

	private place(): void {
		const { node, open } = this;
		if (!open) {
			return;
		}
		const { clientWidth: width, clientHeight: height } = document.documentElement;
		// The panel never grows past the viewport less both margins, and scrolls inside when it is taller.
		node.style.maxWidth = `${Math.max(0, width - 2 * placement.margin)}px`;
		node.style.maxHeight = `${Math.max(0, height - 2 * placement.margin)}px`;
		const header: Box = open.header.node.getBoundingClientRect();
		// offsetWidth and offsetHeight ignore the entrance's scale.
		const size = { width: node.offsetWidth, height: node.offsetHeight };
		const { top, left, side } = placeOverlay(header, size, { width, height }, placement);
		node.style.top = `${top}px`;
		node.style.left = `${left}px`;
		node.dataset.side = side;
		this.span = { left, width: size.width };
		this.picker.place(this.span);
	}
}
