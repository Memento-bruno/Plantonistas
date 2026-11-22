import React from 'react';

// Logo: folhinha verde.
export default function Logo({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <path d="M27 5C16.5 4.2 9 9.5 9.3 19c0 1.3.2 2.4.6 3.4C16.6 23 26.8 20 27 5z" fill="#3f8f5f" />
      <path d="M25.5 6.3Q18 12 10.6 21.2" fill="none" stroke="#dfeee2" strokeWidth="1.3" strokeLinecap="round" />
      <path d="M9.9 22.4C9.2 23.4 8.6 24.4 8.3 25.3" fill="none" stroke="#3f8f5f" strokeWidth="1.4" strokeLinecap="round" />
    </svg>
  );
}
