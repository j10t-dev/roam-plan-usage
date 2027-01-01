import { planUsagePlugin } from "./plugin.ts";

/** The plugin's texts people read, by key. */
export const messages = planUsagePlugin.messages({
	en: {
		title: "Plan usage",
		claude: "Claude",
		chatgpt: "ChatGPT",
		google: "Google Antigravity",
		percent: (used: number) => `${used}%`,
		unknown: "–",
		notKnown: "Not known",
		hours: (hours: number) => `${hours} hours`,
		week: "Week",
		days: (days: number) => `${days} days`,
		ofModels: (window: string, models: string) => `${models}, ${window.toLowerCase()}`,
		resets: (time: string) => `resets ${time}`,
		readAgo: (age: string) => `read ${age} ago`,
		minutes: (count: number) => `${count}m`,
		hoursShort: (count: number) => `${count}h`,
		daysShort: (count: number) => `${count}d`,
	},
});
