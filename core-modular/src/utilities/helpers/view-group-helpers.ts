import type { Luigi } from '../../core-api/luigi';
import type { ViewGroupSettings } from '../../types/navigation';

export const ViewGroupHelpers = {
  /**
   * Compares the origin of two view URLs (relative URLs are resolved against the current location).
   * Missing or unparsable URLs are treated as same origin, so a container reuse stays possible.
   * @param {string} url1 first view URL
   * @param {string} url2 second view URL
   * @returns {boolean} true if both URLs have the same origin
   */
  isSameOrigin(url1?: string, url2?: string): boolean {
    if (!url1 || !url2) return true;
    try {
      return new URL(url1, window.location.href).origin === new URL(url2, window.location.href).origin;
    } catch {
      return true;
    }
  },

  /**
   * Checks if a view group is cached, which means it has a `preloadUrl` configured in `navigation.viewGroupSettings`.
   * Parity with core `IframeClass.canCache`.
   * @param {string} viewGroup name of the view group
   * @param {Luigi} luigi the Luigi instance
   * @returns {boolean} true if the view group has a `preloadUrl`
   */
  canCache(viewGroup: string | undefined, luigi: Luigi): boolean {
    if (!viewGroup) return false;
    const allSettings: Record<string, ViewGroupSettings> = luigi.getConfigValue('navigation.viewGroupSettings') || {};

    return !!allSettings[viewGroup]?.preloadUrl;
  },

  /**
   * Checks if the container of a view group can be reused for the next view URL.
   * A container is reused within the same origin (core: `IframeHelpers.isSameViewGroup`), unless the view group
   * is cached via `preloadUrl` (core: picks the cached iframe by its view group only).
   * @param {string} viewGroup view group of the existing container
   * @param {string} currentViewUrl view URL of the existing container
   * @param {string} nextViewUrl view URL of the node to navigate to
   * @param {Luigi} luigi the Luigi instance
   * @returns {boolean} true if the container can be reused
   */
  canReuseViewGroup(viewGroup: string | undefined, currentViewUrl: string, nextViewUrl: string, luigi: Luigi): boolean {
    if (!viewGroup) return false;

    return this.canCache(viewGroup, luigi) || this.isSameOrigin(currentViewUrl, nextViewUrl);
  }
};
