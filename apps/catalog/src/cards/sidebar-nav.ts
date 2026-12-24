import type { ComponentCard } from '../gallery/cards.ts';

export const card: ComponentCard = {
	title: 'SidebarNav',
	summary: 'A collapsible sidebar with a workspace menu, navigation and recent chats.',
	async preview(stage) {
		const [{ navItems, sidebarNavDatasetNames, sidebarNavDatasets, workspace, workspaceMenu }, { icon }] = await Promise.all([
			import('../../../../tests/components/sidebar-nav/dataset.ts'),
			import('../sidebar-nav-icons.ts'),
			import('beautiful-ui-web-components/components/sidebar-nav'),
		]);
		const { recents, footer } = sidebarNavDatasets[sidebarNavDatasetNames[0]];
		const element = document.createElement('bui-sidebar-nav');
		element.setWorkspace(workspace);
		element.setNavItems(navItems);
		element.setWorkspaceMenu(workspaceMenu);
		element.append(
			icon('iceCream', 'workspace-icon'),
			icon('home', 'icon-home'),
			icon('userPlus', 'icon-invite'),
			icon('plus', 'icon-new-workspace'),
			icon('settings', 'icon-workspace-settings'),
			icon('userPlus', 'icon-invite-team'),
			icon('logOut', 'icon-sign-out'),
		);
		element.setRecents(recents);
		element.setLabels({ footer });
		stage.append(element);
	},
};
