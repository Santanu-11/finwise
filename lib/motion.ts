import type { Transition } from "framer-motion";

/** For things that react to a click: quick, with a slight overshoot. */
export const snappy: Transition = { type: "spring", stiffness: 420, damping: 32 };
/** For amounts and shapes that change size: slower and calm. */
export const fluid: Transition = { type: "spring", stiffness: 90, damping: 20 };
