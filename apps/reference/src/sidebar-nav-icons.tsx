// Free substitutes for the twelve icons upstream's SidebarNav imports from a
// paid package, which is never installed. patches/sidebar-nav-icons.patch
// points SidebarNav's imports here. Each export has the name and the props
// SidebarNav uses, `size` and `className`, and draws an Iconoir icon (MIT),
// unchanged, at that size. Decision 0015 lists each substitution.

import {
	Check,
	Edit,
	Home,
	IceCream,
	LogOut,
	NavArrowDown,
	Plus,
	Search,
	Settings,
	SidebarCollapse,
	UserPlus,
	Xmark,
} from 'iconoir-react';
import { type ComponentType, type SVGProps } from 'react';

interface IconProps {
	size?: number;
	className?: string;
}

function substitute(Icon: ComponentType<SVGProps<SVGSVGElement>>) {
	return function Substitute({ size, className }: IconProps) {
		return <Icon width={size} height={size} className={className} />;
	};
}

export const IconArrowBoxLeft = substitute(LogOut);
export const IconCheckmark1Small = substitute(Check);
export const IconChevronDownSmall = substitute(NavArrowDown);
export const IconCrossSmall = substitute(Xmark);
export const IconEditBig = substitute(Edit);
export const IconHome = substitute(Home);
export const IconMagnifyingGlass = substitute(Search);
export const IconPlusMedium = substitute(Plus);
export const IconPopsicle2 = substitute(IceCream);
export const IconSettingsGear1 = substitute(Settings);
export const IconSidebarLeftArrow = substitute(SidebarCollapse);
export const IconUserAdd = substitute(UserPlus);
