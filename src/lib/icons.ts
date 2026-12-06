import type { Component } from 'svelte';
import {
	AlarmClock,
	BookOpen,
	Bot,
	Calendar,
	Camera,
	Car,
	ChartLine,
	ChefHat,
	CloudSun,
	Code,
	Cpu,
	Database,
	Film,
	Gamepad2,
	Globe,
	Headphones,
	House,
	Image,
	LayoutGrid,
	Lightbulb,
	Mail,
	MessageSquare,
	Music,
	Printer,
	Radio,
	Router,
	Server,
	Shield,
	ShoppingCart,
	Sprout,
	Thermometer,
	Timer,
	Tv,
	Wrench,
	Zap
} from '@lucide/svelte';

/** Icons an app can have in the dock. The key is stored in the database. */
export const ICONS = {
	globe: { label: 'Website', icon: Globe },
	house: { label: 'Home', icon: House },
	music: { label: 'Music', icon: Music },
	headphones: { label: 'Audio', icon: Headphones },
	radio: { label: 'Radio', icon: Radio },
	tv: { label: 'TV', icon: Tv },
	film: { label: 'Movies', icon: Film },
	image: { label: 'Photos', icon: Image },
	camera: { label: 'Camera', icon: Camera },
	cpu: { label: 'Devices', icon: Cpu },
	lightbulb: { label: 'Lights', icon: Lightbulb },
	thermometer: { label: 'Climate', icon: Thermometer },
	weather: { label: 'Weather', icon: CloudSun },
	zap: { label: 'Energy', icon: Zap },
	sprout: { label: 'Plants', icon: Sprout },
	chart: { label: 'Charts', icon: ChartLine },
	database: { label: 'Data', icon: Database },
	server: { label: 'Server', icon: Server },
	router: { label: 'Network', icon: Router },
	shield: { label: 'Security', icon: Shield },
	printer: { label: 'Printer', icon: Printer },
	calendar: { label: 'Calendar', icon: Calendar },
	timer: { label: 'Timer', icon: Timer },
	alarm: { label: 'Alarm', icon: AlarmClock },
	mail: { label: 'Mail', icon: Mail },
	chat: { label: 'Chat', icon: MessageSquare },
	bot: { label: 'Assistant', icon: Bot },
	chef: { label: 'Recipes', icon: ChefHat },
	cart: { label: 'Shopping', icon: ShoppingCart },
	book: { label: 'Books', icon: BookOpen },
	game: { label: 'Games', icon: Gamepad2 },
	car: { label: 'Car', icon: Car },
	code: { label: 'Code', icon: Code },
	wrench: { label: 'Tools', icon: Wrench },
	grid: { label: 'Apps', icon: LayoutGrid }
} satisfies Record<string, { label: string; icon: Component }>;

export type IconKey = keyof typeof ICONS;

export const ICON_KEYS = Object.keys(ICONS) as [IconKey, ...IconKey[]];

export function iconFor(key: string): Component {
	return (ICONS as Record<string, { icon: Component }>)[key]?.icon ?? Globe;
}
