import React from "react";

/** The eight-point star from the Search Fatwa logo, drawn as an outline. */
export const KhatamStar: React.FC<{ className?: string }> = ({ className = "" }) => (
  <svg viewBox="-4 -4 108 108" fill="none" stroke="currentColor" strokeLinejoin="round" className={className} aria-hidden="true">
    <path
      strokeWidth="7"
      d="M100 50 85.4 64.6V85.4H64.6L50 100 35.4 85.4H14.6V64.6L0 50 14.6 35.4V14.6H35.4L50 0 64.6 14.6H85.4V35.4Z"
    />
  </svg>
);
