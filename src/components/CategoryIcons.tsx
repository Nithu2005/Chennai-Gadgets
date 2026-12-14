import type { ProductCategory } from '@/types/product';

/**
 * Custom category silhouette icons matching the dark navy template look.
 */
export function CategoryIcon({
  category,
  className = 'w-9 h-9',
}: {
  category: ProductCategory;
  className?: string;
}) {
  switch (category) {
    case 'Watches':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="17" y="4" width="14" height="8" rx="2" fill="currentColor" />
          <rect x="17" y="36" width="14" height="8" rx="2" fill="currentColor" />
          <circle cx="24" cy="24" r="13" fill="currentColor" />
          <circle cx="24" cy="24" r="9.5" fill="#EEF4FF" />
          <path
            d="M24 18V24.2L28 26.5"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );
    case 'Smart Watches':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="17" y="4" width="14" height="7" rx="2" fill="currentColor" />
          <rect x="17" y="37" width="14" height="7" rx="2" fill="currentColor" />
          <rect x="12" y="10" width="24" height="28" rx="7" fill="currentColor" />
          <circle cx="24" cy="24" r="8.5" fill="#EEF4FF" />
          <rect x="35.5" y="21" width="2.5" height="6" rx="1" fill="currentColor" />
        </svg>
      );
    case 'Earbuds':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          {/* Left earbud */}
          <path
            d="M15 13C11.7 13 9 15.7 9 19C9 21.8 11 24.2 13.7 24.8V35.5C13.7 36.9 14.8 38 16.2 38C17.6 38 18.7 36.9 18.7 35.5V16.7C18.7 14.7 17 13 15 13Z"
            fill="currentColor"
          />
          <circle cx="13.5" cy="19" r="2" fill="#EEF4FF" />
          {/* Right earbud */}
          <path
            d="M33 13C36.3 13 39 15.7 39 19C39 21.8 37 24.2 34.3 24.8V35.5C34.3 36.9 33.2 38 31.8 38C30.4 38 29.3 36.9 29.3 35.5V16.7C29.3 14.7 31 13 33 13Z"
            fill="currentColor"
          />
          <circle cx="34.5" cy="19" r="2" fill="#EEF4FF" />
        </svg>
      );
    case 'Headphones':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <path
            d="M11 26V24C11 16.82 16.82 11 24 11C31.18 11 37 16.82 37 24V26"
            stroke="currentColor"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <rect x="7" y="23" width="7" height="14" rx="3.5" fill="currentColor" />
          <rect x="34" y="23" width="7" height="14" rx="3.5" fill="currentColor" />
        </svg>
      );
    case 'Accessories':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <rect x="17" y="6" width="3.5" height="9" rx="1.5" fill="currentColor" />
          <rect x="27.5" y="6" width="3.5" height="9" rx="1.5" fill="currentColor" />
          <path
            d="M13 14H35V24C35 28.97 30.97 33 26 33H22C17.03 33 13 28.97 13 24V14Z"
            fill="currentColor"
          />
          <rect x="22" y="33" width="4" height="9" rx="2" fill="currentColor" />
        </svg>
      );
    case 'Home Gadgets':
      return (
        <svg viewBox="0 0 48 48" className={className} fill="none" aria-hidden="true">
          <path
            d="M7 23L24 9L41 23H37V38C37 39.1 36.1 40 35 40H28V29H20V40H13C11.9 40 11 39.1 11 38V23H7Z"
            fill="currentColor"
          />
        </svg>
      );
  }
}
