// Older engines lack `Symbol.metadata`. The decorator helpers read the same
// registered symbol, so metadata written here is visible to them.
const symbolWithMetadata: { metadata?: symbol } = Symbol;
symbolWithMetadata.metadata ??= Symbol.for('Symbol.metadata');

export interface ElementBinding {
	propertyKey: string;
	selector: string;
}

export interface AttributeBinding {
	propertyKey: string;
	attributeName: string;
}

export enum AttributeType {
	Number = 'number',
	String = 'string',
	Boolean = 'boolean',
}

/**
 * Adds a binding to the decorated class's own list in `metadata`. A subclass's
 * metadata inherits from its parent's, so the list is replaced rather than
 * changed in place, which would add the binding to the parent too. A binding
 * for a property that already has one, such as an inherited accessor bound to
 * another attribute, replaces it.
 */
function addBinding<Binding extends { propertyKey: string }>(
	metadata: DecoratorMetadata,
	key: 'attributeBindings' | 'elementBindings',
	binding: Binding
) {
	const current = (metadata[key] as Binding[] | undefined) ?? [];
	metadata[key] = [...current.filter(({ propertyKey }) => propertyKey !== binding.propertyKey), binding];
}

/**
 * Registers the class under `name`.
 *
 * Registering the same class twice does nothing. When `name` is already taken
 * by a different class, for example by a second copy of this package on the
 * page, the first class stays registered and the conflict is reported with
 * `console.error` instead of throwing.
 */
export function customElement(name: string) {
	return <This extends CustomElementConstructor>(_: This, { addInitializer }: ClassDecoratorContext<This>) => {
		addInitializer(function (this: This) {
			const registered = customElements.get(name);
			if (registered === undefined) {
				customElements.define(name, this);
			} else if (registered !== this) {
				console.error(
					`<${name}> is already defined by a different class, so this one was not registered. `
					+ 'Check whether the page loads two copies or versions of the package.'
				);
			}
		});
	};
}

export function bind<This extends HTMLElement>(
	value: (this: This, ...args: never[]) => unknown,
	{ kind, name, addInitializer }: ClassMethodDecoratorContext<This>
) {
	if (kind !== 'method') {
		throw new Error('Can not apply `bind` to anything other than class methods.');
	}

	addInitializer(function (this: This) {
		Reflect.set(this, name, value.bind(this));
	});
}

export function bindTemplateElement(selector: string) {
	return function (_: undefined, { name, metadata }: ClassFieldDecoratorContext<HTMLElement, HTMLElement | null>) {
		addBinding<ElementBinding>(metadata, 'elementBindings', { propertyKey: name as string, selector });
	};
}

interface BindAttributeConfig {
	type?: AttributeType;
	required?: boolean;
}

type AttributeBindingType = string | number | boolean;

type BindAttributeAccessorDecoratorTarget<This extends HTMLElement> = ClassAccessorDecoratorTarget<
	This,
	AttributeBindingType | null
>;
type BindAttributeAccessorDecoratorContext<This extends HTMLElement> = ClassAccessorDecoratorContext<
	This,
	AttributeBindingType | null
>;
type BindAttributeAccessorDecoratorFn<T extends AttributeBindingType> = <This extends HTMLElement>(
	target: BindAttributeAccessorDecoratorTarget<This>,
	context: BindAttributeAccessorDecoratorContext<This>
) => ClassAccessorDecoratorResult<This, T>;

/**
 * Binds an `accessor` to an attribute. The attribute is the only state: the
 * accessor's initializer is a per-instance default that is never written.
 *
 * Reading:
 * - String: the attribute's text, including `''`. When absent, the default, or
 *   `''` without one.
 * - Number: the attribute parsed as `parseFloat` does, so leading numeric text
 *   counts (`'12px'` reads as 12). When absent, or when it does not parse to a
 *   finite number, the default, or `0` without one. A literal `'0'` reads as 0.
 * - Boolean: presence. Any text, including `'false'`, reads as true. Defaults
 *   are ignored.
 * - Required: reading an absent attribute throws, whatever the default. The
 *   check runs on every read, so it also catches removal after connection.
 *
 * Writing:
 * - `null` and `undefined` remove the attribute. So does `false` for a boolean.
 * - `true` for a boolean writes an empty attribute.
 * - Anything else is written as text, including `0` and `''`.
 */
