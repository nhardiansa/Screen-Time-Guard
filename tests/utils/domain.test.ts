import { describe, it, expect } from 'vitest';
import { normalizeDomain, isValidDomain, isDuplicate } from '../../utils/domain';

describe('normalizeDomain', () => {
  it('strips https scheme + www + path + query', () => {
    expect(normalizeDomain('https://www.instagram.com/feed?ref=home')).toBe('instagram.com');
  });

  it('strips subdomain m.', () => {
    expect(normalizeDomain('https://m.instagram.com/')).toBe('instagram.com');
  });

  it('lowercases', () => {
    expect(normalizeDomain('HTTPS://INSTAGRAM.COM')).toBe('instagram.com');
  });

  it('handles bare domain input', () => {
    expect(normalizeDomain('instagram.com')).toBe('instagram.com');
  });

  it('handles co.uk eTLD+1', () => {
    expect(normalizeDomain('https://blog.example.co.uk/post')).toBe('example.co.uk');
  });

  it('returns empty string for invalid input', () => {
    expect(normalizeDomain('')).toBe('');
    expect(normalizeDomain('not a url')).toBe('');
  });
});

describe('isValidDomain', () => {
  it('true for valid domain', () => {
    expect(isValidDomain('instagram.com')).toBe(true);
  });
  it('false for string without dot', () => {
    expect(isValidDomain('localhost')).toBe(false);
  });
  it('false for empty', () => {
    expect(isValidDomain('')).toBe(false);
  });
});

describe('isDuplicate', () => {
  it('detects case-insensitive dup', () => {
    const sites = [{ domain: 'Instagram.com' }];
    expect(isDuplicate('instagram.com', sites)).toBe(true);
  });
  it('false when not in list', () => {
    const sites = [{ domain: 'youtube.com' }];
    expect(isDuplicate('instagram.com', sites)).toBe(false);
  });
});
