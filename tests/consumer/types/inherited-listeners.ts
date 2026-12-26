import 'beautiful-ui-web-components/components/prompt-bar';

const bar = document.createElement('bui-prompt-bar');
bar.addEventListener('prompt-sent', function (event) {
	this.setSources([]);
	event.detail.text.toUpperCase();
	// @ts-expect-error The prompt text is a string.
	event.detail.text.toFixed();
});
bar.removeEventListener('model-selected', event => event.detail.key.toUpperCase());
bar.addEventListener('keydown', event => event.key, { once: true });
bar.removeEventListener('keydown', event => event.key, true);
bar.addEventListener('host-event', event => event.type);
bar.removeEventListener('host-event', { handleEvent: event => event.type });