export function bindAttribute<T extends string = string>(
	attributeName: string,
	cfg?: BindAttributeConfig & { type?: AttributeType.String }
): BindAttributeAccessorDecoratorFn<T>;
export function bindAttribute(
	attributeName: string,
	cfg: BindAttributeConfig & { type: AttributeType.Number }
): BindAttributeAccessorDecoratorFn<number>;
export function bindAttribute(
	attributeName: string,
	cfg: BindAttributeConfig & { type: AttributeType.Boolean }
): BindAttributeAccessorDecoratorFn<boolean>;
export function bindAttribute(
	attributeName: string,
	cfg?: BindAttributeConfig
): BindAttributeAccessorDecoratorFn<AttributeBindingType> {
	return function <This extends HTMLElement>(
		target: BindAttributeAccessorDecoratorTarget<This>,
		{ name, kind, metadata }: BindAttributeAccessorDecoratorContext<This>
	): ClassAccessorDecoratorResult<This, AttributeBindingType> {
		if (kind !== 'accessor') {
			throw new Error(`Cannot apply \`bindAttribute\` to ${kind}.`);
		}

		const type = cfg?.type;
		const required = !!cfg?.required;
		addBinding<AttributeBinding>(metadata, 'attributeBindings', { propertyKey: name as string, attributeName });

		const get = function (this: This): AttributeBindingType {
			const value = this.getAttribute(attributeName);
			if (value === null && required) {
				throw new Error(`Missing required attribute \`${attributeName}\` on <${this.localName}>.`);
			}
			if (type === AttributeType.Boolean) {
				return value !== null;
			}

			// The accessor's own storage holds this instance's initializer value. It
			// is undefined when the accessor has no initializer.
			const fallback: AttributeBindingType | null | undefined = target.get.call(this);
			if (type === AttributeType.Number) {
				const parsed = value === null ? NaN : parseFloat(value);
				if (Number.isFinite(parsed)) {
					return parsed;
				}
				return typeof fallback === 'number' ? fallback : 0;
			}
			if (value !== null) {
				return value;
			}
			return fallback === null || fallback === undefined ? '' : String(fallback);
		};

		const set = function (this: This, newValue: AttributeBindingType | null | undefined) {
			if (newValue === null || newValue === undefined || (type === AttributeType.Boolean && !newValue)) {
				this.removeAttribute(attributeName);
			} else {
				this.setAttribute(attributeName, type === AttributeType.Boolean ? '' : String(newValue));
			}
		};

		return {
			get,
			set,
		};
	};
}

/**
 * One update may not reach this many renders in a row. Bound attribute writes
 * from `render()` ask for each one after the first.
 */
const maxRenderPasses = 10;

function attributeBindingsOf(metadata: DecoratorMetadata | null | undefined): AttributeBinding[] {
	return (metadata?.attributeBindings as AttributeBinding[] | undefined) ?? [];
}

