import { ViewGroupHelpers } from '../../../src/utilities/helpers/view-group-helpers';

describe('ViewGroupHelpers', () => {
  const luigiWith = (settings?: Record<string, any>): any => ({
    getConfigValue: jest
      .fn()
      .mockImplementation((key: string) => (key === 'navigation.viewGroupSettings' ? settings : undefined))
  });

  describe('isSameOrigin', () => {
    it('returns true for the same origin, ignoring path and hash', () => {
      expect(ViewGroupHelpers.isSameOrigin('http://localhost:4400/a.html#a', 'http://localhost:4400/b/c.html#b')).toBe(
        true
      );
    });

    it('returns false for a different host or port', () => {
      expect(ViewGroupHelpers.isSameOrigin('http://localhost:4400/a.html', 'http://localhost:4401/a.html')).toBe(false);
      expect(ViewGroupHelpers.isSameOrigin('http://localhost:4400/a.html', 'http://other:4400/a.html')).toBe(false);
    });

    it('resolves relative URLs against the current location', () => {
      expect(ViewGroupHelpers.isSameOrigin('/a.html', `${window.location.origin}/b.html`)).toBe(true);
    });

    it('treats missing URLs as same origin', () => {
      expect(ViewGroupHelpers.isSameOrigin('', 'http://localhost:4400/a.html')).toBe(true);
      expect(ViewGroupHelpers.isSameOrigin('http://localhost:4400/a.html', undefined)).toBe(true);
    });

    it('treats unparsable URLs as same origin', () => {
      expect(ViewGroupHelpers.isSameOrigin('http://', 'http://localhost:4400/a.html')).toBe(true);
    });
  });

  describe('canCache', () => {
    it('returns true only if the view group has a preloadUrl', () => {
      const luigi = luigiWith({ vg1: { preloadUrl: '/preload.html' }, vg2: {} });

      expect(ViewGroupHelpers.canCache('vg1', luigi)).toBe(true);
      expect(ViewGroupHelpers.canCache('vg2', luigi)).toBe(false);
      expect(ViewGroupHelpers.canCache('unknown', luigi)).toBe(false);
    });

    it('returns false without view group or settings', () => {
      expect(ViewGroupHelpers.canCache(undefined, luigiWith({ vg1: { preloadUrl: '/p' } }))).toBe(false);
      expect(ViewGroupHelpers.canCache('vg1', luigiWith(undefined))).toBe(false);
    });
  });

  describe('canReuseViewGroup', () => {
    it('returns false without view group', () => {
      expect(
        ViewGroupHelpers.canReuseViewGroup(undefined, 'http://localhost/a.html', 'http://localhost/b.html', luigiWith())
      ).toBe(false);
    });

    it('returns true within the same origin', () => {
      expect(
        ViewGroupHelpers.canReuseViewGroup('vg1', 'http://localhost/a.html', 'http://localhost/b.html', luigiWith())
      ).toBe(true);
    });

    it('returns false for a different origin if the view group is not cached', () => {
      expect(
        ViewGroupHelpers.canReuseViewGroup(
          'vg1',
          'http://localhost/a.html',
          'http://other/b.html',
          luigiWith({ vg1: {} })
        )
      ).toBe(false);
    });

    it('returns true for a different origin if the view group is cached via preloadUrl', () => {
      expect(
        ViewGroupHelpers.canReuseViewGroup(
          'vg1',
          'http://localhost/a.html',
          'http://other/b.html',
          luigiWith({ vg1: { preloadUrl: '/preload.html' } })
        )
      ).toBe(true);
    });
  });
});
