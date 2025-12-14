/**
 * LeagueLogo Component
 * Same pattern as TeamLogo but for leagues
 */

import React, { useState, useEffect } from 'react';
import { leagueLogoCache, getLeagueLogoCacheKey, validateLogoUrl } from '@/lib/logoCache';

interface LeagueLogoProps {
  leagueId?: number | string;
  leagueName?: string;
  logoUrl?: string;
  size?: number;
  className?: string;
  fallbackUrl?: string;
  priority?: boolean;
}

export default function LeagueLogo({ 
  leagueId, 
  leagueName = 'League',
  logoUrl, 
  size = 40,
  className = '',
  fallbackUrl = '/assets/fallback-league-logo.svg',
  priority = false
}: LeagueLogoProps) {
  const [currentLogo, setCurrentLogo] = useState<string>('');
  const [isLoading, setIsLoading] = useState(true);
  const [hasError, setHasError] = useState(false);

  useEffect(() => {
    let isMounted = true;

    async function loadLogo() {
      if (!logoUrl && !leagueId) {
        if (isMounted) {
          setCurrentLogo(fallbackUrl);
          setIsLoading(false);
        }
        return;
      }

      try {
        const cacheKey = getLeagueLogoCacheKey(leagueId, leagueName);

        // Check cache
        const cached = await leagueLogoCache.getCached(cacheKey);
        if (cached && isMounted) {
          setCurrentLogo(cached.url);
          setIsLoading(false);
          return;
        }

        // Optimistic loading
        if (logoUrl && isMounted) {
          setCurrentLogo(logoUrl);
          setIsLoading(false);

          // Validate and cache
          requestIdleCallback(async () => {
            const isValid = await validateLogoUrl(logoUrl);
            if (isValid) {
              await leagueLogoCache.setCached(cacheKey, logoUrl, 'api-sports', true);
            } else if (isMounted) {
              setHasError(true);
              setCurrentLogo(fallbackUrl);
            }
          }, { timeout: 2000 });
        }
      } catch (error) {
        console.error('Error loading league logo:', error);
        if (isMounted) {
          setHasError(true);
          setCurrentLogo(fallbackUrl);
          setIsLoading(false);
        }
      }
    }

    loadLogo();

    return () => {
      isMounted = false;
    };
  }, [leagueId, leagueName, logoUrl, fallbackUrl]);

  const handleImageError = (e: React.SyntheticEvent<HTMLImageElement>) => {
    if (!hasError) {
      setHasError(true);
      (e.target as HTMLImageElement).src = fallbackUrl;
    }
  };

  if (isLoading && !currentLogo) {
    return (
      <div 
        className={`rounded-full bg-gradient-to-br from-gray-200 to-gray-300 dark:from-gray-700 dark:to-gray-600 animate-pulse ${className}`}
        style={{ width: size, height: size, minWidth: size, minHeight: size }}
        aria-label={`Loading ${leagueName} logo`}
      />
    );
  }

  return (
    <img
      src={currentLogo || fallbackUrl}
      alt={`${leagueName} logo`}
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