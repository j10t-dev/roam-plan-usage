// Puts the line at the foot of the Coding sidebar, above the row with the Pi mark. A sidebar section scrolls with the
// rows, and to replace the foot means drawing all of Roam's own again. So the section draws the line into an element of
// its own right after the rows' scroller, found by Roam's `data-coding-rail-scroll`: run the tests after a Roam update.

import { useHeld, useMe } from "@earendil-works/pi-roam/v1/web";
import { useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { PlanUsage } from "./contract.ts";
import styles from "./usage-line.module.css";
import { UsageLine } from "./usage-line.tsx";

const ALL = {};
const READINGS = ["readings"] as const;

/** The sidebar section: nothing among the rows, the line below them. Owners only, as the server admits nobody else. */
export function UsageAtFoot() {
	const me = useMe();
	const owner = me?.kind === "person" && me.owner;
	const hold = useHeld(PlanUsage, owner ? ALL : undefined, READINGS);
	const inRows = useRef<HTMLSpanElement>(null);
	const [place, setPlace] = useState<HTMLElement>();
	useLayoutEffect(() => {
		const rows = inRows.current?.closest("[data-coding-rail-scroll]");
		if (rows === null || rows === undefined) return;
		const made = document.createElement("div");
		made.className = styles.host;
		rows.after(made);
		setPlace(made);
		return () => made.remove();
	}, []);
	return (
		<span hidden ref={inRows}>
			{place === undefined || hold.kind !== "ready"
				? null
				: createPortal(<UsageLine readings={hold.held.data.readings} />, place)}
		</span>
	);
}
