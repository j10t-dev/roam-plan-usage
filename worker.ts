// What an agent hears of its plan, with each request: nothing until little of it is left.

import { contribute, defineFacet } from "@earendil-works/pi-roam/v1";
import { defineExtension } from "@earendil-works/pi-roam/v1/worker";
import { HarnessPlugins } from "@earendil-works/pi-roam/v1/worker/harness";
import { AgentPlans } from "./contract.ts";
import { planUsagePlugin } from "./plugin.ts";
import { warningFor } from "./warning.ts";

export default defineFacet((host) => {
	contribute(host, planUsagePlugin.id("agent"), (part) => {
		const plans = part.get(AgentPlans, {});
		part.contribute(HarnessPlugins, [
			defineExtension({
				name: planUsagePlugin.id("warning"),
				sections: [
					{
						key: "plan",
						render: ({ agent }) => {
							// Without the server's answer nothing is known, and the agent goes on.
							if (plans.state.value.kind !== "live" || agent.model === undefined) return undefined;
							return warningFor(plans.short.value, agent.model, Date.now());
						},
					},
				],
			}),
		]);
	});
});
