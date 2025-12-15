import express from 'express';
import https from 'https';
import http from 'http';
import fetch from 'node-fetch';
import sharp from 'sharp';

// Mock/Placeholder for external services and utilities
// In a real application, these would be imported from their respective modules
const logoCache = new Map();
let redisClient: any = null;
async function getRedis() {
  if (redisClient) return redisClient;
  try {
    const mod = await import('redis');
    const client = mod.createClient({ url: process.env.REDIS_URL });
    client.on('error', () => {});
    await client.connect();
    redisClient = client;
    return redisClient;
  } catch {
    return null;
  }
}
function bufToBase64(b: Buffer) { return b.toString('base64'); }
function base64ToBuf(s: string) { return Buffer.from(s, 'base64'); }
async function cacheGetBuffer(key: string): Promise<Buffer | null> {
  const client = await getRedis();
  if (client) {
    const val = await client.get(key);
    return val ? base64ToBuf(val) : null;
  }
  const v = logoCache.get(key);
  return v || null;
}
async function cacheSetBuffer(key: string, value: Buffer, ttlSeconds: number): Promise<void> {
  const client = await getRedis();
  if (client) {
    await client.set(key, bufToBase64(value), { EX: ttlSeconds });
    return;
  }
  logoCache.set(key, value);
}
const rapidApiService = {
  getTeamById: async (teamId: number) => {
    console.log(`Mock: Fetching team ${teamId} from RapidAPI`);
    // Simulate API response
    if (teamId === 1001) { // Example club team
      return { team: { logo: 'https://example.com/logos/team1001.png' } };
    } else if (teamId === 2002) { // Example national team that should be handled by flag
      return { team: { logo: null } }; // No club logo found
    }
    return { team: { logo: null } }; // Default no logo
  }
};

const teamLogoUtils = {
  getTeamLogoUrl: async (teamName: string, teamId: number): Promise<string | null> => {
    console.log(`Mock: Fetching logo for ${teamName} (ID: ${teamId}) from utilities`);
    // Simulate utility lookup
    if (teamName.toLowerCase().includes('manchester united')) {
      return 'https://example.com/logos/manutd.png';
    }
    return null;
  }
};

const router = express.Router();

