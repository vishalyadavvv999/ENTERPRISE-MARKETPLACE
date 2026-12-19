import React from 'react';

interface ScrollRevealProps {
  children: React.ReactNode;
  className?: string;
  delay?: number;
  yOffset?: number;
}

/**
 * Renders content immediately without hiding sections at opacity: 0 on scroll.
 * Preserves the ScrollReveal prop signature across pages while avoiding
 * excessive motion and invisible-section traps on fast scrolling or tall layouts.
 */
export const ScrollReveal: React.FC<ScrollRevealProps> = ({
  children,
  className = '',
}) => {
  return <div className={className}>{children}</div>;
};

interface PageTransitionProps {
  children: React.ReactNode;
  className?: string;
}

export const PageTransition: React.FC<PageTransitionProps> = ({
  children,
  className = '',
}) => {
  return <div className={className}>{children}</div>;
};
