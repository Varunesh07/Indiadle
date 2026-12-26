import { describe, expect, it } from 'vitest';
import {
  buildSearchIndex,
  getDisambiguationSubtitle,
  searchLocations,
} from '../../src/lib/search.js';
import { CITIES_META, DISTRICTS_META, STATES_META } from '../../src/lib/mapData.js';

describe('autocomplete search engine', () => {
  const stateIdx = buildSearchIndex(STATES_META);
  const distIdx = buildSearchIndex(DISTRICTS_META);
  const cityIdx = buildSearchIndex(CITIES_META);

  it('supports case-insensitive search and common aliases for states', () => {
    expect(searchLocations(stateIdx, 'orissa')[0].name).toBe('Odisha');
    expect(searchLocations(stateIdx, 'UTTARANCHAL')[0].name).toBe('Uttarakhand');
    expect(searchLocations(stateIdx, 'pondicherry')[0].name).toBe('Puducherry');
    expect(searchLocations(stateIdx, 'j&k')[0].name).toBe('Jammu and Kashmir');
    expect(searchLocations(stateIdx, 'dnh')[0].name).toBe(
      'Dadra and Nagar Haveli and Daman and Diu'
    );
  });

  it('disambiguates duplicate district names across states', () => {
    const bilaspur = searchLocations(distIdx, 'Bilaspur');
    expect(bilaspur.length).toBeGreaterThanOrEqual(2);
    const states = bilaspur.slice(0, 2).map((d) => getDisambiguationSubtitle(d, 'districtle'));
    expect(states).toContain('Chhattisgarh');
    expect(states).toContain('Himachal Pradesh');

    const salem = searchLocations(distIdx, 'Salem')[0];
    expect(salem.name).toBe('Salem');
    expect(getDisambiguationSubtitle(salem, 'districtle')).toBe('Tamil Nadu');
  });

  it('supports aliases and typo tolerance for districts and cities', () => {
    expect(searchLocations(distIdx, 'aizawal')[0].name).toBe('Aizawl');
    expect(searchLocations(cityIdx, 'bombay')[0].name).toBe('Mumbai');
    expect(searchLocations(cityIdx, 'allahabad')[0].name).toBe('Prayagraj');
    expect(searchLocations(cityIdx, 'banglore')[0].name).toBe('Bengaluru');
    expect(searchLocations(cityIdx, 'panjim')[0].name).toBe('Panaji');
    expect(searchLocations(cityIdx, 'darjeeling')[0].name).toBe('Darjeeling');
  });

  it('returns empty results for blank or unmatched queries', () => {
    expect(searchLocations(stateIdx, '')).toEqual([]);
    expect(searchLocations(stateIdx, '   ')).toEqual([]);
    expect(searchLocations(stateIdx, 'zzxqwertynonexistent')).toEqual([]);
  });
});
