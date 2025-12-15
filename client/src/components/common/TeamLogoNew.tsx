/**
 * TeamLogo Component - Production Ready
 * Features:
 * - Loading skeleton
 * - Cache integration
 * - Error handling with fallback
 * - Optimistic loading
 */

import React, { useState, useEffect } from 'react';
import { teamLogoCache, getTeamLogoCacheKey, validateLogoUrl } from '@/lib/logoCache';

interface TeamLogoProps {
  teamId?: number | string;
  teamName?: string;
  logoUrl?: string;
  size?: number;
  className?: string;
  fallbackUrl?: string;
  priority?: boolean; // For above-the-fold images
}

export default function TeamLogo({ 
  teamId, 
  teamName = 'Team',
  logoUrl, 
  size = 40,
  className = '',
  fallbackUrl = '/assets/fallback-logo.svg',
  priority = false
}: TeamLogoProps) {
  const [currentLogo, setCurrentLogo] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let isMounted = true;
    let timeoutId: NodeJS.Timeout;

    async function loadLogo() {
      // No logo URL provided
      if (!logoUrl && !teamId) {
        if (isMounted) {
          setCurrentLogo(fallbackUrl);
          setIsLoading(false);
        }
        return;
      }

      // Set timeout for slow loading
      timeoutId = setTimeout(() => {
        if (isMounted && isLoading) {
          console.warn(`Logo loading slowly: ${teamName}`);
        }
      }, 3000);

      try {
        const cacheKey = getTeamLogoCacheKey(teamId, teamName);

        // 1. Check cache first (FAST!)
        const cached = await teamLogoCache.getCached(cacheKey);
        if (cached && isMounted) {
          setCurrentLogo(cached.url);
          setIsLoading(false);
          clearTimeout(timeoutId);
          return;
        }

        // 2. Optimistic loading - show logo immediately
        if (logoUrl && isMounted) {
          setCurrentLogo(logoUrl);
          setIsLoading(false);

          // 3. Validate in background
          if (!priority) {
            // Non-priority: validate lazily
            requestIdleCallback(async () => {
              const isValid = await validateLogoUrl(logoUrl);
              if (isValid) {
                await teamLogoCache.setCached(cacheKey, logoUrl, 'api-sports', true);
              } else if (isMounted) {
                setHasError(true);
                setCurrentLogo(fallbackUrl);
              }
            }, { timeout: 2000 });
          } else {
            // Priority: validate immediately
            const isValid = await validateLogoUrl(logoUrl);
            if (isValid && isMounted) {
              await teamLogoCache.setCached(cacheKey, logoUrl, 'api-sports', true);
            } else if (isMounted) {
              setHasError(true);
              setCurrentLogo(fallbackUrl);
            }
          }
        }
      } catch (error) {
        console.error('Error loading logo:', error);
        if (isMounted) {
          setHasError(true);
          setCurrentLogo(fallbackUrl);
          setIsLoading(false);
        }
      } finally {
        clearTimeout(timeoutId);
      }
    }

    loadLogo();

    return () => {
      isMounted = false;
      clearTimeout(timeoutId);
    };
  }, [teamId, teamName, logoUrl, fallbackUrl, priority]);

  // Handle image load error
  const handleImageError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    if (!hasError) {
      console.warn(`Failed to load logo: ${teamName}`);
      setHasError(true);
      (e.target as HTMLImageElement).src = fallbackUrl;
    }
  };

  // Loading skeleton
  if (isLoading && !currentLogo) {
    return (
      <div 
        className={`rounded-full bg-gradient-to-br from-gray-200 to-gray-300 dark:from-gray-700 dark:to-gray-600 animate-pulse ${className}`}
        style={{ width: size, height: size, minWidth: size, minHeight: size }}
        aria-label={`Loading ${teamName} logo`}
      />
    );
  }

  // Image with smooth fade-in
  return (
    <img
      src={currentLogo || fallbackUrl}
      alt={`${teamName} logo`}
      className={`rounded-full object-cover transition-opacity duration-300 ${
        isLoading ? 'opacity-0' : 'opacity-100'
      } ${className}`}
      style={{ width: size, height: size, minWidth: size, minHeight: size }}
      loading={priority ? 'eager' : 'lazy'}
      decoding="async"
      onLoad={() => setIsLoading(false)}
      onError={handleImageError}
    />
  );
}

// Specialized component for small logos (optimized)
export function TeamLogoSmall(props: Omit<TeamLogoProps, 'size'>) {
  return <TeamLogo {...props} size={32} />;
}

// Specialized component for large logos
export function TeamLogoLarge(props: Omit<TeamLogoProps, 'size'>) {
  return <TeamLogo {...props} size={64} />;
}
