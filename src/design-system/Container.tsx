import type { ReactNode } from "react";

type ContainerProps = {
  children: ReactNode;
  className?: string;
};

/**
 * @item Container
 * @api <Container />
 * @hooks --container-width
 * @owns .container, --container-gutter
 *
 * Centres its children up to 1180px wide, leaving at least 20px each side, or 14px at 700px and below. Use it
 * inside a full-width section so content lines up with the header and footer.
 *
 * `className` can add a grid, spacing or a narrower measure; consumers own landmarks, headings and interaction.
 * A parent background may read `--container-width` to align with the content edges. Leave the gutter
 * calculation alone.
 */
export default function Container({ children, className = "" }: ContainerProps) {
  return <div className={`container ${className}`.trim()}>{children}</div>;
}
