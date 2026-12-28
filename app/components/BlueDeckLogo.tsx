import Image from "next/image";

type BlueDeckMarkProps = {
  className?: string;
  imageClassName?: string;
  priority?: boolean;
};

export function BlueDeckMark({
  className = "",
  imageClassName = "",
  priority = false,
}: BlueDeckMarkProps) {
  return (
    <span
      className={`inline-flex items-center justify-center overflow-hidden bg-transparent ${className}`}
    >
      <Image
        src="/bluedeck-logo-mark.png"
        alt="BlueDeck"
        width={1024}
        height={1024}
        preload={priority}
        className={`h-full w-full object-contain ${imageClassName}`}
      />
    </span>
  );
}
