import React from 'react';
import { Plus } from 'lucide-react';
import { cn } from '../lib/utils';

type AppLogoProps = {
  className?: string;
  iconClassName?: string;
  size?: 'sm' | 'md' | 'lg';
};

const sizeClasses = {
  sm: 'w-8 h-8 rounded-lg',
  md: 'w-12 h-12 rounded-2xl',
  lg: 'w-16 h-16 rounded-[1.35rem]',
};

const iconSizes = {
  sm: 18,
  md: 26,
  lg: 34,
};

export default function AppLogo({ className, iconClassName, size = 'md' }: AppLogoProps) {
  return (
    <div
      className={cn(
        'relative overflow-hidden bg-gradient-to-br from-brand-500 via-brand-600 to-brand-800 text-white shadow-lg shadow-brand-200 flex items-center justify-center shrink-0',
        sizeClasses[size],
        className,
      )}
    >
      <div className="absolute inset-0 bg-white/10 rounded-full -translate-x-1/2 -translate-y-1/2" />
      <div className="absolute -right-3 -bottom-3 w-8 h-8 rounded-full bg-white/10" />
      <Plus size={iconSizes[size]} strokeWidth={3.5} className={cn('relative z-10', iconClassName)} />
    </div>
  );
}
