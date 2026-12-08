import type { SVGProps } from "react";

export interface IconProps extends SVGProps<SVGSVGElement> {
  size?: number;
}

function baseProps(size: number, rest: SVGProps<SVGSVGElement>): SVGProps<SVGSVGElement> {
  return {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: 1.75,
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": rest["aria-label"] ? undefined : true,
    ...rest,
  };
}

export function EyeIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <path d="M2 12s3.5-6 10-6 10 6 10 6-3.5 6-10 6-10-6-10-6Z" />
      <circle cx="12" cy="12" r="2.75" />
    </svg>
  );
}

export function PostureIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <circle cx="12" cy="4.5" r="2" />
      <path d="M12 8.5v7.5" />
      <path d="M8.5 11.5 12 9.5l3.5 2" />
      <path d="M9.5 21 12 16l2.5 5" />
    </svg>
  );
}

export function WaterIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <path d="M12 3.25C12 3.25 6 10.2 6 14.5a6 6 0 0 0 12 0c0-4.3-6-11.25-6-11.25Z" />
      <path d="M9.5 15.2a2.6 2.6 0 0 0 2.5 2.3" />
    </svg>
  );
}

export function BellIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <path d="M6.5 9.5a5.5 5.5 0 0 1 11 0c0 4.5 2 6 2 6H4.5s2-1.5 2-6Z" />
      <path d="M10 18.5a2 2 0 0 0 4 0" />
    </svg>
  );
}

export function StretchIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <circle cx="12" cy="4.5" r="1.8" />
      <path d="M6.5 7.5 12 9.5l5.5-2" />
      <path d="M12 9.5v5.5" />
      <path d="M8.5 21 12 15l3.5 6" />
    </svg>
  );
}

export function HeartIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <path d="M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 6.8a4.3 4.3 0 0 1 7.5 3C19.5 15.4 12 20 12 20Z" />
    </svg>
  );
}

export function ClockIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </svg>
  );
}

export function MoonIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <path d="M20 14.2A7.8 7.8 0 0 1 9.8 4a8 8 0 1 0 10.2 10.2Z" />
    </svg>
  );
}

export function ShieldIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <path d="M12 3.5 5 6.5v5.3c0 4.5 3 8.1 7 9.2 4-1.1 7-4.7 7-9.2V6.5l-7-3Z" />
    </svg>
  );
}

export function VolumeIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <path d="M11 5.5 6.5 9H3.5v6h3L11 18.5V5.5Z" />
      <path d="M15.2 9.2a4 4 0 0 1 0 5.6" />
      <path d="M17.8 6.8a7.4 7.4 0 0 1 0 10.4" />
    </svg>
  );
}

export function KeyboardIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <rect x="3" y="6" width="18" height="12" rx="2" />
      <path d="M7 10h.01M10.5 10h.01M14 10h.01M17 10h.01" />
      <path d="M7.5 14h9" />
    </svg>
  );
}

export function DownloadIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <path d="M12 4v11" />
      <path d="m7.5 11 4.5 4.5L16.5 11" />
      <path d="M4.5 19.5h15" />
    </svg>
  );
}

export function CalendarIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
      <path d="M8 3.2v3.6M16 3.2v3.6M3.5 9.5h17" />
    </svg>
  );
}

export function SlidersIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <path d="M4 6.5h16M4 12h16M4 17.5h16" />
      <circle cx="9" cy="6.5" r="2" fill="var(--surface)" />
      <circle cx="15" cy="12" r="2" fill="var(--surface)" />
      <circle cx="10.5" cy="17.5" r="2" fill="var(--surface)" />
    </svg>
  );
}

export function PlusIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <path d="M12 5v14M5 12h14" />
    </svg>
  );
}

export function TrashIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <path d="M4.5 7h15" />
      <path d="M9.5 4h5l.8 3H8.7l.8-3Z" />
      <path d="M7 7v12a1.5 1.5 0 0 0 1.5 1.5h7A1.5 1.5 0 0 0 17 19V7" />
    </svg>
  );
}

export function EditIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <path d="M14.5 4.5 19.5 9.5 8.5 20.5H3.5v-5l11-11Z" />
      <path d="m12.5 6.5 5 5" />
    </svg>
  );
}

export function PlayIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <path d="M7.5 5.5 18.5 12l-11 6.5V5.5Z" />
    </svg>
  );
}

export function PauseIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <path d="M8.5 5.5v13M15.5 5.5v13" />
    </svg>
  );
}

export function CheckIcon({ size = 18, ...rest }: IconProps) {
  return (
    <svg {...baseProps(size, rest)}>
      <path d="m5 12.5 4.5 4.5 9.5-9.5" />
    </svg>
  );
}

export const CUSTOM_ICON_OPTIONS = [
  { id: "bell", label: "Bell" },
  { id: "eye", label: "Eye" },
  { id: "posture", label: "Posture" },
  { id: "water", label: "Water" },
  { id: "stretch", label: "Stretch" },
  { id: "heart", label: "Heart" },
  { id: "clock", label: "Clock" },
  { id: "moon", label: "Rest" },
] as const;

export type CustomIconName = (typeof CUSTOM_ICON_OPTIONS)[number]["id"];

export function ReminderGlyph({
  icon,
  size = 18,
  className,
}: {
  icon?: string | null;
  size?: number;
  className?: string;
}) {
  switch (icon) {
    case "eye":
    case "blink":
      return <EyeIcon size={size} className={className} />;
    case "posture":
      return <PostureIcon size={size} className={className} />;
    case "water":
      return <WaterIcon size={size} className={className} />;
    case "stretch":
      return <StretchIcon size={size} className={className} />;
    case "heart":
      return <HeartIcon size={size} className={className} />;
    case "clock":
      return <ClockIcon size={size} className={className} />;
    case "moon":
      return <MoonIcon size={size} className={className} />;
    case "bell":
    default:
      return <BellIcon size={size} className={className} />;
  }
}
