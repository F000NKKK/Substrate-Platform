import { createIcon } from "../Icon";

/** A source hierarchy — one parent and two related declarations. */
export const IconHierarchy = createIcon(
  <>
    <rect x="9" y="2.5" width="6" height="5" rx="1" />
    <rect x="2.5" y="16.5" width="6" height="5" rx="1" />
    <rect x="15.5" y="16.5" width="6" height="5" rx="1" />
    <path d="M12 7.5v5M5.5 16.5v-4h13v4" />
  </>
);
