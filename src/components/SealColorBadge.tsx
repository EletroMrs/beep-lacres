import type { SealColor } from "@/types/domain";
export function SealColorBadge({ color }: { color?: SealColor }) {
  if (!color) return null;
  return (
    <span className="seal-color-badge">
      <i style={{ backgroundColor: color.hex }} />
      {color.name}
    </span>
  );
}
