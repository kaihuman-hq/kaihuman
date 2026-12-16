import { type ClassValue, clsx } from 'clsx';
import { extendTailwindMerge } from 'tailwind-merge';

// The brand type scale (packages/config/tailwind-preset.js) adds `text-k-*` sizes.
// Unregistered, tailwind-merge reads them as text colours and drops them next to one.
const twMerge = extendTailwindMerge({
  extend: {
    classGroups: {
      'font-size': [
        {
          text: [
            'k-display',
            'k-title',
            'k-headline',
            'k-row',
            'k-body',
            'k-ui',
            'k-meta',
            'k-time',
            'k-chip',
            'k-kbd',
          ],
        },
      ],
    },
  },
});

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}
