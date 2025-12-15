## Goal
- Display concise league names in `MyHomeFeaturedMatchNew.tsx` (e.g., show “Conference League” instead of “UEFA Europa Conference League”) while preserving localization where possible.

## Approach
- Add a `shortLeagueName(id, name, lang)` helper inside `MyHomeFeaturedMatchNew.tsx` that returns a shortened, localized label.
- Prefer league ID–based mapping for reliability, then apply generic shortening rules for long names.

## Rules
- ID-based mapping (English):
  - 2 → "Champions League"
  - 3 → "Europa League"
  - 848 → "Conference League"
- Generic shortening:
  - Remove leading prefixes like "UEFA ", "FIFA ", "The ".
  - If length > 24 chars, collapse "Europa Conference League" → "Conference League"; keep "Premier League".
- Localization:
  - If `lang` ≠ `en`, use the translated name returned by existing translation functions and only strip prefixes; skip aggressive shortening to avoid incorrect translations.

## Integration Points
- In league header rendering (around `client/src/components/matches/MyHomeFeaturedMatchNew.tsx:2691–2715`), after obtaining `smartTranslation` or `contextTranslation`, pass through `shortLeagueName(currentMatch.league.id, translatedName, currentLanguage)` for final display.
- Keep title attribute unchanged for full name visibility.

## Optional UI Tweak
- Apply `truncate` and a `max-w` utility on the label span to prevent overflow on small screens.

## Verification
- Manually check a featured slide for league ID 848 displays “Conference League”.
- Confirm other leagues render unchanged or appropriately shortened.
- Validate non-English languages keep correct localized names without odd abbreviations.