// League logo proxy endpoint (PNG, cached)
router.get('/league-logo/:leagueId', async (req, res) => {
  const { leagueId } = req.params;

  try {
    console.log(`🔍 [Logo Proxy] Fetching league logo for ID: ${leagueId}`);

    // Try API-Sports media URL
    const apiSportsUrl = `https://media.api-sports.io/football/leagues/${leagueId}.png`;
    console.log(`📡 [Logo Proxy] Attempting to fetch from: ${apiSportsUrl}`);

    // In-memory cache
    const cacheKey = `league-png-${leagueId}`;
    const cached = await cacheGetBuffer(cacheKey);
    if (cached) {
      res.set({
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=86400',
        'Content-Length': cached.length,
        'Access-Control-Allow-Origin': '*'
      });
      res.send(cached);
      return;
    }

    // Create a promise-based HTTP request
    const logoData = await new Promise<Buffer>((resolve, reject) => {
      const request = https.get(apiSportsUrl, {
        timeout: 10000, // 10 second timeout
        headers: {
          'User-Agent': 'CS-Sport-App/1.0',
          'Accept': 'image/png,image/jpeg,image/*,*/*'
        }
      }, (response) => {
        console.log(`📊 [Logo Proxy] Response status: ${response.statusCode} for league ${leagueId}`);

        if (response.statusCode !== 200) {
          reject(new Error(`HTTP ${response.statusCode}: ${response.statusMessage}`));
          return;
        }

        const chunks: Buffer[] = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => {
          const buffer = Buffer.concat(chunks);
          console.log(`📦 [Logo Proxy] Received ${buffer.length} bytes for league ${leagueId}`);
          resolve(buffer);
        });
      });

      request.on('error', (error) => {
        console.error(`🌐 [Logo Proxy] Network error for league ${leagueId}:`, error.message);
        reject(error);
      });

      request.on('timeout', () => {
        console.warn(`⏰ [Logo Proxy] Timeout for league ${leagueId}`);
        request.destroy();
        reject(new Error('Request timeout'));
      });
    });

    await cacheSetBuffer(cacheKey, logoData, 86400);
    // Set appropriate headers and send the image
    res.set({
      'Content-Type': 'image/png',
      'Cache-Control': 'public, max-age=86400', // Cache for 24 hours
      'Content-Length': logoData.length,
      'Access-Control-Allow-Origin': '*'
    });

    res.send(logoData);
    console.log(`✅ [Logo Proxy] Successfully proxied league logo for ID: ${leagueId} (${logoData.length} bytes)`);

  } catch (error) {
    console.error(`❌ [Logo Proxy] Failed to fetch league logo for ID: ${leagueId}:`, error?.message || 'Unknown error');

    // Try alternative API-Sports URL format
    try {
      console.log(`🔄 [Logo Proxy] Trying alternative format for league ${leagueId}`);
      const altApiUrl = `https://media.api-sports.io/football/leagues/${leagueId}.png`;

      const altLogoData = await new Promise<Buffer>((resolve, reject) => {
        const request = https.get(altApiUrl, {
          timeout: 5000,
          headers: {
            'User-Agent': 'CS-Sport-App/1.0',
            'Accept': 'image/png,image/jpeg,image/*,*/*'
          }
        }, (response) => {
          if (response.statusCode !== 200) {
            reject(new Error(`HTTP ${response.statusCode}: ${response.statusMessage}`));
            return;
          }

          const chunks: Buffer[] = [];
          response.on('data', (chunk) => chunks.push(chunk));
          response.on('end', () => {
            const buffer = Buffer.concat(chunks);
            resolve(buffer);
          });
        });

        request.on('error', reject);
        request.on('timeout', () => {
          request.destroy();
          reject(new Error('Request timeout'));
        });
      });

      res.set({
        'Content-Type': 'image/png',
        'Cache-Control': 'public, max-age=86400',
        'Content-Length': altLogoData.length
      });

      res.send(altLogoData);
      console.log(`✅ [Logo Proxy] Successfully used alternative URL for league ${leagueId}`);

    } catch (altError) {
      console.error(`❌ [Logo Proxy] Alternative URL also failed for league ${leagueId}:`, altError?.message);

      // Final fallback
      try {
        const fallbackPath = '/assets/matchdetaillogo/fallback.png';
        console.log(`🔄 [Logo Proxy] Sending fallback for league ${leagueId}: ${fallbackPath}`);
        res.redirect(302, fallbackPath);
      } catch (fallbackError) {
        console.error(`💥 [Logo Proxy] Even fallback failed for league ${leagueId}:`, fallbackError);
        res.status(404).send('Logo not found');
      }
    }
  }
});

// Get league logo with square format
router.get('/league-logo/square/:leagueId', async (req, res) => {
  try {
    const { leagueId } = req.params;
    const { size = '32', format = 'webp' } = req.query as { size?: string; format?: string };

    const cacheKey = `league-square-${leagueId}-${size}-${String(format)}`;
    const cached = await cacheGetBuffer(cacheKey);
    if (cached) {
      res.set({
        'Content-Type': String(format) === 'avif' ? 'image/avif' : 'image/webp',
        'Cache-Control': 'public, max-age=86400',
        'Access-Control-Allow-Origin': '*',
        'Content-Length': cached.length,
      });
      res.send(cached);
      return;
    }

    const logoUrl = `https://media.api-sports.io/football/leagues/${leagueId}.png`;
    const response = await fetch(logoUrl);
    if (!response.ok) {
      res.redirect(`/api/league-logo/${leagueId}`);
      return;
    }

    const buffer = Buffer.from(await response.arrayBuffer());
    const targetSize = Math.max(24, Math.min(256, parseInt(String(size), 10) || 32));
    let pipeline = sharp(buffer).resize(targetSize, targetSize, { fit: 'contain', withoutEnlargement: true });
    const optimized = String(format) === 'avif' ? await pipeline.avif({ quality: 60 }).toBuffer() : await pipeline.webp({ quality: 80 }).toBuffer();

    await cacheSetBuffer(cacheKey, optimized, 86400);
    res.set({
      'Content-Type': String(format) === 'avif' ? 'image/avif' : 'image/webp',
      'Cache-Control': 'public, max-age=86400',
      'Access-Control-Allow-Origin': '*',
      'Content-Length': optimized.length,
    });
    res.send(optimized);
  } catch (error) {
    res.redirect(`/api/league-logo/${req.params.leagueId}`);
  }
});

