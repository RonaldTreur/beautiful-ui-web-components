// Compiled by tests/tooling/declarations.spec.ts against the declarations of
// the package installed in tests/consumer/node_modules/, as a consumer that
// imports the package would. It is never run. Each line must compile without a
// cast; each @ts-expect-error line must not, which proves the detail types are
// not `any`.

import 'beautiful-ui-web-components/components/sidebar-nav';
import type {
	BuiSidebarNav,
	SidebarNavItem,
	SidebarNavLabels,
	SidebarNavMenuItem,
	SidebarNavRecent,
	SidebarNavWorkspace,
} from 'beautiful-ui-web-components/components/sidebar-nav';

const workspace: SidebarNavWorkspace = { name: 'Example workspace', monogram: 'E' };
const menu: SidebarNavMenuItem[] = [
	{ key: 'settings', label: 'Settings' },
	{ key: 'sign-out', label: 'Sign out', separatorBefore: true },
];
const items: SidebarNavItem[] = [
	{ key: 'home', label: 'Home' },
	{ key: 'invite', label: 'Invite users', count: '3/10' },
];
const recents: SidebarNavRecent[] = [
	{ id: 'one', label: 'First chat' },
	{ id: 'two', label: 'Second chat', prompt: 'Summarize the second chat.' },
];
const labels: Partial<SidebarNavLabels> = { footer: 'Upgrade', newChat: 'New chat', searchPlaceholder: 'Search chats' };

const sidebar = document.querySelector('bui-sidebar-nav');
if (sidebar) {
	sidebar.setWorkspace(workspace);
	sidebar.setWorkspaceMenu(menu);
	sidebar.setNavItems(items);
	sidebar.setRecents(recents);
	sidebar.setLabels(labels);
	sidebar.activeNav = 'home';
	sidebar.activeRecent = 'one';
	sidebar.collapsed = true;
	sidebar.fill = true;

	sidebar.addEventListener('nav-selected', (event) => {
		const key: string = event.detail.key;
		// @ts-expect-error nav-selected has no id.
		console.log(key, event.detail.id);
	});
	sidebar.addEventListener('workspace-menu-selected', (event) => {
		const key: string = event.detail.key;
		// @ts-expect-error workspace-menu-selected has no label.
		console.log(key, event.detail.label);
	});
	sidebar.addEventListener('recent-selected', (event) => {
		const id: string = event.detail.id;
		const label: string = event.detail.label;
		const prompt: string | undefined = event.detail.prompt;
		// @ts-expect-error a prompt may be undefined.
		const always: string = event.detail.prompt;
		console.log(id, label, prompt, always);
	});
	sidebar.addEventListener('collapsed-changed', (event) => {
		const collapsed: boolean = event.detail.collapsed;
		// @ts-expect-error collapsed-changed has no key.
		console.log(collapsed, event.detail.key);
	});
	const onNewChat = (event: CustomEvent<null>): void => {
		console.log(event.detail);
	};
	sidebar.addEventListener('new-chat-requested', onNewChat);
	sidebar.removeEventListener('new-chat-requested', onNewChat);
	sidebar.addEventListener('footer-action', (event) => {
		// @ts-expect-error footer-action has no detail.
		console.log(event.detail.key);
	});

	// Native events keep their own types.
	sidebar.addEventListener('keydown', (event) => console.log(event.key));
}

const created: BuiSidebarNav = document.createElement('bui-sidebar-nav');
// @ts-expect-error a workspace has a monogram.
created.setWorkspace({ name: 'Example workspace' });
// @ts-expect-error a menu item's key is a string.
created.setWorkspaceMenu([{ key: 1, label: 'Settings' }]);
// @ts-expect-error a count is a string.
created.setNavItems([{ key: 'home', label: 'Home', count: 3 }]);
// @ts-expect-error a recent is identified by its id.
created.setRecents([{ label: 'First chat' }]);
// @ts-expect-error there is no label of this name.
created.setLabels({ heading: 'Chats' });
// @ts-expect-error collapsed is a boolean.
created.collapsed = 'yes';
