import { createIcon } from "../Icon";

/** Merge a referenced value back into its use. */
export const IconInline = createIcon(
  <>
    <rect x="8" y="4" width="13" height="16" rx="1.5" />
    <path d="M11 8h7M14 12h4M11 16h7M2 12h10m-3-3 3 3-3 3" />
  </>
);
