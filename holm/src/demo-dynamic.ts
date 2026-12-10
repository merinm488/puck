import type { ComponentType } from "react";

// The demo's icon component is the only consumer. Use the small, static icon set
// rather than bundling Next.js or Lucide's catalog of dynamic imports.
export default function dynamic<P>(icon: ComponentType<P>) {
  return icon;
}
