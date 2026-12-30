import type { ReactNode, SVGProps } from 'react';

export type IconName =
  | 'play'
  | 'pause'
  | 'step-back'
  | 'step-forward'
  | 'restart'
  | 'sun'
  | 'moon'
  | 'bolt'
  | 'abacus'
  | 'book'
  | 'chart'
  | 'check'
  | 'close'
  | 'arrow-right'
  | 'arrow-left'
  | 'eye'
  | 'eye-off'
  | 'sliders'
  | 'clock'
  | 'target'
  | 'spark'
  | 'trophy'
  | 'trash'
  | 'turtle'
  | 'flame'
  | 'layers'
  | 'hand'
  | 'chevron-right';

interface IconProps extends Omit<SVGProps<SVGSVGElement>, 'name'> {
  name: IconName;
  size?: number;
}

const paths: Record<IconName, ReactNode> = {
  play: <path d="M8 5.2v13.6a.8.8 0 0 0 1.2.7l10.6-6.8a.8.8 0 0 0 0-1.4L9.2 4.5A.8.8 0 0 0 8 5.2Z" fill="currentColor" stroke="none" />,
  pause: (
    <>
      <rect x="6.5" y="5" width="4" height="14" rx="1.1" fill="currentColor" stroke="none" />
      <rect x="13.5" y="5" width="4" height="14" rx="1.1" fill="currentColor" stroke="none" />
    </>
  ),
  'step-back': (
    <>
      <path d="M18 6.4v11.2a.7.7 0 0 1-1.1.6L9 12.6a.7.7 0 0 1 0-1.2l7.9-5.6a.7.7 0 0 1 1.1.6Z" fill="currentColor" stroke="none" />
      <rect x="5" y="5.4" width="2.2" height="13.2" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  'step-forward': (
    <>
      <path d="M6 6.4v11.2a.7.7 0 0 0 1.1.6l7.9-5.6a.7.7 0 0 0 0-1.2L7.1 5.8A.7.7 0 0 0 6 6.4Z" fill="currentColor" stroke="none" />
      <rect x="16.8" y="5.4" width="2.2" height="13.2" rx="1" fill="currentColor" stroke="none" />
    </>
  ),
  restart: (
    <>
      <path d="M4 12a8 8 0 1 0 2.4-5.7" />
      <path d="M4 4.5v4.2h4.2" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="3.6" />
      <path d="M12 2.8v2M12 19.2v2M2.8 12h2M19.2 12h2M5.5 5.5l1.4 1.4M17.1 17.1l1.4 1.4M18.5 5.5l-1.4 1.4M6.9 17.1l-1.4 1.4" />
    </>
  ),
  moon: <path d="M20 14.2A8.4 8.4 0 0 1 9.8 4 8.4 8.4 0 1 0 20 14.2Z" />,
  bolt: <path d="M13.2 2.8 5.4 13h5.5l-.9 8.2 8-10.4h-5.5l.7-8Z" />,
  abacus: (
    <>
      <rect x="3.5" y="4" width="17" height="16" rx="2.2" />
      <path d="M3.5 9.2h17M8.3 4v16M12 4v16M15.7 4v16" />
      <path d="M8.3 6.4h0M12 7.1h0M15.7 6.2h0" strokeWidth="2.6" strokeLinecap="round" />
      <path d="M8.3 12.2h0M12 14.2h0M15.7 11.4h0" strokeWidth="2.6" strokeLinecap="round" />
    </>
  ),
  book: (
    <>
      <path d="M4 5.4c2.8-.8 5.4-.6 8 1 2.6-1.6 5.2-1.8 8-1v13c-2.8-.8-5.4-.6-8 1-2.6-1.6-5.2-1.8-8-1v-13Z" />
      <path d="M12 6.4v13" />
    </>
  ),
  chart: (
    <>
      <path d="M4 20h16" />
      <path d="M6.5 16.5v-5M11 16.5V7.5M15.5 16.5v-7M20 16.5v-11" />
    </>
  ),
  check: <path d="m4.8 12.6 4.6 4.6L19.2 7.4" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
  'arrow-right': (
    <>
      <path d="M4.5 12h15" />
      <path d="m13.5 6 6 6-6 6" />
    </>
  ),
  'arrow-left': (
    <>
      <path d="M19.5 12h-15" />
      <path d="m10.5 6-6 6 6 6" />
    </>
  ),
  eye: (
    <>
      <path d="M2.6 12s3.4-6.4 9.4-6.4S21.4 12 21.4 12s-3.4 6.4-9.4 6.4S2.6 12 2.6 12Z" />
      <circle cx="12" cy="12" r="2.8" />
    </>
  ),
  'eye-off': (
    <>
      <path d="M3.5 3.5l17 17" />
      <path d="M10.6 6c.5-.1.9-.1 1.4-.1 6 0 9.4 6.1 9.4 6.1a17 17 0 0 1-2.8 3.6M6.4 7.4A16.6 16.6 0 0 0 2.6 12s3.4 6.1 9.4 6.1c1.6 0 3-.4 4.2-1" />
      <path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" />
    </>
  ),
  sliders: (
    <>
      <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
      <circle cx="15" cy="7" r="2.1" />
      <circle cx="9" cy="17" r="2.1" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="8.6" />
      <path d="M12 7.2V12l3.3 2" />
    </>
  ),
  target: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="4.6" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
    </>
  ),
  spark: (
    <>
      <path d="M12 3.2c.7 4.7 2.8 6.9 7.6 7.6-4.8.7-6.9 2.9-7.6 7.6-.7-4.7-2.8-6.9-7.6-7.6 4.8-.7 6.9-2.9 7.6-7.6Z" />
      <path d="M18.4 16.2c.3 1.8 1 2.6 2.8 2.9-1.8.3-2.5 1.1-2.8 2.9-.3-1.8-1-2.6-2.8-2.9 1.8-.3 2.5-1.1 2.8-2.9Z" />
    </>
  ),
  trophy: (
    <>
      <path d="M8 4.5h8v5.2a4 4 0 0 1-8 0V4.5Z" />
      <path d="M8 6H5.2v1.7A3.1 3.1 0 0 0 8.3 10.8M16 6h2.8v1.7a3.1 3.1 0 0 1-3.1 3.1M12 13.8v4.3M8.5 20h7M9.8 18.1h4.4" />
    </>
  ),
  trash: (
    <>
      <path d="M4.5 7h15M9.2 7V4.8h5.6V7M6.6 7l.8 12.2h9.2L17.4 7M10 10.5v5.2M14 10.5v5.2" />
    </>
  ),
  turtle: (
    <>
      <path d="M4.5 14.6c0-3.9 3.3-6.8 7.5-6.8s7.5 2.9 7.5 6.8v2.2h-15v-2.2Z" />
      <path d="M19.5 11.8c1.4 0 2.3.8 2.3 2s-.9 2-2.3 2M7.2 9.5 5.8 7.2M11 7.8V5.5M14.8 9.5l1.4-2.3M8 16.8v2M15 16.8v2" />
    </>
  ),
  flame: <path d="M12.4 2.8c.5 3.1 4.9 5.1 4.9 10.2a5.3 5.3 0 0 1-10.6 0c0-2.1.9-3.7 2-5 .2 1.4.9 2.2 1.8 2.6-.2-2.9.4-5.7 1.9-7.8Z" />,
  layers: (
    <>
      <path d="m12 3.5 8.6 4.6L12 12.7 3.4 8.1 12 3.5Z" />
      <path d="m3.8 12.3 8.2 4.4 8.2-4.4M3.8 16.2l8.2 4.4 8.2-4.4" />
    </>
  ),
  hand: (
    <>
      <path d="M8.2 12V5.7a1.6 1.6 0 0 1 3.2 0V11M11.4 10.4V4.6a1.6 1.6 0 0 1 3.2 0v5.8M14.6 10.8V6.3a1.6 1.6 0 0 1 3.2 0v6.2c0 4-2.4 7.4-6.2 7.4-2.8 0-4.4-1.3-6-3.8l-2-4a1.6 1.6 0 0 1 2.5-1.9l2.1 2" />
    </>
  ),
  'chevron-right': <path d="m9 5.5 6.5 6.5L9 18.5" />,
};

export function Icon({ name, size = 20, ...rest }: IconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      {paths[name]}
    </svg>
  );
}