// Enhanced team logo endpoint with comprehensive fallback system
router.get('/team-logo/:teamId', async (req, res) => {
  try {
    const { teamId } = req.params;
    const { teamName, fallback, isNationalTeam } = req.query;

    console.log(`🎯 [Logo Routes] Team logo request - ID: ${teamId}, Name: ${teamName}, National: ${isNationalTeam}`);

    if (!teamId || teamId === 'undefined' || teamId === 'null') {
      console.log('❌ [Logo Routes] Invalid team ID provided');
      return res.status(400).json({ error: 'Valid team ID is required' });
    }

    const numericTeamId = parseInt(teamId as string, 10);
    if (isNaN(numericTeamId)) {
      console.log('❌ [Logo Routes] Team ID is not a valid number');
      return res.status(400).json({ error: 'Team ID must be a valid number' });
    }

    // Check cache first
    const cacheKey = `team-logo-${numericTeamId}`;
    const cachedLogo = logoCache.get(cacheKey);

    if (cachedLogo) {
      console.log(`💾 [Logo Routes] Cache hit for team ${numericTeamId}: ${cachedLogo}`);
      return res.json({ logoUrl: cachedLogo, cached: true });
    }

    // Enhanced national team detection
    const knownNationalTeams = [
      'Malaysia', 'Singapore', 'Saudi Arabia', 'FYR Macedonia', 'North Macedonia', 'Macedonia',
      'United Arab Emirates', 'UAE', 'Syria', 'Finland U21', 'San Marino U21', 
      'Belarus U21', 'Belgium U21', 'Iraq', 'Pakistan', 'Australia', 'Yemen',
      'Lebanon', 'Kuwait', 'Myanmar', 'Uzbekistan', 'Sri Lanka', 'Vietnam', 
      'Bangladesh', 'Afghanistan', 'India', 'Iran', 'Japan', 'Thailand',
      'Mongolia', 'Indonesia', 'Laos', 'Philippines', 'Turkmenistan',
      'Chinese Taipei', 'Palestine', 'Kyrgyz Republic', 'Hong Kong', 'Bahrain',
      'Jordan', 'Bhutan', 'Tajikistan', 'Nepal', 'Qatar', 'Brunei', 'Guam'
    ];

    const isKnownNationalTeam = teamName && knownNationalTeams.some(country => 
      teamName.toString().includes(country) || teamName.toString().replace(/\s*(U21|U20|U19|U18|U17)\s*/gi, '').trim() === country
    );

    // For national teams, use flag regardless of isNationalTeam parameter
    if (isNationalTeam === 'true' || isKnownNationalTeam) {
      console.log(`🏳️ [Logo Routes] National team detected: ${teamName}, using flag`);
      const flagUrl = getCountryFlagUrl(teamName as string);
      logoCache.set(cacheKey, flagUrl);
      return res.json({ logoUrl: flagUrl, source: 'flag', isNationalTeam: true });
    }

    // Try RapidAPI team endpoint for club teams
    let logoUrl = null;
    try {
      console.log(`🔍 [Logo Routes] Fetching club team ${numericTeamId} from RapidAPI`);
      const teamData = await rapidApiService.getTeamById(numericTeamId);

      if (teamData?.team?.logo && teamData.team.logo.includes('http')) {
        logoUrl = teamData.team.logo;
        console.log(`✅ [Logo Routes] Found club team logo: ${logoUrl}`);

        // Cache the successful result
        logoCache.set(cacheKey, logoUrl);
        return res.json({ logoUrl, source: 'rapidapi-club' });
      }
    } catch (error) {
      console.log(`⚠️ [Logo Routes] RapidAPI team fetch failed: ${error.message}`);
    }

    // If RapidAPI fails, try alternative sources based on team name
    if (teamName && typeof teamName === 'string') {
      console.log(`🔄 [Logo Routes] Trying alternative sources for: ${teamName}`);

      // Check if this might be a national team based on name patterns
      const nationalTeamPatterns = [
        /\b(U21|U20|U19|U18|U17)\b/i,
        /\b(National|International)\b/i,
        /^[A-Z][a-z]+$/ // Single word country names
      ];

      const isLikelyNationalTeam = nationalTeamPatterns.some(pattern =>
        pattern.test(teamName as string)
      ) || isKnownNationalTeam;

      if (isLikelyNationalTeam) {
        console.log(`🏳️ [Logo Routes] Detected likely national team: ${teamName}`);
        const flagUrl = getCountryFlagUrl(teamName as string);
        logoCache.set(cacheKey, flagUrl);
        return res.json({ logoUrl: flagUrl, source: 'flag-detected', isNationalTeam: true });
      }

      // Try team logo utilities for club teams
      const alternativeLogo = await teamLogoUtils.getTeamLogoUrl(teamName as string, numericTeamId);
      if (alternativeLogo && alternativeLogo.includes('http')) {
        logoUrl = alternativeLogo;
        console.log(`✅ [Logo Routes] Found alternative logo: ${logoUrl}`);
        logoCache.set(cacheKey, logoUrl);
        return res.json({ logoUrl, source: 'alternative' });
      }
    }

    // Final fallback - return a generic logo
    if (fallback !== 'false') {
      const fallbackUrl = '/assets/fallback-logo.png';
      console.log(`🔄 [Logo Routes] Using fallback logo: ${fallbackUrl}`);
      logoCache.set(cacheKey, fallbackUrl);
      return res.json({ logoUrl: fallbackUrl, source: 'fallback' });
    }

    // No logo found
    console.log(`❌ [Logo Routes] No logo found for team ${numericTeamId}`);
    return res.status(404).json({ error: 'Team logo not found' });

  } catch (error) {
    console.error('❌ [Logo Routes] Error in team logo endpoint:', error);
    return res.status(500).json({ error: 'Internal server error' });
  }
});

