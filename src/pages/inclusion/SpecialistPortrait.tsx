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

// Framed portrait for the specialist pages, in the site's portrait materials.
export default function SpecialistPortrait({ image, tilt, className }: SpecialistPortraitProps) {
  const portraitClassName = ["specialist-portrait", `specialist-portrait--tilt-${tilt}`, className]
    .filter(Boolean)
    .join(" ");

  return (
    <figure className={portraitClassName}>
      <div className="specialist-portrait__frame">
        <img src={image.src} alt={image.alt} width={image.width} height={image.height} decoding="async" />
      </div>
    </figure>
  );
}
