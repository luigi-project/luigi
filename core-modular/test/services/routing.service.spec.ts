import { FeatureToggles } from '../../src/core-api/feature-toggles';
import { UIModule } from '../../src/modules/ui-module';
import { NavigationService } from '../../src/services/navigation.service';
import { DirtyStatusService } from '../../src/services/dirty-status.service';
import { PreloadingService } from '../../src/services/preloading.service';
import { RoutingService } from '../../src/services/routing.service';
import { serviceRegistry } from '../../src/services/service-registry';
import { NodeDataManagementService } from '../../src/services/node-data-management.service';
import { ModalService } from '../../src/services/modal.service';
import type { ModalSettings } from '../../src/types/navigation';
import { RoutingHelpers } from '../../src/utilities/helpers/routing-helpers';

declare global {
  interface Window {
    state: any;
  }
}

describe('Routing Service', () => {
  let routingService: RoutingService;
  let navigationService: NavigationService;
  let mockNodeDataManagementService: any;
  let mockLuigi: any;
  let mockNavService: any;
  let mockConnector: any;
  let mockDirtyStatusService: any;
  let mockModalService: any;
  let addEventListenerSpy: jest.SpyInstance;

  beforeEach(() => {
    mockConnector = {
      renderBreadcrumbs: jest.fn(),
      renderTopNav: jest.fn(),
      renderLeftNav: jest.fn(),
      renderTabNav: jest.fn(),
      renderMainLayout: jest.fn(),
      getContainerWrapper: jest.fn(),
      hideLoadingIndicator: jest.fn(),
      showLoadingIndicator: jest.fn()
    };
    mockLuigi = {
      config: {},
      engine: {},
      initialized: true,
      setConfig: () => {},
      configChanged: () => {},
      featureToggles: () => new FeatureToggles(),
      routing: () => ({ getSearchParams: () => ({}) }),
      uxManager: () => ({}),
      linkManager: () => ({}),
      getConfigValue: () => null,
      getActiveFeatureToggles: () => [],
      getConfig: jest.fn(),
      getAsyncConfigValue: jest.fn(),
      getConfigValueAsync: jest.fn(),
      readUserSettings: () => Promise.resolve({}),
      navigation: jest.fn(() => ({ navigate: jest.fn() })),
      getEngine: jest.fn(() => ({
        _connector: mockConnector,
        _ui: UIModule
      })),
      auth: jest.fn().mockReturnValue({
        isAuthorizationEnabled: jest.fn()
      }),
      i18n: jest.fn().mockReturnValue({
        getTranslation: (key: string) => key
      }),
      ux: jest.fn().mockReturnValue({
        showAlert: jest.fn()
      })
    };
    mockNavService = {
      getCurrentNode: jest.fn(),
      onNodeChange: jest.fn(),
      getBreadcrumbData: jest.fn(),
      getTopNavData: jest.fn(),
      getLeftNavData: jest.fn(),
      getTabNavData: jest.fn(),
      handleNavigationRequest: jest.fn(),
      extractDataFromPath: jest.fn(),
      isValidBackRoute: jest.fn().mockResolvedValue(false),
      clearPreservedViews: jest.fn(),
      getPathData: jest.fn(),
      findMatchingNode: jest.fn(),
      getPathParams: jest.fn(),
      leftNavItemClick: jest.fn()
    };

    mockNodeDataManagementService = {
      setChildren: jest.fn(),
      getChildren: jest.fn(),
      hasChildren: jest.fn(),
      setRootNode: jest.fn(),
      getRootNode: jest.fn(),
      hasRootNode: jest.fn(),
      deleteNodesRecursively: jest.fn(),
      deleteCache: jest.fn()
    };

    mockDirtyStatusService = {
      shouldShowUnsavedChangesModal: jest.fn().mockReturnValue(false),
      getUnsavedChangesModalPromise: jest.fn().mockResolvedValue(undefined),
      unsavedChanges: { persistUrl: null }
    };

    mockModalService = {
      closeModalsWithDirtyCheck: jest.fn().mockResolvedValue(true),
      getModalStackLength: jest.fn().mockReturnValue(0)
    };

    jest.spyOn(serviceRegistry, 'get').mockImplementation((svc: any) => {
      // Return the NavigationService mock when requested; otherwise a generic stub
      if (svc === NavigationService) {
        return mockNavService;
      }
      if (svc === NodeDataManagementService) {
        return mockNodeDataManagementService;
      }
      if (svc === DirtyStatusService) {
        return mockDirtyStatusService;
      }
      if (svc === ModalService) {
        return mockModalService;
      }
      if (svc === PreloadingService) {
        return { preload: jest.fn(), viewGroupLoaded: jest.fn() };
      }
      return {} as any;
    });

    // Keep a reference for potential future needs, but avoid overwriting the spy
    // If specific services are needed later, extend the mockImplementation above accordingly

    routingService = new RoutingService(mockLuigi);
    navigationService = new NavigationService(mockLuigi);

    // Mock RoutingHelpers
    jest.spyOn(RoutingHelpers, 'getCurrentPath').mockReturnValue({ path: '/abc', query: 'foo=bar' });
    jest.spyOn(RoutingHelpers, 'filterNodeParams').mockReturnValue({ foo: 'bar' });
    jest.spyOn(RoutingHelpers, 'prepareSearchParamsForClient').mockReturnValue({ foo: 'bar' });

    // Mock window.addEventListener
    addEventListenerSpy = jest.spyOn(window, 'addEventListener');

    jest.spyOn(UIModule, 'updateMainContent');

    UIModule.init(mockLuigi);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe('shouldSkipRoutingForUrlPatterns', () => {
    let locationSpy: jest.SpyInstance;

    beforeEach(() => {
      locationSpy = jest.spyOn(window, 'location', 'get');
    });

    afterEach(() => {
      locationSpy.mockRestore();
      jest.restoreAllMocks();
      jest.resetAllMocks();
    });

    it('should return true if path matches default patterns', () => {
      locationSpy.mockImplementation(() => {
        return {
          href: 'http://some.url.de?access_token=bar'
        } as any;
      });

      const actual = routingService.shouldSkipRoutingForUrlPatterns();
      expect(actual).toBe(true);
    });

    it('should return true if path matches default patterns (id_token)', () => {
      locationSpy.mockImplementation(() => {
        return {
          href: 'http://some.url.de?id_token=foo'
        } as any;
      });

      const actual = routingService.shouldSkipRoutingForUrlPatterns();
      expect(actual).toBe(true);
    });

    it('should return true if path matches config patterns', () => {
      const getConfigValueSpy = (mockLuigi.getConfigValue = jest.fn().mockImplementation((key: string) => {
        if (key === 'routing.skipRoutingForUrlPatterns') {
          return ['foo_bar'];
        }
        return null;
      }));

      locationSpy.mockImplementation(() => {
        return {
          href: 'http://some.url.de?foo_bar'
        } as any;
      });

      const actual = routingService.shouldSkipRoutingForUrlPatterns();
      expect(actual).toBe(true);

      getConfigValueSpy.mockRestore();
    });

    it('should return false if path does not match patterns', () => {
      locationSpy.mockImplementation(() => {
        return {
          href: 'http://some.url.de/settings'
        } as any;
      });

      const actual = routingService.shouldSkipRoutingForUrlPatterns();
      expect(actual).toBe(false);
    });
  });

  it('should add hashchange event listener when useHashRouting is true', () => {
    mockLuigi.getConfig.mockReturnValue({ routing: { useHashRouting: true } });
    routingService.enableRouting();
    expect(addEventListenerSpy).toHaveBeenCalledWith('hashchange', expect.any(Function));
  });

  it('should not add hashchange event listener when useHashRouting is false', () => {
    mockLuigi.getConfig.mockReturnValue({ routing: { useHashRouting: false } });
    routingService.enableRouting();
    expect(addEventListenerSpy).not.toHaveBeenCalledWith('hashchange', expect.any(Function));
  });

  describe('closes modals on route change (parity with core)', () => {
    // Grabs the callback registered for the given event type via EventListenerHelpers → window.addEventListener.
    const getRegisteredListener = (type: 'hashchange' | 'popstate') => {
      const call = addEventListenerSpy.mock.calls.find((args) => args[0] === type);
      return call?.[1] as (ev: any) => Promise<void>;
    };

    beforeEach(() => {
      // Keep handleRouteChange cheap and deterministic for these tests.
      jest.spyOn(routingService, 'handleRouteChange').mockResolvedValue(undefined);
    });

    it.each([
      ['hashchange', true],
      ['popstate', false]
    ] as const)(
      'closes open modals before routing on a %s event even when showModalPathInUrl is globally false',
      async (type, useHashRouting) => {
        mockLuigi.getConfig.mockReturnValue({ routing: { useHashRouting } });
        mockLuigi.getConfigValue = jest.fn().mockReturnValue(null); // global showModalPathInUrl falsy
        routingService.enableRouting();

        // Initial load must NOT close modals – only the subsequential listener does.
        expect(mockModalService.closeModalsWithDirtyCheck).not.toHaveBeenCalled();

        const listener = getRegisteredListener(type);
        expect(listener).toBeDefined();
        await listener({});

        expect(mockModalService.closeModalsWithDirtyCheck).toHaveBeenCalledTimes(1);
        // enableRouting already ran handleRouteChange once on init; the listener runs it again.
        expect(routingService.handleRouteChange).toHaveBeenCalledTimes(2);
      }
    );

    it.each([
      ['hashchange', true],
      ['popstate', false]
    ] as const)(
      'aborts the %s route change when the unsaved-changes prompt is cancelled',
      async (type, useHashRouting) => {
        mockLuigi.getConfig.mockReturnValue({ routing: { useHashRouting } });
        mockModalService.closeModalsWithDirtyCheck.mockResolvedValueOnce(false);
        routingService.enableRouting();
        (routingService.handleRouteChange as jest.Mock).mockClear();

        const listener = getRegisteredListener(type);
        await listener({});

        expect(mockModalService.closeModalsWithDirtyCheck).toHaveBeenCalledTimes(1);
        expect(routingService.handleRouteChange).not.toHaveBeenCalled();
      }
    );

    it('still routes (dedup no-op) when showModalPathInUrl is globally true and the stack is empty', async () => {
      mockLuigi.getConfig.mockReturnValue({ routing: { useHashRouting: true } });
      mockLuigi.getConfigValue = jest.fn().mockReturnValue(true); // global showModalPathInUrl true
      routingService.enableRouting();
      (routingService.handleRouteChange as jest.Mock).mockClear();

      const listener = getRegisteredListener('hashchange');
      await expect(listener({})).resolves.toBeUndefined();

      expect(mockModalService.closeModalsWithDirtyCheck).toHaveBeenCalledTimes(1);
      expect(routingService.handleRouteChange).toHaveBeenCalledTimes(1);
    });
  });

  describe('handleRouteChange', () => {
    it('should handle route change and call navigation methods', async () => {
      (mockNavService.getCurrentNode as jest.Mock).mockReturnValue({});
      const childNode = { pathSegment: '123', viewUrl: '/some/url' };
      const rootNode = { pathSegment: 'home', children: [childNode] };
      const mockPathData = {
        nodesInPath: [{ children: [rootNode] }, rootNode, childNode],
        pathParams: {},
        rootNodes: [rootNode],
        selectedNode: { ...childNode }
      };
      const customParams = { nodeParams: { foo: 'bar' }, pathParams: {}, searchParams: { foo: 'bar' } };
      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({ isExistingRoute: true, nodesInPath: [] } as any);
      jest.spyOn(routingService, 'handlePageNotFound').mockResolvedValue(false);
      (mockNavService.getPathData as jest.Mock).mockResolvedValue(mockPathData);
      routingService.previousPathData = mockPathData;
      await routingService.handleRouteChange({ path: '/home/123', query: '' });

      expect(RoutingHelpers.filterNodeParams).toHaveBeenCalled();
      expect(mockNavService.onNodeChange).toHaveBeenCalledWith(undefined, mockPathData.selectedNode);
      expect(mockConnector.renderTopNav).toHaveBeenCalled();
      expect(mockConnector.renderLeftNav).toHaveBeenCalled();
      expect(mockConnector.renderTabNav).toHaveBeenCalled();
      expect(UIModule.updateMainContent).toHaveBeenCalledWith(
        mockPathData.selectedNode,
        mockLuigi,
        customParams,
        false,
        false,
        false,
        false
      );
    });

    it('should handle route change and call navigation methods with searchParams', async () => {
      (mockNavService.getCurrentNode as jest.Mock).mockReturnValue({});
      const childNode = { pathSegment: '123', viewUrl: '/some/url' };
      const rootNode = { pathSegment: 'home', children: [childNode] };
      const mockPathData = {
        nodesInPath: [{ children: [rootNode] }, rootNode, childNode],
        pathParams: {},
        rootNodes: [rootNode],
        selectedNode: { ...childNode }
      };
      const customParams = { nodeParams: { foo: 'bar' }, pathParams: {}, searchParams: { foo: 'bar' } };
      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({ isExistingRoute: true, nodesInPath: [] } as any);
      jest.spyOn(routingService, 'handlePageNotFound').mockResolvedValue(false);
      (mockNavService.getPathData as jest.Mock).mockResolvedValue(mockPathData);
      routingService.previousPathData = mockPathData;
      await routingService.handleRouteChange({ path: '/home/123', query: 'test=tets' });

      expect(RoutingHelpers.filterNodeParams).toHaveBeenCalled();
      expect(mockNavService.onNodeChange).toHaveBeenCalledWith(undefined, mockPathData.selectedNode);
      expect(mockConnector.renderTopNav).toHaveBeenCalled();
      expect(mockConnector.renderLeftNav).toHaveBeenCalled();
      expect(mockConnector.renderTabNav).toHaveBeenCalled();
      expect(UIModule.updateMainContent).toHaveBeenCalledWith(
        mockPathData.selectedNode,
        mockLuigi,
        customParams,
        false,
        false,
        false,
        false
      );
    });

    it('should use currentNode from getCurrentNode if pathData.selectedNode is not available', async () => {
      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({ isExistingRoute: true, nodesInPath: [] } as any);
      jest.spyOn(routingService, 'handlePageNotFound').mockResolvedValue(false);
      jest.spyOn(routingService, 'handleViewUrlMisconfigured').mockResolvedValue(false);
      (mockNavService.getCurrentNode as jest.Mock).mockReturnValue({});
      const childNode = { pathSegment: '123', viewUrl: '/some/url' };
      const rootNode = { pathSegment: 'home', children: [childNode] };
      const mockPathData = {
        nodesInPath: [{ children: [rootNode] }, rootNode, childNode],
        pathParams: {},
        rootNodes: [rootNode]
        // selectedNode is missing
      };
      const customParams = { nodeParams: { foo: 'bar' }, pathParams: {}, searchParams: { foo: 'bar' } };
      (mockNavService.getPathData as jest.Mock).mockResolvedValue(mockPathData);

      routingService.previousPathData = mockPathData;
      await routingService.handleRouteChange({ path: '/home/123', query: '' });

      expect(RoutingHelpers.filterNodeParams).toHaveBeenCalled();
      expect(mockNavService.getCurrentNode).toHaveBeenCalled();
      expect(mockNavService.onNodeChange).toHaveBeenCalledWith(undefined, {});
      expect(mockConnector.renderTopNav).toHaveBeenCalled();
      expect(mockConnector.renderLeftNav).toHaveBeenCalled();
      expect(mockConnector.renderTabNav).toHaveBeenCalled();
      expect(UIModule.updateMainContent).toHaveBeenCalledWith({}, mockLuigi, customParams, false, false, false, false);
    });

    it('should not call onNodeChange if current node has not changed', async () => {
      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({ isExistingRoute: true, nodesInPath: [] } as any);
      jest.spyOn(routingService, 'handlePageNotFound').mockResolvedValue(false);
      jest.spyOn(routingService, 'handleViewUrlMisconfigured').mockResolvedValue(false);
      (mockNavService.getCurrentNode as jest.Mock).mockReturnValue({});
      (mockLuigi.getConfig as jest.Mock).mockReturnValue({ navigation: { nodeChangeHook: () => {} } });
      const childNode = { pathSegment: '123', viewUrl: '/some/url' };
      const rootNode = { pathSegment: 'home', children: [childNode] };
      const mockPathData = {
        nodesInPath: [{ children: [rootNode] }, rootNode, childNode],
        pathParams: {},
        rootNodes: [rootNode]
      };
      (mockNavService.getPathData as jest.Mock).mockResolvedValue(mockPathData);

      routingService.previousPathData = mockPathData;
      routingService.previousNode = { pathSegment: '12' };
      await routingService.handleRouteChange({ path: '/home/123', query: '' });

      expect(RoutingHelpers.filterNodeParams).toHaveBeenCalled();
      expect(mockConnector.renderTopNav).toHaveBeenCalled();
      expect(mockConnector.renderLeftNav).toHaveBeenCalled();
      expect(mockConnector.renderTabNav).toHaveBeenCalled();
      expect(mockNavService.onNodeChange).not.toHaveBeenCalledWith(routingService.previousNode, {});
    });

    it('should handle route change and update main content', async () => {
      const featureToggleSpy = jest.spyOn(routingService, 'setFeatureToggle');

      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({ isExistingRoute: true, nodesInPath: [] } as any);
      jest.spyOn(routingService, 'handlePageNotFound').mockResolvedValue(false);
      jest.spyOn(routingService, 'handleViewUrlMisconfigured').mockResolvedValue(false);
      routingService.shouldSkipRoutingForUrlPatterns = jest.fn().mockImplementation(() => false);
      (mockNavService.getCurrentNode as jest.Mock).mockReturnValue({ nodeParams: {}, searchParams: {} });

      await routingService.handleRouteChange({ path: '/abc', query: 'foo=bar' }, false, false);

      expect(featureToggleSpy).toHaveBeenCalled();
      expect(UIModule.updateMainContent).toHaveBeenCalled();
    });

    it('should handle route change without sync and call UI module', async () => {
      const featureToggleSpy = jest.spyOn(routingService, 'setFeatureToggle');
      const fakeNode = { nodeParams: {}, viewUrl: '/some/url' };
      const customParams = { nodeParams: { foo: 'bar' }, pathParams: {}, searchParams: { foo: 'bar' } };

      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({ isExistingRoute: true, nodesInPath: [] } as any);
      jest.spyOn(routingService, 'handlePageNotFound').mockResolvedValue(false);
      routingService.shouldSkipRoutingForUrlPatterns = jest.fn().mockImplementation(() => false);
      (mockNavService.getCurrentNode as jest.Mock).mockReturnValue(fakeNode);

      await routingService.handleRouteChange({ path: '/abc', query: 'foo=bar' }, true, false);

      expect(featureToggleSpy).toHaveBeenCalled();
      expect(UIModule.updateMainContent).toHaveBeenCalledWith(
        fakeNode,
        mockLuigi,
        customParams,
        true,
        false,
        false,
        false
      );
    });

    it('should handle route change without sync and preventContextUpdate and call UI module', async () => {
      const featureToggleSpy = jest.spyOn(routingService, 'setFeatureToggle');
      const fakeNode = { nodeParams: {}, viewUrl: '/some/url' };
      const customParams = { nodeParams: { foo: 'bar' }, pathParams: {}, searchParams: { foo: 'bar' } };

      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({ isExistingRoute: true, nodesInPath: [] } as any);
      jest.spyOn(routingService, 'handlePageNotFound').mockResolvedValue(false);
      routingService.shouldSkipRoutingForUrlPatterns = jest.fn().mockImplementation(() => false);
      (mockNavService.getCurrentNode as jest.Mock).mockReturnValue(fakeNode);

      await routingService.handleRouteChange({ path: '/abc', query: 'foo=bar' }, true, true);

      expect(featureToggleSpy).toHaveBeenCalled();
      expect(UIModule.updateMainContent).toHaveBeenCalledWith(
        fakeNode,
        mockLuigi,
        customParams,
        true,
        true,
        false,
        false
      );
    });

    it('should handle route change without sync, preventContextUpdate and preserveView and call UI module', async () => {
      const featureToggleSpy = jest.spyOn(routingService, 'setFeatureToggle');
      const fakeNode = { nodeParams: {}, viewUrl: '/some/url' };
      const customParams = { nodeParams: { foo: 'bar' }, pathParams: {}, searchParams: { foo: 'bar' } };

      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({ isExistingRoute: true, nodesInPath: [] } as any);
      jest.spyOn(routingService, 'handlePageNotFound').mockResolvedValue(false);
      routingService.shouldSkipRoutingForUrlPatterns = jest.fn().mockImplementation(() => false);
      (mockNavService.getCurrentNode as jest.Mock).mockReturnValue(fakeNode);

      await routingService.handleRouteChange({ path: '/abc', query: 'foo=bar' }, true, true, true);

      expect(featureToggleSpy).toHaveBeenCalled();
      expect(UIModule.updateMainContent).toHaveBeenCalledWith(
        fakeNode,
        mockLuigi,
        customParams,
        true,
        true,
        true,
        false
      );
    });
  });

  describe('handleRouteChange with unsaved changes', () => {
    const targetUrl = 'http://localhost/target?foo=bar';
    const oldUrl = 'http://localhost/current?modal=/edit';
    const targetState = { route: 'target' };
    let pushStateSpy: jest.SpyInstance;
    let replaceStateSpy: jest.SpyInstance;
    let continueRoutingSpy: jest.SpyInstance;

    beforeEach(() => {
      jest.spyOn(window, 'location', 'get').mockReturnValue({ href: targetUrl } as Location);
      jest.spyOn(history, 'state', 'get').mockReturnValue(targetState);
      pushStateSpy = jest.spyOn(history, 'pushState').mockImplementation(() => {});
      replaceStateSpy = jest.spyOn(history, 'replaceState').mockImplementation(() => {});
      // Stop after the dirty check; rendering is covered by the tests above.
      continueRoutingSpy = jest.spyOn(routingService, 'shouldSkipRoutingForUrlPatterns').mockReturnValue(true);
      mockDirtyStatusService.shouldShowUnsavedChangesModal.mockReturnValue(true);
      mockDirtyStatusService.unsavedChanges.persistUrl = oldUrl;
    });

    it('restores the current URL while waiting and resumes with the target URL and state after approval', async () => {
      let confirm!: () => void;
      mockDirtyStatusService.getUnsavedChangesModalPromise.mockReturnValue(
        new Promise<void>((resolve) => {
          confirm = resolve;
        })
      );

      const routing = routingService.handleRouteChange({ path: '/target', query: 'foo=bar' });

      expect(mockDirtyStatusService.getUnsavedChangesModalPromise).toHaveBeenCalledWith();
      expect(pushStateSpy).toHaveBeenCalledWith(targetState, '', oldUrl);
      expect(replaceStateSpy).not.toHaveBeenCalled();
      expect(continueRoutingSpy).not.toHaveBeenCalled();

      confirm();
      await routing;

      expect(replaceStateSpy).toHaveBeenCalledWith(targetState, '', targetUrl);
      expect(continueRoutingSpy).toHaveBeenCalledTimes(1);
    });

    it('keeps the restored URL and does not continue routing after dismissal', async () => {
      mockDirtyStatusService.getUnsavedChangesModalPromise.mockRejectedValueOnce(new Error('cancelled'));

      await routingService.handleRouteChange({ path: '/target', query: 'foo=bar' });

      expect(pushStateSpy).toHaveBeenCalledWith(targetState, '', oldUrl);
      expect(replaceStateSpy).not.toHaveBeenCalled();
      expect(continueRoutingSpy).not.toHaveBeenCalled();
      expect(mockNavService.getPathData).not.toHaveBeenCalled();
      expect(UIModule.updateMainContent).not.toHaveBeenCalled();
    });

    it('confirms and resumes even if no previous URL was persisted', async () => {
      mockDirtyStatusService.unsavedChanges.persistUrl = null;

      await routingService.handleRouteChange({ path: '/target', query: 'foo=bar' });

      expect(pushStateSpy).not.toHaveBeenCalled();
      expect(mockDirtyStatusService.getUnsavedChangesModalPromise).toHaveBeenCalledWith();
      expect(replaceStateSpy).toHaveBeenCalledWith(targetState, '', targetUrl);
      expect(continueRoutingSpy).toHaveBeenCalledTimes(1);
    });

    it('continues without touching history when there are no unsaved changes', async () => {
      mockDirtyStatusService.shouldShowUnsavedChangesModal.mockReturnValue(false);

      await routingService.handleRouteChange({ path: '/target', query: 'foo=bar' });

      expect(mockDirtyStatusService.getUnsavedChangesModalPromise).not.toHaveBeenCalled();
      expect(pushStateSpy).not.toHaveBeenCalled();
      expect(replaceStateSpy).not.toHaveBeenCalled();
      expect(continueRoutingSpy).toHaveBeenCalledTimes(1);
    });
  });

  describe('checkInvalidateCache', () => {
    it('should invalidate cache when path has changed', () => {
      const oldPathData = {
        nodesInPath: [{ pathSegment: 'home' }, { pathSegment: 'dashboard' }],
        rootNodes: [{ children: [{ pathSegment: 'home' }] }],
        pathParams: {}
      };
      const newPathData = {
        nodesInPath: [{ pathSegment: 'home' }, { pathSegment: 'projects' }],
        rootNodes: [{ children: [{ pathSegment: 'home' }] }],
        pathParams: {}
      };
      routingService.previousPathData = oldPathData;
      routingService.checkInvalidateCache(oldPathData, '/home/projects');
      expect(mockNodeDataManagementService.deleteNodesRecursively).not.toHaveBeenCalled();
    });
    it('should not invalidate cache when path has not changed', () => {
      const oldPathData = {
        nodesInPath: [{ pathSegment: 'home' }, { pathSegment: ':id' }],
        rootNodes: [{ children: [{ pathSegment: 'home' }] }],
        pathParams: { id: 'luigi' }
      };
      routingService.previousPathData = oldPathData;
      routingService.checkInvalidateCache(oldPathData, '/home/123');
      RoutingHelpers.isDynamicNode = jest.fn().mockReturnValue(true);
      RoutingHelpers.getDynamicNodeValue = jest.fn().mockReturnValue('123');
      expect(mockNodeDataManagementService.deleteNodesRecursively).toHaveBeenCalled();
    });
  });

  describe('appendModalDataToUrl', () => {
    let locationSpy: jest.SpyInstance;
    let historyPushSpy: jest.SpyInstance;
    let historyReplaceSpy: jest.SpyInstance;
    let mockUrl: any;

    beforeEach(() => {
      locationSpy = jest.spyOn(window, 'location', 'get');

      // ensure pushState/replaceState are mockable
      historyPushSpy = jest.spyOn(window.history, 'pushState').mockImplementation(() => {});
      historyReplaceSpy = jest.spyOn(window.history, 'replaceState').mockImplementation(() => {});
      mockUrl = {
        href: 'http://localhost/#/home',
        hash: '#/home',
        pathname: '/home',
        search: '',
        toString: () => 'http://localhost/#/home'
      };
      jest.spyOn(global, 'URL').mockImplementation((url: string | URL, base?: string | URL) => {
        let hrefStr = typeof url === 'string' ? url : url.toString();
        return {
          ...mockUrl,
          href: hrefStr,
          hash: mockUrl.hash,
          pathname: mockUrl.pathname,
          search: mockUrl.search
        } as any;
      });

      jest.spyOn(RoutingHelpers, 'getHashQueryParamSeparator').mockReturnValue('?');
      jest.spyOn(RoutingHelpers, 'getQueryParams').mockReturnValue({});
      jest.spyOn(RoutingHelpers, 'getModalViewParamName').mockReturnValue('modalPath');
      jest.spyOn(RoutingHelpers, 'getURLWithoutModalData').mockReturnValue('');
      jest.spyOn(RoutingHelpers, 'handleHistoryState').mockImplementation((state, path) => ({ ...state, path }));
      jest.spyOn(RoutingHelpers, 'encodeParams').mockImplementation((params: Record<string, any>) => {
        return Object.entries(params)
          .map(([k, v]) => `${k}=${encodeURIComponent(v as string)}`)
          .join('&');
      });
    });

    afterEach(() => {
      jest.restoreAllMocks();
      jest.resetAllMocks();
    });

    it('should update hash and push state when hashRoutingActive and modalPath changes', () => {
      locationSpy.mockImplementation(
        () =>
          ({
            ...mockUrl,
            hash: '#/home'
          }) as any
      );
      jest.spyOn(mockLuigi, 'getConfigValue').mockReturnValue(true); // hashRoutingActive
      jest.spyOn(RoutingHelpers, 'getQueryParams').mockReturnValue({ modalPath: 'oldPath' });

      routingService.appendModalDataToUrl('newPath', { title: 'bar' });

      expect(RoutingHelpers.getQueryParams).toHaveBeenCalledWith(mockLuigi);
      expect(RoutingHelpers.getModalViewParamName).toHaveBeenCalledWith(mockLuigi);
      expect(RoutingHelpers.encodeParams).toHaveBeenCalledWith({
        modalPath: 'newPath',
        modalPathParams: JSON.stringify({ title: 'bar' })
      });
      expect(historyPushSpy).toHaveBeenCalled();
    });

    it('should update search and push state when not hashRoutingActive and modalPath changes', () => {
      locationSpy.mockImplementation(
        () =>
          ({
            ...mockUrl,
            search: ''
          }) as any
      );
      jest.spyOn(mockLuigi, 'getConfigValue').mockReturnValue(false); // hashRoutingActive
      jest.spyOn(RoutingHelpers, 'getQueryParams').mockReturnValue({ modalPath: 'oldPath' });

      routingService.appendModalDataToUrl('newPath', { title: 'bar' });

      expect(RoutingHelpers.encodeParams).toHaveBeenCalledWith({
        modalPath: 'newPath',
        modalPathParams: JSON.stringify({ title: 'bar' })
      });
      expect(historyPushSpy).toHaveBeenCalled();
    });

    it('should replace and push state when modalPath does not change (hashRoutingActive)', () => {
      locationSpy.mockImplementation(
        () =>
          ({
            ...mockUrl,
            hash: '#/home'
          }) as any
      );
      jest.spyOn(mockLuigi, 'getConfigValue').mockReturnValue(true); // hashRoutingActive
      jest.spyOn(RoutingHelpers, 'getQueryParams').mockReturnValue({ modalPath: 'samePath' });

      routingService.appendModalDataToUrl('samePath', { title: 'bar' });

      expect(historyReplaceSpy).toHaveBeenCalled();
      expect(historyPushSpy).toHaveBeenCalled();
    });

    it('should replace and push state when modalPath does not change (not hashRoutingActive)', () => {
      locationSpy.mockImplementation(
        () =>
          ({
            ...mockUrl,
            search: ''
          }) as any
      );
      jest.spyOn(mockLuigi, 'getConfigValue').mockReturnValue(true);
      jest.spyOn(RoutingHelpers, 'getQueryParams').mockReturnValue({ modalPath: 'samePath' });

      routingService.appendModalDataToUrl('samePath', { title: 'bar' });

      expect(historyReplaceSpy).toHaveBeenCalled();
      expect(historyPushSpy).toHaveBeenCalled();
    });

    it('should add modalPathParams with the bookmarkable settings', () => {
      locationSpy.mockImplementation(
        () =>
          ({
            ...mockUrl,
            hash: '#/home'
          }) as any
      );
      jest.spyOn(mockLuigi, 'getConfigValue').mockReturnValue(true); // hashRoutingActive
      jest.spyOn(RoutingHelpers, 'getQueryParams').mockReturnValue({});

      // openAsModal always sets at least title + size, so appendModalDataToUrl never
      // receives empty modalParams in practice.
      routingService.appendModalDataToUrl('newPath', { title: 'My Modal', size: 'l' });

      expect(RoutingHelpers.encodeParams).toHaveBeenCalledWith({
        modalPath: 'newPath',
        modalPathParams: JSON.stringify({ size: 'l', title: 'My Modal' })
      });
      expect(historyPushSpy).toHaveBeenCalled();
    });
  });

  describe('append and remove modal data from URL using hash/path routing', () => {
    const modalPath = encodeURIComponent('/project-modal');
    const modalParams = { title: 'world' };
    const params = {
      '~luigi': 'mario'
    };
    const modalParamName = 'mySpecialModal';
    let locationSpy: jest.SpyInstance;

    beforeEach(() => {
      locationSpy = jest.spyOn(window, 'location', 'get');
      // make history functions jest.fn so we can assert
      // assign directly to ensure they are mock functions
      // @ts-ignore
      window.history.replaceState = jest.fn();
      // @ts-ignore
      window.history.pushState = jest.fn();

      jest.spyOn(RoutingHelpers, 'getModalPathFromPath').mockReturnValue(modalPath);
      jest.spyOn(RoutingHelpers, 'getModalViewParamName').mockReturnValue(modalParamName);

      jest
        .spyOn(navigationService, 'extractDataFromPath')
        .mockResolvedValue({ nodeObject: {} as any, pathData: {} as any });
      jest.spyOn(RoutingHelpers, 'getQueryParams').mockImplementation(() => ({ ...params }));
      jest.spyOn(RoutingHelpers, 'getHashQueryParamSeparator').mockReturnValue('?');
    });

    afterEach(() => {
      locationSpy.mockRestore();
      jest.restoreAllMocks();
      jest.resetAllMocks();
      jest.clearAllMocks();
    });

    it('append modal data to url with hash routing', () => {
      // jest.spyOn(RoutingHelpers, 'getQueryParams').mockReturnValue(params);
      locationSpy.mockImplementation(() => {
        return {
          href: 'http://some.url.de/#/settings',
          hash: '#/settings'
        } as any;
      });
      window.state = {};
      mockLuigi.getConfigValue = jest.fn().mockImplementation((key: string) => {
        if (key === 'routing.useHashRouting') return true;
        return null;
      });
      const historyState = {
        modalHistoryLength: 1,
        historygap: 1,
        pathBeforeHistory: '/settings'
      };
      jest.spyOn(RoutingHelpers, 'handleHistoryState').mockReturnValue(historyState);

      routingService.appendModalDataToUrl(modalPath, modalParams);

      expect(window.history.pushState).toHaveBeenCalledWith(
        historyState,
        '',
        'http://some.url.de/#/settings?~luigi=mario&mySpecialModal=%252Fproject-modal&mySpecialModalParams=%7B%22title%22%3A%22world%22%7D'
      );
    });

    it('append modal data to url with path routing', () => {
      mockLuigi.getConfigValue = jest.fn().mockImplementation((key: string) => {
        if (key === 'routing.useHashRouting') return false;
        return null;
      });
      locationSpy.mockImplementation(
        () =>
          ({
            href: 'http://some.url.de/settings',
            hash: '',
            origin: 'http://some.url.de',
            pathname: '/settings',
            search: ''
          }) as any
      );
      window.state = {};
      const historyState = {
        modalHistoryLength: 1,
        historygap: 1,
        pathBeforeHistory: '/settings'
      };
      jest.spyOn(RoutingHelpers, 'handleHistoryState').mockReturnValue(historyState);

      routingService.appendModalDataToUrl(modalPath, modalParams);

      expect(window.history.pushState).toHaveBeenCalledWith(
        historyState,
        '',
        'http://some.url.de/settings?~luigi=mario&mySpecialModal=%252Fproject-modal&mySpecialModalParams=%7B%22title%22%3A%22world%22%7D'
      );
    });

    it('remove modal data from url with hash routing', () => {
      jest.spyOn(RoutingHelpers, 'getQueryParams').mockImplementation(() => ({
        '~luigi': 'mario',
        mySpecialModal: modalPath,
        mySpecialModalParams: JSON.stringify(modalParams)
      }));
      locationSpy.mockImplementation(() => {
        return {
          href: 'http://some.url.de/#/settings?~luigi=mario&mySpecialModal=%252Fproject-modal&mySpecialModalParams=%7B%22title%22%3A%22world%22%7D',
          hash: '#/settings?~luigi=mario&mySpecialModal=%252Fproject-modal&mySpecialModalParams=%7B%22title%22%3A%22world%22%7D'
        } as any;
      });
      window.state = {};
      mockLuigi.getConfigValue = jest.fn().mockImplementation((key: string) => {
        if (key === 'routing.useHashRouting') return true;
        return null;
      });

      routingService.removeModalDataFromUrl(false);

      expect(window.history.pushState).toHaveBeenCalledWith({}, '', 'http://some.url.de/#/settings?~luigi=mario');
    });

    it('remove modal data from url with path routing', () => {
      locationSpy.mockImplementation(() => {
        return {
          href: 'http://some.url.de/settings?~luigi=mario&mySpecialModal=%252Fproject-modal&mySpecialModalParams=%7B%22title%22%3A%22world%22%7D'
        } as any;
      });
      window.state = {};
      mockLuigi.getConfigValue = jest.fn().mockImplementation((key: string) => {
        if (key === 'routing.useHashRouting') return false;
        return null;
      });

      routingService.removeModalDataFromUrl(false);

      expect(window.history.pushState).toHaveBeenCalledWith({}, '', 'http://some.url.de/settings?~luigi=mario');
    });
  });

  describe('updateModalDataInUrl', () => {
    let locationSpy: jest.SpyInstance;
    const modalPath = encodeURIComponent('/project-modal');
    const modalParams = { title: 'world' };
    const params = {
      '~luigi': 'mario'
    };
    const modalParamName = 'mySpecialModal';
    beforeEach(() => {
      locationSpy = jest.spyOn(window, 'location', 'get');
      // ensure pushState/replaceState are mock functions
      // @ts-ignore
      window.history.replaceState = jest.fn();
      // @ts-ignore
      window.history.pushState = jest.fn();
      jest.spyOn(RoutingHelpers, 'getModalViewParamName').mockReturnValue('mySpecialModal');

      jest
        .spyOn(navigationService, 'extractDataFromPath')
        .mockResolvedValue({ nodeObject: {} as any, pathData: {} as any });
    });

    afterEach(() => {
      jest.restoreAllMocks();
      jest.resetAllMocks();
      locationSpy.mockRestore();
    });

    it('should update modal data in url when hash routing is active', () => {
      locationSpy.mockImplementation(() => {
        return {
          href: 'http://some.url.de/#/settings?mySpecialModal=%252Fproject-modal',
          hash: '#/settings?mySpecialModal=%252Fproject-modal'
        } as any;
      });
      Object.defineProperty(window.history, 'state', { value: { foo: 'bar' }, configurable: true });
      mockLuigi.getConfigValue = jest.fn().mockImplementation((key: string) => {
        if (key === 'routing.useHashRouting') return true;
        return null;
      });

      routingService.updateModalDataInUrl(modalPath, modalParams, false);

      expect(window.history.replaceState).toHaveBeenCalledWith(
        { foo: 'bar' },
        '',
        'http://some.url.de/#/settings?mySpecialModal=%252Fproject-modal&mySpecialModalParams=%7B%22title%22%3A%22world%22%7D'
      );
    });

    it('should not write closebtn_data_testid to the url (regression for #5508 modal update)', () => {
      locationSpy.mockImplementation(() => {
        return {
          href: 'http://some.url.de/#/settings?mySpecialModal=%252Fproject-modal',
          hash: '#/settings?mySpecialModal=%252Fproject-modal'
        } as any;
      });
      Object.defineProperty(window.history, 'state', { value: { foo: 'bar' }, configurable: true });
      mockLuigi.getConfigValue = jest.fn().mockImplementation((key: string) => {
        if (key === 'routing.useHashRouting') return true;
        return null;
      });

      routingService.updateModalDataInUrl(
        modalPath,
        { title: 'world', closebtn_data_testid: 'lui-modal-index-0' } as any,
        false
      );

      // the serialized modalParams must contain only the bookmarkable 'title', not closebtn_data_testid
      expect(window.history.replaceState).toHaveBeenCalledWith(
        { foo: 'bar' },
        '',
        'http://some.url.de/#/settings?mySpecialModal=%252Fproject-modal&mySpecialModalParams=%7B%22title%22%3A%22world%22%7D'
      );
    });

    it('should update modal data in url when path routing is active', () => {
      locationSpy.mockImplementation(() => {
        return {
          href: 'http://some.url.de/settings?mySpecialModal=%252Fproject-modal',
          hash: '#/settings?mySpecialModal=%252Fproject-modal'
        } as any;
      });
      Object.defineProperty(window.history, 'state', { value: { foo: 'bar' }, configurable: true });
      mockLuigi.getConfigValue = jest.fn().mockImplementation((key: string) => {
        if (key === 'routing.useHashRouting') return false;
        return null;
      });

      routingService.updateModalDataInUrl(modalPath, modalParams, false);

      expect(window.history.replaceState).toHaveBeenCalledWith(
        { foo: 'bar' },
        '',
        'http://some.url.de/settings?mySpecialModal=%252Fproject-modal&mySpecialModalParams=%7B%22title%22%3A%22world%22%7D'
      );
    });

    it('should update modal data in url when modalParams change', () => {
      locationSpy.mockImplementation(() => {
        return {
          href: 'http://some.url.de/settings?mySpecialModal=%252Fproject-modal&mySpecialModalParams=%7B%22title%22%3A%22world%22%7D',
          hash: '#/settings?mySpecialModal=%252Fproject-modal&mySpecialModalParams=%7B%22title%22%3A%22world%22%7D'
        } as any;
      });
      Object.defineProperty(window.history, 'state', { value: { foo: 'bar' }, configurable: true });
      mockLuigi.getConfigValue = jest.fn().mockImplementation((key: string) => {
        if (key === 'routing.useHashRouting') return false;
        return null;
      });

      const newModalParams = { title: 'universe' };
      routingService.updateModalDataInUrl(modalPath, newModalParams, false);

      expect(window.history.replaceState).toHaveBeenCalledWith(
        { foo: 'bar' },
        '',
        'http://some.url.de/settings?mySpecialModal=%252Fproject-modal&mySpecialModalParams=%7B%22title%22%3A%22universe%22%7D'
      );
    });

    it('should remove previous modal data when it is not in updated modal data', () => {
      const mockModelSettings = { title: 'world' } as ModalSettings;
      routingService.modalSettings = mockModelSettings;
      locationSpy.mockImplementation(() => {
        return {
          href: 'http://some.url.de/settings?mySpecialModal=%252Fproject-modal&mySpecialModalParams=%7B%22title%22%3A%22world%22%7D',
          hash: '#/settings?mySpecialModal=%252Fproject-modal&mySpecialModalParams=%7B%22title%22%3A%22world%22%7D'
        } as any;
      });
      Object.defineProperty(window.history, 'state', { value: { foo: 'bar' }, configurable: true });
      mockLuigi.getConfigValue = jest.fn().mockImplementation((key: string) => {
        if (key === 'routing.useHashRouting') return false;
        return null;
      });

      const newModalParams: ModalSettings = { size: 's' };
      routingService.updateModalDataInUrl(modalPath, newModalParams, false);

      expect(window.history.replaceState).toHaveBeenCalledWith(
        { foo: 'bar' },
        '',
        'http://some.url.de/settings?mySpecialModal=%252Fproject-modal&mySpecialModalParams=%7B%22size%22%3A%22s%22%7D'
      );
    });
  });

  describe('showPageNotFoundError()', () => {
    const pathToRedirect = '/go/here';
    const redirectPathFromNotFoundHandler = '/go/there';
    const notFoundPath = '/this/does/not/exist';

    it('should navigate to redirect path', async () => {
      const handleRouteChangeSpy = jest.spyOn(routingService, 'handleRouteChange');
      const handleNavigationRequestSpy = jest.spyOn(mockNavService, 'handleNavigationRequest');

      jest.spyOn(mockLuigi, 'getConfigValue').mockReturnValue(null);

      await routingService.showPageNotFoundError(pathToRedirect, notFoundPath);

      expect(handleRouteChangeSpy).not.toHaveBeenCalled();
      expect(handleNavigationRequestSpy).toHaveBeenCalledWith({ path: pathToRedirect });
    });

    it('should navigate to path specified by custom handler', async () => {
      const handleRouteChangeSpy = jest.spyOn(routingService, 'handleRouteChange');
      const handleNavigationRequestSpy = jest.spyOn(mockNavService, 'handleNavigationRequest');
      const custom = {
        handler: () => {
          return {
            redirectTo: redirectPathFromNotFoundHandler
          };
        }
      };

      jest.spyOn(mockLuigi, 'getConfigValue').mockReturnValue(custom.handler);

      await routingService.showPageNotFoundError(pathToRedirect, notFoundPath);

      expect(handleRouteChangeSpy).not.toHaveBeenCalled();
      expect(handleNavigationRequestSpy).toHaveBeenCalledWith({ path: redirectPathFromNotFoundHandler });
    });

    it('should do nothing if ignoreLuigiErrorHandling is implemented by the custom handler', async () => {
      const handleRouteChangeSpy = jest.spyOn(routingService, 'handleRouteChange');
      const handleNavigationRequestSpy = jest.spyOn(mockNavService, 'handleNavigationRequest');
      const showRouteNotFoundAlertSpy = jest.spyOn(RoutingHelpers, 'showRouteNotFoundAlert');
      const custom = {
        handler: () => {
          return {
            ignoreLuigiErrorHandling: true
          };
        }
      };

      jest.spyOn(mockLuigi, 'getConfigValue').mockReturnValue(custom.handler);

      await routingService.showPageNotFoundError(pathToRedirect, notFoundPath);

      expect(handleRouteChangeSpy).not.toHaveBeenCalled();
      expect(handleNavigationRequestSpy).not.toHaveBeenCalled();
      expect(showRouteNotFoundAlertSpy).not.toHaveBeenCalled();
    });

    it('should handle route change if all params are implemented by the custom handler', async () => {
      const handleRouteChangeSpy = jest.spyOn(routingService, 'handleRouteChange');
      const handleNavigationRequestSpy = jest.spyOn(mockNavService, 'handleNavigationRequest');
      const showRouteNotFoundAlertSpy = jest.spyOn(RoutingHelpers, 'showRouteNotFoundAlert');
      const custom = {
        handler: () => {
          return {
            ignoreLuigiErrorHandling: false,
            keepURL: true,
            path: notFoundPath,
            redirectTo: redirectPathFromNotFoundHandler
          };
        }
      };

      jest.spyOn(mockLuigi, 'getConfigValue').mockReturnValue(custom.handler);
      mockLuigi.getConfig.mockReturnValue({ routing: { useHashRouting: false } });
      routingService.shouldSkipRoutingForUrlPatterns = jest.fn().mockImplementation(() => true);

      await routingService.showPageNotFoundError(pathToRedirect, notFoundPath);

      expect(handleRouteChangeSpy).toHaveBeenCalledWith({ path: redirectPathFromNotFoundHandler, query: 'foo=bar' });
      expect(handleNavigationRequestSpy).not.toHaveBeenCalled();
      expect(showRouteNotFoundAlertSpy).not.toHaveBeenCalled();
    });

    it('should trigger showRouteNotFoundAlert when path is missing in the custom handler', async () => {
      const handleRouteChangeSpy = jest.spyOn(routingService, 'handleRouteChange');
      const handleNavigationRequestSpy = jest.spyOn(mockNavService, 'handleNavigationRequest');
      const showRouteNotFoundAlertSpy = jest.spyOn(RoutingHelpers, 'showRouteNotFoundAlert');
      const custom = {
        handler: () => {
          return {
            ignoreLuigiErrorHandling: false,
            keepURL: false,
            path: undefined,
            redirectTo: undefined
          };
        }
      };

      jest.spyOn(mockLuigi, 'getConfigValue').mockReturnValue(custom.handler);
      mockLuigi.getConfig.mockReturnValue({ routing: { useHashRouting: false } });
      routingService.shouldSkipRoutingForUrlPatterns = jest.fn().mockImplementation(() => true);

      await routingService.showPageNotFoundError(pathToRedirect, notFoundPath);

      expect(handleRouteChangeSpy).not.toHaveBeenCalled();
      expect(showRouteNotFoundAlertSpy).toHaveBeenCalled();
      expect(handleNavigationRequestSpy).toHaveBeenCalled();
    });
  });

  describe('handleViewUrlMisconfigured', () => {
    let showRouteNotFoundAlertSpy: jest.SpyInstance;
    let getDefaultChildNodeSpy: jest.SpyInstance;

    beforeEach(() => {
      showRouteNotFoundAlertSpy = jest.spyOn(RoutingHelpers, 'showRouteNotFoundAlert').mockImplementation(() => {});
      getDefaultChildNodeSpy = jest.spyOn(RoutingHelpers, 'getDefaultChildNode').mockResolvedValue('/home');
      mockNavService.getPathData.mockResolvedValue({
        rootNodes: [],
        pathParams: {},
        matchedPath: '/',
        nodesInPath: [{ pathSegment: 'home' }]
      });
    });

    it('should return false if node is a compound', async () => {
      const node = { compound: {}, children: undefined, intendToHaveEmptyViewUrl: false } as any;
      const result = await routingService.handleViewUrlMisconfigured(node, '', {} as any, '/test');
      expect(result).toBe(false);
    });

    it('should return false if viewUrl is not empty', async () => {
      const node = { compound: undefined, children: undefined, intendToHaveEmptyViewUrl: false } as any;
      const result = await routingService.handleViewUrlMisconfigured(node, '/some/url', {} as any, '/test');
      expect(result).toBe(false);
    });

    it('should return false if node has children', async () => {
      const node = {
        compound: undefined,
        children: [{ pathSegment: 'child' }],
        intendToHaveEmptyViewUrl: false
      } as any;
      const result = await routingService.handleViewUrlMisconfigured(node, '', {} as any, '/test');
      expect(result).toBe(false);
    });

    it('should return false if intendToHaveEmptyViewUrl is true', async () => {
      const node = { compound: undefined, children: undefined, intendToHaveEmptyViewUrl: true } as any;
      const result = await routingService.handleViewUrlMisconfigured(node, '', {} as any, '/test');
      expect(result).toBe(false);
    });

    it('should return true and redirect when viewUrl is misconfigured and no previous path data', async () => {
      const node = { compound: undefined, children: undefined, intendToHaveEmptyViewUrl: false } as any;
      const result = await routingService.handleViewUrlMisconfigured(node, '', undefined as any, '/test');

      expect(result).toBe(true);
      expect(mockNavService.getPathData).toHaveBeenCalledWith('/');
      expect(getDefaultChildNodeSpy).toHaveBeenCalled();
      expect(showRouteNotFoundAlertSpy).toHaveBeenCalledWith('/test', false, expect.anything());
      expect(mockNavService.handleNavigationRequest).toHaveBeenCalledWith({ path: '/home' });
    });

    it('should return true and redirect when previous path data has no viewUrl and no compound', async () => {
      const node = { compound: undefined, children: undefined, intendToHaveEmptyViewUrl: false } as any;
      const previousPathData = {
        selectedNode: { viewUrl: undefined, compound: undefined },
        rootNodes: [],
        pathParams: {},
        matchedPath: ''
      } as any;
      const result = await routingService.handleViewUrlMisconfigured(node, '', previousPathData, '/test');

      expect(result).toBe(true);
      expect(showRouteNotFoundAlertSpy).toHaveBeenCalledWith('/test', false, expect.anything());
      expect(mockNavService.handleNavigationRequest).toHaveBeenCalledWith({ path: '/home' });
    });

    it('should return true without redirect when previous path data has a viewUrl', async () => {
      const node = { compound: undefined, children: undefined, intendToHaveEmptyViewUrl: false } as any;
      const previousPathData = {
        selectedNode: { viewUrl: '/prev/view' },
        rootNodes: [],
        pathParams: {},
        matchedPath: ''
      } as any;
      const result = await routingService.handleViewUrlMisconfigured(node, '', previousPathData, '/test');

      expect(result).toBe(true);
      expect(showRouteNotFoundAlertSpy).not.toHaveBeenCalled();
      expect(mockNavService.handleNavigationRequest).not.toHaveBeenCalled();
    });

    it('should return true without redirect when previous path data has a compound node', async () => {
      const node = { compound: undefined, children: undefined, intendToHaveEmptyViewUrl: false } as any;
      const previousPathData = {
        selectedNode: { viewUrl: undefined, compound: {} },
        rootNodes: [],
        pathParams: {},
        matchedPath: ''
      } as any;
      const result = await routingService.handleViewUrlMisconfigured(node, '', previousPathData, '/test');

      expect(result).toBe(true);
      expect(showRouteNotFoundAlertSpy).not.toHaveBeenCalled();
      expect(mockNavService.handleNavigationRequest).not.toHaveBeenCalled();
    });

    it('should log a warning when misconfiguration is detected', async () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation();
      const node = { compound: undefined, children: undefined, intendToHaveEmptyViewUrl: false } as any;
      await routingService.handleViewUrlMisconfigured(node, '', undefined as any, '/test');

      expect(warnSpy).toHaveBeenCalledWith(
        "The intended target route can't be accessed since it has neither a viewUrl nor children. This is most likely a misconfiguration."
      );
    });

    it('should return false for whitespace-only viewUrl when node has children', async () => {
      const node = { compound: undefined, children: [{ pathSegment: 'a' }], intendToHaveEmptyViewUrl: false } as any;
      const result = await routingService.handleViewUrlMisconfigured(node, '   ', {} as any, '/test');
      expect(result).toBe(false);
    });

    it('should treat whitespace-only viewUrl as empty', async () => {
      const node = { compound: undefined, children: undefined, intendToHaveEmptyViewUrl: false } as any;
      const result = await routingService.handleViewUrlMisconfigured(node, '   ', undefined as any, '/test');
      expect(result).toBe(true);
    });

    it('should respect ignoreLuigiErrorHandling from pageNotFoundHandler', async () => {
      const node = { compound: undefined, children: undefined, intendToHaveEmptyViewUrl: false } as any;
      jest.spyOn(mockLuigi, 'getConfigValue').mockReturnValue((notFoundPath: string, isAnyPathMatched: boolean) => {
        return { ignoreLuigiErrorHandling: true };
      });

      const result = await routingService.handleViewUrlMisconfigured(node, '', undefined as any, '/test');

      expect(result).toBe(true);
      expect(showRouteNotFoundAlertSpy).not.toHaveBeenCalled();
      expect(mockNavService.handleNavigationRequest).not.toHaveBeenCalled();
    });

    it('should respect redirectTo from pageNotFoundHandler', async () => {
      const node = { compound: undefined, children: undefined, intendToHaveEmptyViewUrl: false } as any;
      jest.spyOn(mockLuigi, 'getConfigValue').mockReturnValue((notFoundPath: string, isAnyPathMatched: boolean) => {
        return { redirectTo: '/404', keepURL: false };
      });

      const result = await routingService.handleViewUrlMisconfigured(node, '', undefined as any, '/test');

      expect(result).toBe(true);
      expect(showRouteNotFoundAlertSpy).not.toHaveBeenCalled();
      expect(mockNavService.handleNavigationRequest).toHaveBeenCalledWith({ path: '/404' });
    });

    it('should pass isAnyPathMatched=false to showPageNotFoundError', async () => {
      const node = { compound: undefined, children: undefined, intendToHaveEmptyViewUrl: false } as any;
      const showPageNotFoundErrorSpy = jest.spyOn(routingService, 'showPageNotFoundError');

      const result = await routingService.handleViewUrlMisconfigured(node, '', undefined as any, '/some/path');

      expect(result).toBe(true);
      expect(showPageNotFoundErrorSpy).toHaveBeenCalledWith('/home', '/some/path', false);
    });
  });

  describe('handleRouteChange - nav re-rendering on blocked route', () => {
    it('should re-render left and tab nav when handleViewUrlMisconfigured blocks the route', async () => {
      const emptyViewUrlNode = {
        pathSegment: 'emptyViewUrl',
        viewUrl: '',
        compound: undefined,
        children: undefined,
        intendToHaveEmptyViewUrl: false
      };
      const mockPathData = {
        nodesInPath: [{ pathSegment: 'home' }, emptyViewUrlNode],
        pathParams: {},
        rootNodes: [{ pathSegment: 'home' }],
        selectedNode: emptyViewUrlNode
      };
      (mockNavService.getPathData as jest.Mock).mockResolvedValue(mockPathData);
      (mockNavService.getCurrentNode as jest.Mock).mockReturnValue(emptyViewUrlNode);
      (mockNavService.getLeftNavData as jest.Mock).mockResolvedValue({ items: [] });
      (mockNavService.getTabNavData as jest.Mock).mockResolvedValue({ items: [] });
      jest.spyOn(RoutingHelpers, 'getPageNotFoundRedirectResult').mockReturnValue({});

      routingService.previousPathData = {
        selectedNode: { viewUrl: '/prev/url' },
        rootNodes: [],
        pathParams: {},
        matchedPath: '/prev',
        nodesInPath: [{ pathSegment: 'prev' }]
      } as any;

      await routingService.handleRouteChange({ path: '/home/emptyViewUrl', query: '' });

      expect(mockConnector.renderLeftNav).toHaveBeenCalled();
      expect(mockConnector.renderTabNav).toHaveBeenCalled();
      expect(mockConnector.renderTopNav).not.toHaveBeenCalled();
      expect(UIModule.updateMainContent).not.toHaveBeenCalled();
    });

    it('should re-render left and tab nav when handlePageNotFound blocks the route', async () => {
      const mockPathData = {
        nodesInPath: [{ pathSegment: 'home' }],
        pathParams: {},
        rootNodes: [{ pathSegment: 'home' }],
        selectedNode: { pathSegment: 'home', viewUrl: '/some/url' },
        matchedPath: '/home',
        isExistingRoute: false
      };
      (mockNavService.getPathData as jest.Mock).mockResolvedValue(mockPathData);
      (mockNavService.getCurrentNode as jest.Mock).mockReturnValue(mockPathData.selectedNode);
      (mockNavService.getLeftNavData as jest.Mock).mockResolvedValue({ items: [] });
      (mockNavService.getTabNavData as jest.Mock).mockResolvedValue({ items: [] });
      jest.spyOn(RoutingHelpers, 'isExistingRoute').mockReturnValue(false);
      jest.spyOn(RoutingHelpers, 'getPageNotFoundRedirectResult').mockReturnValue({});

      routingService.previousPathData = mockPathData as any;

      await routingService.handleRouteChange({ path: '/home/nonexistent', query: '' });

      expect(mockConnector.renderLeftNav).toHaveBeenCalled();
      expect(mockConnector.renderTabNav).toHaveBeenCalled();
      expect(mockConnector.renderTopNav).not.toHaveBeenCalled();
      expect(UIModule.updateMainContent).not.toHaveBeenCalled();
    });

    it('should not re-render nav when route is not blocked', async () => {
      const childNode = { pathSegment: 'settings', viewUrl: '/some/url' };
      const mockPathData = {
        nodesInPath: [{ pathSegment: 'home' }, childNode],
        pathParams: {},
        rootNodes: [{ pathSegment: 'home' }],
        selectedNode: childNode
      };
      (mockNavService.getPathData as jest.Mock).mockResolvedValue(mockPathData);
      (mockNavService.getCurrentNode as jest.Mock).mockReturnValue(childNode);
      (mockNavService.getLeftNavData as jest.Mock).mockResolvedValue({ items: [] });
      (mockNavService.getTabNavData as jest.Mock).mockResolvedValue({ items: [] });
      (mockNavService.getTopNavData as jest.Mock).mockResolvedValue({ items: [] });
      (mockNavService.getBreadcrumbData as jest.Mock).mockResolvedValue({ items: [] });
      jest.spyOn(routingService, 'handleViewUrlMisconfigured').mockResolvedValue(false);
      jest.spyOn(routingService, 'handlePageNotFound').mockResolvedValue(false);

      routingService.previousPathData = mockPathData as any;

      await routingService.handleRouteChange({ path: '/home/settings', query: '' });

      expect(mockConnector.renderTopNav).toHaveBeenCalled();
      expect(mockConnector.renderLeftNav).toHaveBeenCalled();
      expect(mockConnector.renderTabNav).toHaveBeenCalled();
      expect(UIModule.updateMainContent).toHaveBeenCalled();
    });
  });
});