// Square team logo proxy endpoint (optimized WebP + cache)
router.get('/team-logo/square/:teamId', async (req, res) => {
  const { teamId } = req.params;
  const { size = '64', sport = 'football', teamName, format = 'webp' } = req.query;

  try {
    console.log(`🔲 [Logo Proxy] Fetching square team logo for ID: ${teamId}, sport: ${sport}${teamName ? ` (${teamName})` : ''}`);

    const nationalTeamNames = ['Iraq', 'Pakistan', 'Australia', 'Yemen', 'Singapore', 'Malaysia', 'Lebanon', 'Kuwait', 'Myanmar', 'Uzbekistan', 'Sri Lanka', 'Vietnam', 'Bangladesh'];
    if (teamName && nationalTeamNames.some(country => teamName.toString().includes(country))) {
      console.log(`🌍 [Logo Proxy] Square endpoint detected national team ${teamName}, redirecting to fallback`);
      res.redirect('/assets/fallback-logo.svg');
      return;
    }

    const sportPath = sport === 'basketball' ? 'basketball' : 'football';
    const apiSportsUrl = `https://media.api-sports.io/${sportPath}/teams/${teamId}.png`;

  const cacheKey = `team-square-${sportPath}-${teamId}-${size}-${String(format)}`;
  const cached = await cacheGetBuffer(cacheKey);
  if (cached) {
    res.set({
      'Content-Type': String(format) === 'avif' ? 'image/avif' : 'image/webp',
      'Cache-Control': 'public, max-age=604800',
      'Access-Control-Allow-Origin': '*',
      'Content-Length': cached.length,
    });
    res.send(cached);
    return;
  }

    const sourcePng = await new Promise<Buffer>((resolve, reject) => {
      const request = https.get(apiSportsUrl, {
        timeout: 10000,
        headers: {
          'User-Agent': 'CS-Sport-App/1.0',
          'Accept': 'image/png,image/jpeg,image/*,*/*'
        }
      }, (response) => {
        if (response.statusCode !== 200) {
          reject(new Error(`HTTP ${response.statusCode}: ${response.statusMessage}`));
          return;
        }

        const chunks: Buffer[] = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => resolve(Buffer.concat(chunks)));
      });
      request.on('error', reject);
      request.on('timeout', () => { request.destroy(); reject(new Error('Request timeout')); });
    });

    const targetSize = Math.max(24, Math.min(256, parseInt(String(size), 10) || 64));
  {
    let pipeline = sharp(sourcePng).resize(targetSize, targetSize, { fit: 'contain', withoutEnlargement: true });
    var optimized = String(format) === 'avif' ? await pipeline.avif({ quality: 60 }).toBuffer() : await pipeline.webp({ quality: 80 }).toBuffer();
  }

  await cacheSetBuffer(cacheKey, optimized, 604800);
  res.set({
    'Content-Type': String(format) === 'avif' ? 'image/avif' : 'image/webp',
    'Cache-Control': 'public, max-age=604800',
    'Content-Length': optimized.length,
    'Access-Control-Allow-Origin': '*'
  });
  res.send(optimized);
    console.log(`✅ [Logo Proxy] Served optimized WEBP square team logo for ID: ${teamId} (${optimized.length} bytes, ${targetSize}x${targetSize})`);
  } catch (error) {
    console.error(`❌ [Logo Proxy] Failed to fetch/optimize square team logo for ID: ${teamId}:`, (error as any)?.message || 'Unknown error');
    try {
      const sportPath = sport === 'basketball' ? 'basketball' : 'football';
      const altApiUrl = `https://media.api-sports.io/${sportPath}/teams/${teamId}.png`;
      const response = await fetch(altApiUrl, { method: 'GET', headers: { 'User-Agent': 'CS-Sport-App/1.0', 'Accept': 'image/png,image/jpeg,image/*,*/*' }, signal: AbortSignal.timeout(5000) });
      if (response.ok) {
        const buffer = Buffer.from(await response.arrayBuffer());
        const targetSize = Math.max(24, Math.min(256, parseInt(String(size), 10) || 64));
        const optimized = await sharp(buffer)
          .resize(targetSize, targetSize, { fit: 'contain', withoutEnlargement: true })
          .webp({ quality: 80 })
          .toBuffer();
        res.set({ 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=604800', 'Access-Control-Allow-Origin': '*', 'Content-Length': optimized.length });
        res.send(optimized);
        console.log(`✅ [Logo Proxy] Alternative endpoint worked with optimization for team ${teamId}`);
        return;
      }
    } catch (altError) {
      console.error(`❌ [Logo Proxy] Alternative endpoint also failed for team ${teamId}:`, (altError as any)?.message);
    }
    res.redirect('/assets/matchdetaillogo/fallback.png');
  }
});

// Circular team logo proxy endpoint (optimized WebP + cache)
router.get('/team-logo/circular/:teamId', async (req, res) => {
  const { teamId } = req.params;
  const { size = '32', sport = 'football', format = 'webp' } = req.query;

  try {
    console.log(`⭕ [Logo Proxy] Fetching circular team logo for ID: ${teamId}, sport: ${sport}`);

    const sportPath = sport === 'basketball' ? 'basketball' : 'football';
    const apiSportsUrl = `https://media.api-sports.io/${sportPath}/teams/${teamId}.png`;

  const cacheKey = `team-circular-${sportPath}-${teamId}-${size}-${String(format)}`;
  const cached = await cacheGetBuffer(cacheKey);
  if (cached) {
    res.set({
      'Content-Type': String(format) === 'avif' ? 'image/avif' : 'image/webp',
      'Cache-Control': 'public, max-age=604800',
      'Access-Control-Allow-Origin': '*',
      'Content-Length': cached.length,
    });
    res.send(cached);
    return;
  }

    const logoPng = await new Promise<Buffer>((resolve, reject) => {
      const request = https.get(apiSportsUrl, {
        timeout: 10000,
        headers: {
          'User-Agent': 'CS-Sport-App/1.0',
          'Accept': 'image/png,image/jpeg,image/*,*/*'
        }
      }, (response) => {
        if (response.statusCode !== 200) {
          reject(new Error(`HTTP ${response.statusCode}: ${response.statusMessage}`));
          return;
        }

        const chunks: Buffer[] = [];
        response.on('data', (chunk) => chunks.push(chunk));
        response.on('end', () => resolve(Buffer.concat(chunks)));
      });

      request.on('error', reject);
      request.on('timeout', () => {
        request.destroy();
        reject(new Error('Request timeout'));
      });
    });

    const targetSize = Math.max(24, Math.min(256, parseInt(String(size), 10) || 32));
  {
    let pipeline = sharp(logoPng).resize(targetSize, targetSize, { fit: 'contain', withoutEnlargement: true });
    var optimized = String(format) === 'avif' ? await pipeline.avif({ quality: 60 }).toBuffer() : await pipeline.webp({ quality: 80 }).toBuffer();
  }

  await cacheSetBuffer(cacheKey, optimized, 604800);
  res.set({
    'Content-Type': String(format) === 'avif' ? 'image/avif' : 'image/webp',
    'Cache-Control': 'public, max-age=604800',
    'Access-Control-Allow-Origin': '*',
    'Content-Length': optimized.length,
  });
    res.send(optimized);
    console.log(`✅ [Logo Proxy] Served optimized WEBP circular team logo for ID: ${teamId} (${optimized.length} bytes)`);
  } catch (error) {
    console.error(`❌ [Logo Proxy] Failed to fetch circular team logo for ID: ${teamId}:`, error);
    res.redirect('/assets/fallback-logo.svg');
  }
});

router.post('/cache/clear', async (req, res) => {
  try {
    logoCache.clear();
    const client = await getRedis();
    if (client) {
      try { await client.flushAll(); } catch {}
    }
    res.json({ cleared: true });
  } catch {
    res.status(500).json({ cleared: false });
  }
});

// Helper function to get country flag URL
function getCountryFlagUrl(countryName: string): string {
  const cleanName = countryName.replace(/\s*(U21|U20|U19|U18|U17)\s*/gi, '').trim();

  // Comprehensive country code mapping
  const countryCodeMap: { [key: string]: string } = {
    'Iraq': 'IQ',
    'Hong Kong': 'HK',
    'Syria': 'SY',
    'Finland': 'FI',
    'San Marino': 'SM',
    'Belarus': 'BY',
    'Belgium': 'BE',
    'Malaysia': 'MY',
    'Singapore': 'SG',
    'Saudi Arabia': 'SA',
    'North Macedonia': 'MK',
    'FYR Macedonia': 'MK',
    'Macedonia': 'MK',
    'United Arab Emirates': 'AE',
    'UAE': 'AE',
    'Pakistan': 'PK',
    'Australia': 'AU',
    'Yemen': 'YE',
    'Lebanon': 'LB',
    'Kuwait': 'KW',
    'Myanmar': 'MM',
    'Uzbekistan': 'UZ',
    'Sri Lanka': 'LK',
    'Vietnam': 'VN',
    'Bangladesh': 'BD',
    'Afghanistan': 'AF',
    'India': 'IN',
    'Iran': 'IR',
    'Japan': 'JP',
    'Thailand': 'TH',
    'Mongolia': 'MN',
    'Indonesia': 'ID',
    'Laos': 'LA',
    'Philippines': 'PH',
    'Turkmenistan': 'TM',
    'Chinese Taipei': 'TW',
    'Palestine': 'PS',
    'Kyrgyz Republic': 'KG',
    'Bahrain': 'BH',
    'Jordan': 'JO',
    'Bhutan': 'BT',
    'Tajikistan': 'TJ',
    'Nepal': 'NP',
    'Qatar': 'QA',
    'Brunei': 'BN',
    'Guam': 'GU'
  };

  const countryCode = countryCodeMap[cleanName] || 'XX';
  console.log(`🏁 [Flag URL] ${cleanName} -> ${countryCode} -> https://flagsapi.com/${countryCode}/flat/64.png`);
  return `https://flagsapi.com/${countryCode}/flat/64.png`;
}

export default router;
