import React from 'react';
import { cn } from '../lib/utils';

type AppLogoProps = {
  className?: string;
  iconClassName?: string;
  size?: 'sm' | 'md' | 'lg';
};

const sizeClasses = {
  sm: 'w-8 h-8 rounded-xl',
  md: 'w-12 h-12 rounded-2xl',
  lg: 'w-16 h-16 rounded-[1.35rem]',
};

export default function AppLogo({ className, iconClassName, size = 'md' }: AppLogoProps) {
  return (
    <div
      className={cn(
        'relative overflow-hidden bg-white text-brand-700 shadow-lg shadow-brand-200/70 ring-1 ring-brand-100 flex items-center justify-center shrink-0',
        sizeClasses[size],
        className,
      )}
    >
      <div className="absolute inset-0 bg-gradient-to-br from-brand-50 via-white to-green-50" />
      <svg
        viewBox="0 0 40 40"
        aria-hidden="true"
        className={cn('relative z-10 h-3/4 w-3/4', iconClassName)}
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <rect x="6" y="6" width="28" height="28" rx="9" fill="currentColor" fillOpacity="0.08" />
        <path d="M20 10v20M10 20h20" stroke="currentColor" strokeWidth="4.2" strokeLinecap="round" />
        <path d="M27.5 12.5l-15 15" stroke="#22C55E" strokeWidth="3.2" strokeLinecap="round" opacity="0.95" />
      </svg>
    </div>
  );
}
