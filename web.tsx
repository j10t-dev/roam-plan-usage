import { defineFacet, Translations } from "@earendil-works/pi-roam/v1";
import { CodingRailSections } from "@earendil-works/pi-roam/v1/web/coding";
import { UsageAtFoot } from "./foot-place.tsx";
import { messages } from "./messages.ts";
import { planUsagePlugin } from "./plugin.ts";

export default defineFacet((_host, self) => {
	self.contribute(Translations, messages.translations);
	self.contribute(CodingRailSections, [
		{ slot: "body", part: planUsagePlugin.id("line"), order: 100, component: UsageAtFoot },
	]);
});
