// Changes from the vendored revision are listed in PROVENANCE.md.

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
 * Registers the class under `name`.
 *
 * Registering the same class twice does nothing. When `name` is already taken
 * by a different class, for example by a second copy of this package on the
 * page, the first class stays registered and the conflict is reported with
 * `console.error` instead of throwing.
 */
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
			// A write after the upgrade wins over a value assigned before definition.
			earlyProperties.get(this)?.delete(name as string);
			if (newValue === null || newValue === undefined || (type === AttributeType.Boolean && !newValue)) {
				if (this.hasAttribute(attributeName)) {
					this.removeAttribute(attributeName);
				} else if (this instanceof BaseComponentElement) {
					// Removing an absent attribute sends no attributeChangedCallback, but
					// the write may still have to retry an unfinished setup.
					this[unchangedBoundWrite]();
				}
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

interface EarlyProperty {
	value: unknown;
	attributeName: string;
	/** The bound attribute's value when the element upgraded. */
	attributeAtUpgrade: string | null;
}

/**
 * Values assigned to bound accessors before definition, per element and
 * property, waiting to be replayed once the element is fully constructed.
 */
const earlyProperties = new WeakMap<HTMLElement, Map<string, EarlyProperty>>();

/**
 * Names the base class's handler for a bound write that leaves its attribute
 * unchanged. Not exported, so it stays out of the public API.
 */
const unchangedBoundWrite = Symbol('unchangedBoundWrite');

/** The most renders in a row that bound attribute writes from `render()` may cause. */
const maxRenderPasses = 10;

function attributeBindingsOf(metadata: DecoratorMetadata | null | undefined): AttributeBinding[] {
	return (metadata?.attributeBindings as AttributeBinding[] | undefined) ?? [];
}

/**
 * Base class for the library's custom elements.
 *
 * Load order:
 * - Attributes work before the element is defined.
 * - A property assigned to a bound attribute accessor before definition is
 *   applied after the element upgrades: when it connects, or in the microtask
 *   after its constructor for an explicit `customElements.upgrade()`, whichever
 *   comes first. A write after the upgrade, to the property or its attribute,
 *   replaces the early value. Nothing renders until every early value is
 *   applied. A setter that rejects an early value by throwing does not stop the
 *   others, and the next valid bound write renders and sets the element up.
 * - Methods, including setters for structured data, exist only once the
 *   instance has upgraded. `customElements.whenDefined(tag)` resolves when the
 *   tag is defined, which upgrades instances in the document. An instance
 *   created earlier and not in the document upgrades only when it is connected
 *   or passed to `customElements.upgrade()`. Do one of those before calling its
 *   methods.
 *
 * Rendering: `render()` runs once the element connects and again for each
 * change to a bound attribute while connected. A bound attribute written during
 * `render()` schedules one more render after the current one returns instead of
 * re-entering it, and so does a connection that happens during a render, such
 * as a host moving the element. A disconnection cancels a requested render, so
 * no render starts on a detached element. `onConnected()` runs once per
 * connection, also when a host moves or removes the element in response to a
 * replayed early property, after
 * the first render that succeeds, so when that render throws, for example for a
 * missing required attribute, the next bound attribute write retries it, even
 * one that leaves the value unchanged or removes an attribute that is already
 * absent. If a render throws after something
 * during it asked for another pass, such as a host moving the element and
 * supplying data, the error is reported with `reportError()` and the next pass
 * runs. A connection callback delivered after the element was removed again
 * starts nothing.
 * `onDisconnected()` runs on every disconnection, also when `onConnected()` did
 * not, because `render()` may already have started work.
 *
 * Inheritance: a subclass's bindings add to its parent's without changing
 * them. Binding an inherited accessor to another attribute replaces the
 * parent's binding for that subclass.
 */
export abstract class BaseComponentElement extends HTMLElement {
	static get observedAttributes() {
		return attributeBindingsOf(this[Symbol.metadata]).map(({ attributeName }) => attributeName);
	}

	protected contentRoot: ShadowRoot; // ShadowRoot - no matter if mode is open or closed

	private connected: boolean = false;

	/** Whether `onConnected()` ran for the current connection. */
	private setUp: boolean = false;

	private rendering: boolean = false;

	private renderRequested: boolean = false;

	/** Whether early properties are being replayed. Renders wait until it ends. */
	private replaying: boolean = false;

	/**
	 * Connected by its callbacks and in the document. A connection callback can
	 * be delivered after the element was already removed again, so both count.
	 */
	private get attached(): boolean {
		return this.connected && this.isConnected;
	}

	constructor(template: string, style: string) {
		super();

		const styleElement = document.createElement('style');
		const templateElement = document.createElement('template');
		styleElement.textContent = style;
		templateElement.innerHTML = template;

		this.contentRoot = this.attachShadow({ mode: 'open' });
		this.contentRoot.append(styleElement, templateElement.content.cloneNode(true));

		this.captureEarlyProperties();
	}

	/**
	 * A property assigned before definition is an own property of the element,
	 * which hides the bound accessor on the prototype. Remove it now and keep its
	 * value. Subclass fields do not exist yet, so the value is assigned through the
	 * accessor later, by `replayEarlyProperties()`.
	 */
	private captureEarlyProperties() {
		const values = new Map<string, EarlyProperty>();
		for (const { propertyKey, attributeName } of attributeBindingsOf(this.constructor[Symbol.metadata])) {
			if (Object.hasOwn(this, propertyKey)) {
				values.set(propertyKey, {
					value: Reflect.get(this, propertyKey),
					attributeName,
					attributeAtUpgrade: this.getAttribute(attributeName),
				});
				Reflect.deleteProperty(this, propertyKey);
			}
		}
		if (values.size) {
			earlyProperties.set(this, values);
			queueMicrotask(() => {
				// A replayed setter may have led the host to connect the element.
				if (this.replayEarlyProperties() && this.attached) {
					this.update();
				}
			});
		}
	}

	/**
	 * Assigns captured early values through their accessors, once. Each entry is
	 * removed just before its setter runs, so a write that setter makes to
	 * another property or attribute still cancels that property's entry.
	 *
	 * Renders wait until every value is applied, so none shows a partial state.
	 * A setter that throws does not stop the others. The first error is thrown
	 * once all have run. Returns whether there was anything to replay.
	 */
	private replayEarlyProperties(): boolean {
		const values = earlyProperties.get(this);
		if (!values || this.replaying) {
			return false;
		}
		const errors: unknown[] = [];
		this.replaying = true;
		try {
			for (const propertyKey of [...values.keys()]) {
				const entry = values.get(propertyKey);
				if (entry) {
					values.delete(propertyKey);
					try {
						Reflect.set(this, propertyKey, entry.value);
					} catch (error) {
						errors.push(error);
					}
				}
			}
		} finally {
			earlyProperties.delete(this);
			this.replaying = false;
			// The caller renders next if the element is connected.
			this.renderRequested = false;
		}
		if (errors.length) {
			throw errors[0];
		}
		return true;
	}

	/**
	 * A bound attribute changed. Drop its pending early value unless this is the
	 * notification the upgrade itself sends for an attribute already present,
	 * which arrives with no old value and the value seen at upgrade.
	 */
	private cancelEarlyProperty(attributeName: string, oldValue: string | null, newValue: string | null) {
		const values = earlyProperties.get(this);
		values?.forEach((entry, propertyKey) => {
			const isUpgradeNotice = oldValue === null && newValue === entry.attributeAtUpgrade;
			if (entry.attributeName === attributeName && !isUpgradeNotice) {
				values.delete(propertyKey);
			}
		});
	}

	connectedCallback() {
		// Delivered late, after the element was removed again: start nothing. The
		// queued disconnectedCallback still follows.
		if (!this.isConnected) {
			return;
		}
		this.bindElements();

		const slots = this.shadowRoot?.querySelectorAll('slot');
		if (slots && slots.length) {
			slots.forEach((slotEl) => slotEl.addEventListener('slotchange', this.onSlotChange));
		}

		// Record the attachment first, so it holds even if a replayed setter throws
		// and a later bound write can still finish setting up.
		this.connected = true;
		this.setUp = false;
		if (this.replaying) {
			// Connected again by a replayed setter, for example moved by the host.
			// The connectedCallback running the replay finishes setting up.
			return;
		}
		this.replayEarlyProperties();
		// A replayed setter may have removed the element. A move left it connected
		// and set to be set up once, here.
		if (this.attached) {
			this.update();
		}
	}

	/**
	 * Renders, then runs `onConnected()` if this connection has not run it yet.
	 * During an active render it only asks for another pass. The active call
	 * finishes the work, for the connection current when its render returns.
	 */
	private update() {
		if (this.rendering || this.replaying) {
			this.renderRequested = true;
			return;
		}
		this.renderNow();
		if (this.attached && !this.setUp) {
			this.setUp = true;
			this.onConnected();
		}
	}

	/**
	 * Runs `render()` until no bound attribute write or connection during it asks
	 * for another pass. Never re-enters `render()`.
	 *
	 * When a pass throws but something during it asked for another pass, such as
	 * a host moving the element and supplying data, the error is reported with
	 * `reportError()` and the next pass runs. The pass limit still applies, so a
	 * pass that keeps failing and asking again stops. Otherwise the error is
	 * thrown.
	 */
	private renderNow() {
		this.rendering = true;
		try {
			let passes = 0;
			do {
				if (passes === maxRenderPasses) {
					throw new Error(
						`<${this.localName}> kept changing its bound attributes while rendering. Stopped after ${maxRenderPasses} renders.`
					);
				}
				passes++;
				this.renderRequested = false;
				try {
					this.render();
				} catch (error) {
					if (!(this.renderRequested && this.attached)) {
						throw error;
					}
					reportError(error);
				}
			// A disconnection clears the request. A reconnection makes a new one.
			} while (this.renderRequested && this.attached);
		} finally {
			this.rendering = false;
			this.renderRequested = false;
		}
	}

	disconnectedCallback() {
		const slots = this.shadowRoot?.querySelectorAll('slot');
		if (slots && slots.length) {
			slots.forEach((slotEl) => slotEl.removeEventListener('slotchange', this.onSlotChange));
		}
		// Changes while detached do not render. connectedCallback renders the latest state.
		this.connected = false;
		this.setUp = false;
		this.renderRequested = false;
		this.onDisconnected();
	}

	attributeChangedCallback(name: string, oldValue: string | null, newValue: string | null) {
		const bindings = attributeBindingsOf(this.constructor[Symbol.metadata]);
		const binding = bindings.find(({ attributeName }) => name === attributeName);
		if (binding) {
			this.cancelEarlyProperty(name, oldValue, newValue);
		}

		if (!this.attached) {
			return;
		}
		if (!binding) {
			if (oldValue !== newValue) {
				this.onAttributeChanged(name, oldValue, newValue);
			}
			return;
		}
		// The getters read the new value, so rendering again is enough.
		if (oldValue !== newValue) {
			this.update();
		} else {
			this[unchangedBoundWrite]();
		}
	}

	/**
	 * A bound write left its attribute unchanged. It still retries a connection
	 * whose setup has not finished, for example after a first render threw. After
	 * setup, and during a render or replay, it does nothing.
	 */
	[unchangedBoundWrite]() {
		if (this.attached && !this.setUp && !this.rendering && !this.replaying) {
			this.update();
		}
	}

	protected bindElements() {
		const bindings = (this.constructor[Symbol.metadata]?.elementBindings as ElementBinding[] | undefined) ?? [];

		bindings.forEach((binding) => {
			Reflect.set(this, binding.propertyKey, this.contentRoot.querySelector(binding.selector));
		});
	}

	protected abstract render(): void;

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