// Types only: the methods themselves are HTMLElement's. On a component with an
// event map, a listener for one of its events receives that event's type.
// Merging is safe here because the class inherits both methods, so none is
// left without an implementation.
export interface BaseComponentElement<Events = undefined> {
	addEventListener<K extends keyof Events & string>(type: K, listener: (this: this, event: Events[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: this, event: HTMLElementEventMap[K]) => unknown, options?: boolean | AddEventListenerOptions): void;
	addEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | AddEventListenerOptions): void;
	removeEventListener<K extends keyof Events & string>(type: K, listener: (this: this, event: Events[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener<K extends keyof HTMLElementEventMap>(type: K, listener: (this: this, event: HTMLElementEventMap[K]) => unknown, options?: boolean | EventListenerOptions): void;
	removeEventListener(type: string, listener: EventListenerOrEventListenerObject, options?: boolean | EventListenerOptions): void;
}

// Keep each name paired with its own detail, even when the caller has a union of names.
type EventArgs<Events> = Events extends undefined
	? [eventName: string, detail?: unknown]
	: { [K in keyof Events & string]: [eventName: K, detail: Events[K] extends CustomEvent<infer D> ? D : never] }[keyof Events & string];

/**
 * Base class for custom elements. This comment is its lifecycle contract.
 *
 * Load order:
 * - Attributes work before the element is defined.
 * - A property assigned to a bound attribute accessor before definition is an
 *   own property that hides the accessor. When the element connects, each one
 *   is removed and its value assigned through the accessor, before the first
 *   render. Until then reads and writes use the own property. So on an element
 *   upgraded outside the document, the property wins over the attribute when it
 *   connects. A setter that throws there is reported with `reportError()`, and
 *   the other properties still apply and the element still renders.
 * - Methods, and setters without a bound attribute such as setters for
 *   structured data, exist only once the instance has upgraded. Assigned before
 *   that, such a property stays an own property and hides the setter. Wait for
 *   `customElements.whenDefined(tag)`, which upgrades instances in the
 *   document. An instance outside the document upgrades only when it connects
 *   or is passed to `customElements.upgrade()`.
 *
 * Rendering: `render()` runs when the element connects and again for each
 * change to a bound attribute while connected. It is never re-entered. A bound
 * attribute written during `render()` asks for one more render after the
 * current one returns. Asking for a tenth render in a row throws instead. An
 * error from `render()` propagates. Changes while detached do not render.
 * Connecting renders the latest state.
 *
 * Setup: `onConnected()` runs once per connection, right after the first render
 * that succeeds, before any further render that one asked for. If the first
 * render throws, the next change to a bound attribute renders again and then
 * runs it. An error from `onConnected()` is reported with `reportError()`, and
 * a render the first one asked for still runs. `onDisconnected()` runs on
 * every disconnection, also when `onConnected()` did not, because `render()`
 * may already have started work.
 *
 * Inheritance: a subclass's bindings add to its parent's without changing
 * them. Binding an inherited accessor to another attribute replaces the
 * parent's binding for that subclass.
 */
// eslint-disable-next-line @typescript-eslint/no-unsafe-declaration-merging -- see the interface above
export abstract class BaseComponentElement<Events = undefined> extends HTMLElement {
	static get observedAttributes() {
		return attributeBindingsOf(this[Symbol.metadata]).map(({ attributeName }) => attributeName);
	}

	protected contentRoot: ShadowRoot; // ShadowRoot - no matter if mode is open or closed

	private connected: boolean = false;

	/** Whether `onConnected()` ran for the current connection. */
	private setUp: boolean = false;

	private rendering: boolean = false;

	/** A bound attribute changed during the current render. */
	private renderAgain: boolean = false;

	constructor(template: string, style: string) {
		super();

		const styleElement = document.createElement('style');
		const templateElement = document.createElement('template');
		styleElement.textContent = style;
		templateElement.innerHTML = template;

		this.contentRoot = this.attachShadow({ mode: 'open' });
		this.contentRoot.append(styleElement, templateElement.content.cloneNode(true));
	}

	connectedCallback() {
		this.bindElements();

		const slots = this.shadowRoot?.querySelectorAll('slot');
		if (slots && slots.length) {
			slots.forEach((slotEl) => slotEl.addEventListener('slotchange', this.onSlotChange));
		}

		// Not connected yet, so the attribute changes this makes do not render.
		this.applyEarlyProperties();
		this.connected = true;
		this.update();
	}

	/**
	 * Assigns each own property that hides a bound accessor through that
	 * accessor. Such a property was assigned before the element was defined.
	 */
	private applyEarlyProperties() {
		for (const { propertyKey } of attributeBindingsOf(this.constructor[Symbol.metadata])) {
			if (Object.hasOwn(this, propertyKey)) {
				const value: unknown = Reflect.get(this, propertyKey);
				Reflect.deleteProperty(this, propertyKey);
				try {
					Reflect.set(this, propertyKey, value);
				} catch (error) {
					reportError(error);
				}
			}
		}
	}

	/**
	 * The only caller of `render()`. During a render it only asks for another
	 * pass. Otherwise it renders until no pass asks for another. After the first
	 * pass that returns, it runs `onConnected()` if this connection has not run
	 * it yet, so a later pass that throws does not skip setup.
	 */
	private update() {
		if (this.rendering) {
			this.renderAgain = true;
			return;
		}
		let passes = 0;
		try {
			do {
				passes++;
				if (passes === maxRenderPasses) {
					throw new Error(
						`<${this.localName}> kept changing its bound attributes while rendering. Stopped before render ${maxRenderPasses}.`
					);
				}
				this.renderAgain = false;
				this.rendering = true;
				try {
					this.render();
				} finally {
					this.rendering = false;
				}
				if (this.connected && !this.setUp) {
					this.setUp = true;
					// Not rendering, so a bound attribute written here renders at once.
					// An error is reported, and a pass the render asked for still runs.
					try {
						this.onConnected();
					} catch (error) {
						reportError(error);
					}
				}
			} while (this.renderAgain);
		} finally {
			this.renderAgain = false;
		}
	}

	disconnectedCallback() {
		const slots = this.shadowRoot?.querySelectorAll('slot');
		if (slots && slots.length) {
			slots.forEach((slotEl) => slotEl.removeEventListener('slotchange', this.onSlotChange));
		}
		this.connected = false;
		this.setUp = false;
		this.renderAgain = false;
		this.onDisconnected();
	}

	attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null) {
		if (!this.connected || oldValue === newValue) {
			return;
		}
		const bindings = attributeBindingsOf(this.constructor[Symbol.metadata]);
		if (bindings.some(({ attributeName }) => name === attributeName)) {
			// The getters read the new value, so rendering again is enough.
			this.update();
		} else {
			this.onAttributeChanged(name, oldValue, newValue);
		}
	}

	protected bindElements() {
		const bindings = (this.constructor[Symbol.metadata]?.elementBindings as ElementBinding[] | undefined) ?? [];

		bindings.forEach((binding) => {
			Reflect.set(this, binding.propertyKey, this.contentRoot.querySelector(binding.selector));
		});
	}

	protected abstract render(): void;

	protected emitEvent(...args: EventArgs<Events>): void;
	protected emitEvent(eventName: string, detail?: unknown) {
		this.dispatchEvent(new CustomEvent(eventName, { detail, bubbles: true, composed: true }));
	}

	protected onConnected(): void {
		// To be optionally implemented by subclasses
	}

	protected onDisconnected(): void {
		// To be optionally implemented by subclasses
	}

	protected onSlotChange = () => {
		// To be optionally implemented by subclasses
	};

	protected onAttributeChanged(_name: string, _oldValue: string | null, _newValue: string | null) {
		// To be optionally implemented by subclasses
	}
}
