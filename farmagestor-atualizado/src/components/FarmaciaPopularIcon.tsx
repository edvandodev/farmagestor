import { useId, type SVGProps } from 'react';

type FarmaciaPopularIconProps = SVGProps<SVGSVGElement> & {
  size?: number | string;
};

export default function FarmaciaPopularIcon({ size = 24, className, ...props }: FarmaciaPopularIconProps) {
  const id = useId().replace(/:/g, '');
  const maskId = `fpMask${id}`;

  return (
    <svg
      viewBox="0 0 512 512"
      width={size}
      height={size}
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <defs>
        <mask id={maskId} maskUnits="userSpaceOnUse" x="0" y="0" width="512" height="512">
          <rect width="512" height="512" fill="black" />
          <circle cx="256" cy="256" r="134" fill="white" />
          <rect x="134.5" y="235" width="247" height="40" fill="black" transform="rotate(-20.35 258 255)" />
        </mask>
      </defs>

      <g transform="translate(256 256) scale(1.08) translate(-256 -256)">
        <rect
          x="91"
          y="91"
          width="330"
          height="330"
          rx="58"
          transform="rotate(45 256 256)"
          stroke="currentColor"
          strokeWidth="24"
        />
        <circle cx="256" cy="256" r="134" fill="currentColor" mask={`url(#${maskId})`} />
      </g>
    </svg>
  );
}
