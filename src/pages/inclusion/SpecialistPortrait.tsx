import "./specialist-portrait.css";

export type SpecialistPortraitImage = {
  src: string;
  alt: string;
  width: number;
  height: number;
};

type SpecialistPortraitProps = {
  image: SpecialistPortraitImage;
  /** Which way the framed photo leans; sibling pages lean opposite ways. */
  tilt: "left" | "right";
  /** Page-owned placement, such as a grid position. */
  className?: string;
};

export default function SpecialistPortrait({ image, tilt, className }: SpecialistPortraitProps) {
  const portraitClassName = [
    "site-portrait site-portrait--compact",
    "specialist-portrait",
    `specialist-portrait--tilt-${tilt}`,
    className,
  ].filter(Boolean).join(" ");

  return (
    <figure className={portraitClassName}>
      <div className="site-portrait__frame">
        <img src={image.src} alt={image.alt} width={image.width} height={image.height} decoding="async" />
      </div>
    </figure>
  );
}
