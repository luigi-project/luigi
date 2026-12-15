jest.mock('@luigi-project/container', () => ({
  __esModule: true,
  default: {},
  LuigiContainer: class {},
  LuigiCompoundContainer: class {}
}));

jest.mock('../../src/services/service-registry', () => ({
  serviceRegistry: { get: jest.fn() }
}));

jest.mock('../../src/services/navigation.service', () => ({ NavigationService: class {} }));
jest.mock('../../src/services/preloading.service', () => ({ PreloadingService: class {} }));
jest.mock('../../src/services/routing.service', () => ({ RoutingService: class {} }));
jest.mock('../../src/services/dirty-status.service', () => ({ DirtyStatusService: class {} }));
jest.mock('../../src/services/viewurl-decorator', () => ({ ViewUrlDecoratorSvc: class {} }));
jest.mock('../../src/services/modal.service', () => ({ ModalService: class {} }));
jest.mock('../../src/services/node-data-management.service', () => ({ NodeDataManagementService: class {} }));
jest.mock('../../src/utilities/helpers/routing-helpers', () => ({
  RoutingHelpers: {
    substituteViewUrl: jest.fn().mockImplementation((node: any) => node.viewUrl),
    checkWCUrl: jest.fn().mockReturnValue(true)
  }
}));
jest.mock('../../src/utilities/helpers/navigation-helpers', () => ({
  NavigationHelpers: {
    findVirtualTreeRootNode: jest.fn(),
    getUrlOrigin: jest.fn((url: string) => new URL(url, 'https://example.com').origin)
  }
}));
jest.mock('../../src/utilities/helpers/generic-helpers', () => ({
  GenericHelpers: {
    getNodeList: jest.fn().mockReturnValue([]),
    getRandomId: jest.fn().mockReturnValue('random-id'),
    isFunction: jest.fn((fn: any) => typeof fn === 'function'),
    isSameUrl: jest.fn((a: string, b: string) => a === b)
  }
}));
jest.mock('../../src/utilities/helpers/auth-helpers', () => ({
  AuthHelpers: { getStoredAuthData: jest.fn() }
}));

import { UIModule } from '../../src/modules/ui-module';
import { serviceRegistry } from '../../src/services/service-registry';
import { ViewUrlDecoratorSvc } from '../../src/services/viewurl-decorator';
import { ModalService } from '../../src/services/modal.service';
import { DirtyStatusService } from '../../src/services/dirty-status.service';

describe('UIModule.updateMainContent - context updates and isolation', () => {
  let mockLuigi: any;
  let mockConnector: any;
  let containerWrapper: HTMLElement;

  beforeEach(() => {
    containerWrapper = document.createElement('div');
    mockConnector = {
      getContainerWrapper: jest.fn().mockReturnValue(containerWrapper),
      showLoadingIndicator: jest.fn(),
      hideLoadingIndicator: jest.fn()
    };
    mockLuigi = {
      getConfigValue: jest.fn().mockReturnValue(undefined),
      readUserSettings: jest.fn().mockResolvedValue({}),
      featureToggles: () => ({ getActiveFeatureToggleList: () => [] }),
      i18n: () => ({ getCurrentLocale: () => 'en' }),
      theming: () => ({ getCurrentTheme: () => 'sap_horizon', getCSSVariables: () => Promise.resolve({}) }),
      getEngine: () => ({
        _connector: mockConnector,
        _comm: { addListeners: jest.fn() }
      })
    };

    const mockViewUrlDecoratorSvc = { applyDecorators: jest.fn().mockImplementation((url: string) => url) };
    const mockModalService = {
      registerModal: jest.fn(),
      getModalSettings: jest.fn().mockReturnValue({}),
      closeModalsWithDirtyCheck: jest.fn().mockResolvedValue(true)
    };
    const mockDirtyStatusService = { shouldShowUnsavedChangesModal: jest.fn().mockReturnValue(false) };
    const mockNavigationService = {
      clearGoBackContext: jest.fn(),
      getPreservedViewsLength: jest.fn().mockReturnValue(0),
      getGoBackContext: jest.fn().mockReturnValue(null)
    };

    (serviceRegistry.get as jest.Mock).mockImplementation((service: any) => {
      if (service === ViewUrlDecoratorSvc) return mockViewUrlDecoratorSvc;
      if (service === ModalService) return mockModalService;
      if (service === DirtyStatusService) return mockDirtyStatusService;
      return {};
    });

    UIModule.modalContainer = [];
    UIModule.drawerContainer = undefined;
    (UIModule as any).navService = mockNavigationService;
  });

  function createMockContainer(viewurl: string): any {
    const el = document.createElement('luigi-container') as any;
    el.viewurl = viewurl;
    el.updateContext = jest.fn();
    el.updateViewUrl = jest.fn();
    return el;
  }

  it('should preserve existing container when preventContextUpdate is true and viewUrls differ', async () => {
    const existingContainer = createMockContainer('/withoptions.html');
    containerWrapper.appendChild(existingContainer);

    const targetNode = { viewUrl: '/multipurpose.html' } as any;

    await UIModule.updateMainContent(targetNode, mockLuigi, {}, false, true);

    expect(containerWrapper.contains(existingContainer)).toBe(true);
    expect(containerWrapper.children.length).toBe(1);
    expect(existingContainer.viewurl).toBe('/withoptions.html');
  });

  it('should not update viewurl or properties when preventContextUpdate is true', async () => {
    const existingContainer = createMockContainer('/withoptions.html');
    existingContainer.nodeParams = { original: 'params' };
    containerWrapper.appendChild(existingContainer);

    const targetNode = { viewUrl: '/multipurpose.html', clientPermissions: { urlPatterns: true } } as any;
    const luigiParams = { nodeParams: { new: 'params' }, pathParams: {}, searchParams: {} };

    await UIModule.updateMainContent(targetNode, mockLuigi, luigiParams, false, true);

    expect(existingContainer.viewurl).toBe('/withoptions.html');
    expect(existingContainer.nodeParams).toEqual({ original: 'params' });
  });

  it('should not trigger context update when preventContextUpdate is true', async () => {
    const existingContainer = createMockContainer('/withoptions.html');
    containerWrapper.appendChild(existingContainer);

    const targetNode = { viewUrl: '/multipurpose.html', context: { some: 'data' } } as any;

    await UIModule.updateMainContent(targetNode, mockLuigi, {}, false, true);

    expect(existingContainer.updateContext).not.toHaveBeenCalled();
    expect(existingContainer.updateViewUrl).not.toHaveBeenCalled();
  });

  it('should remove container and create new one when preventContextUpdate is false and viewUrls differ', async () => {
    const existingContainer = createMockContainer('/withoptions.html');
    containerWrapper.appendChild(existingContainer);

    const targetNode = { viewUrl: '/multipurpose.html' } as any;

    await UIModule.updateMainContent(targetNode, mockLuigi, {}, false, false);

    expect(containerWrapper.contains(existingContainer)).toBe(false);
    expect(containerWrapper.children.length).toBe(1);
    const newContainer = containerWrapper.children[0] as any;
    expect(newContainer.viewurl).toBe('/multipurpose.html');
  });

  it('should reuse container and update context when preventContextUpdate is false and viewUrls match', async () => {
    const existingContainer = createMockContainer('/multipurpose.html');
    containerWrapper.appendChild(existingContainer);

    const targetNode = { viewUrl: '/multipurpose.html', context: { updated: true } } as any;

    await UIModule.updateMainContent(targetNode, mockLuigi, {}, false, false);

    expect(containerWrapper.contains(existingContainer)).toBe(true);
    expect(existingContainer.updateContext).toHaveBeenCalledWith({ updated: true }, { withoutSync: false });
  });

  it('should not match container when node is webcomponent even with preventContextUpdate', async () => {
    const existingContainer = createMockContainer('/withoptions.html');
    containerWrapper.appendChild(existingContainer);

    const targetNode = { viewUrl: '/multipurpose.html', webcomponent: true } as any;

    await UIModule.updateMainContent(targetNode, mockLuigi, {}, false, true);

    expect(containerWrapper.contains(existingContainer)).toBe(false);
  });

  it('should not match container when node has isolateView even with preventContextUpdate', async () => {
    const existingContainer = createMockContainer('/withoptions.html');
    containerWrapper.appendChild(existingContainer);

    const targetNode = { viewUrl: '/multipurpose.html', isolateView: true } as any;

    await UIModule.updateMainContent(targetNode, mockLuigi, {}, false, true);

    expect(containerWrapper.contains(existingContainer)).toBe(false);
  });

  it.each([
    ['node-level isolation', { viewUrl: '/shared.html', isolateView: true }, false],
    ['global isolation', { viewUrl: '/shared.html' }, true]
  ])(
    'creates a new container when leaving %s for a non-isolated node with the same URL',
    async (_label, previousNode, globalIsolation) => {
      mockLuigi.getConfigValue.mockImplementation((key: string) =>
        key === 'navigation.defaults.isolateView' ? globalIsolation : undefined
      );
      const existingContainer = createMockContainer('/shared.html');
      existingContainer.currentNode = previousNode;
      containerWrapper.appendChild(existingContainer);

      await UIModule.updateMainContent({ viewUrl: '/shared.html', isolateView: false } as any, mockLuigi);

      expect(containerWrapper.contains(existingContainer)).toBe(false);
      expect(containerWrapper.children.length).toBe(1);
      expect((containerWrapper.firstElementChild as any).viewurl).toBe('/shared.html');
      expect(existingContainer.updateContext).not.toHaveBeenCalled();
    }
  );

  it('uses the node stored on a newly created container when leaving an isolated view', async () => {
    const previousNode = { viewUrl: '/shared.html', isolateView: true } as any;
    await UIModule.updateMainContent(previousNode, mockLuigi);
    const previousContainer = containerWrapper.firstElementChild as any;
    expect(previousContainer.currentNode).toBe(previousNode);

    await UIModule.updateMainContent({ viewUrl: '/shared.html', isolateView: false } as any, mockLuigi);

    expect(containerWrapper.contains(previousContainer)).toBe(false);
    expect(containerWrapper.children.length).toBe(1);
  });

  it('removes an explicitly isolated previous view even when the next node has the same view group', async () => {
    const existingContainer = createMockContainer('/shared.html');
    existingContainer.viewGroup = 'group';
    existingContainer.currentNode = { viewUrl: '/shared.html', viewGroup: 'group', isolateView: true };
    containerWrapper.appendChild(existingContainer);

    await UIModule.updateMainContent(
      { viewUrl: '/shared.html', viewGroup: 'group', isolateView: false } as any,
      mockLuigi
    );

    expect(containerWrapper.contains(existingContainer)).toBe(false);
    expect(containerWrapper.children.length).toBe(1);
    expect(existingContainer.updateContext).not.toHaveBeenCalled();
  });

  it.each([
    ['explicit opt-out', false, false],
    ['same view group', undefined, true]
  ])('reuses a previous view with global isolation and %s', async (_label, previousIsolation, sameGroup) => {
    mockLuigi.getConfigValue.mockImplementation((key: string) => key === 'navigation.defaults.isolateView');
    const existingContainer = createMockContainer('/shared.html');
    const viewGroup = sameGroup ? 'group' : undefined;
    existingContainer.viewGroup = viewGroup;
    existingContainer.currentNode = { viewUrl: '/shared.html', viewGroup, isolateView: previousIsolation };
    containerWrapper.appendChild(existingContainer);

    await UIModule.updateMainContent({ viewUrl: '/shared.html', viewGroup, isolateView: false } as any, mockLuigi);

    expect(containerWrapper.contains(existingContainer)).toBe(true);
    expect(existingContainer.updateContext).toHaveBeenCalled();
  });

  it('isolates the previous view when matching view groups have different origins', async () => {
    mockLuigi.getConfigValue.mockImplementation((key: string) => key === 'navigation.defaults.isolateView');
    const existingContainer = createMockContainer('https://one.example/app');
    existingContainer.viewGroup = 'group';
    existingContainer.currentNode = { viewUrl: 'https://one.example/app', viewGroup: 'group' };
    containerWrapper.appendChild(existingContainer);

    await UIModule.updateMainContent(
      { viewUrl: 'https://two.example/app', viewGroup: 'group', isolateView: false } as any,
      mockLuigi
    );

    expect(containerWrapper.contains(existingContainer)).toBe(false);
    expect(containerWrapper.children.length).toBe(1);
    expect(existingContainer.updateContext).not.toHaveBeenCalled();
  });

  it('does not remove an inactive cached view group when leaving a non-isolated view', async () => {
    // "cached" means the view group has a preloadUrl; view groups without one are removed when left (see main)
    mockLuigi.getConfigValue.mockImplementation((key: string) =>
      key === 'navigation.viewGroupSettings' ? { cached: { preloadUrl: '/cached.html' } } : undefined
    );
    const cached = createMockContainer('/cached.html');
    cached.viewGroup = 'cached';
    cached.currentNode = { viewUrl: '/cached.html', isolateView: true, viewGroup: 'cached' };
    cached.style.display = 'none';
    const active = createMockContainer('/shared.html');
    active.currentNode = { viewUrl: '/shared.html', isolateView: false };
    containerWrapper.append(cached, active);

    await UIModule.updateMainContent({ viewUrl: '/shared.html', isolateView: false } as any, mockLuigi);

    expect(containerWrapper.contains(cached)).toBe(true);
    expect(cached.style.display).toBe('none');
    expect(active.updateContext).toHaveBeenCalled();
  });

  describe('node isolateView inside the same view group (core: cached vg iframes are kept)', () => {
    const navigateIsolatedInSameGroup = async (viewGroupSettings: any) => {
      mockLuigi.getConfigValue.mockImplementation((key: string) =>
        key === 'navigation.viewGroupSettings' ? viewGroupSettings : undefined
      );
      const existing = createMockContainer('/a.html');
      existing.viewGroup = 'group';
      existing.currentNode = { viewUrl: '/a.html', viewGroup: 'group' };
      containerWrapper.appendChild(existing);

      await UIModule.updateMainContent({ viewUrl: '/b.html', viewGroup: 'group', isolateView: true } as any, mockLuigi);

      return existing;
    };

    it('keeps a cached (preloadUrl) view group container hidden and resets it to the preloadUrl', async () => {
      const existing = await navigateIsolatedInSameGroup({ group: { preloadUrl: '/preload.html' } });

      expect(containerWrapper.contains(existing)).toBe(true);
      expect(existing.style.display).toBe('none');
      expect(existing.viewurl).toBe('/preload.html');
      expect(existing.updateContext).not.toHaveBeenCalled();
      // the isolated view gets its own, new container
      expect(containerWrapper.children.length).toBe(2);
    });

    it('removes a view group container without preloadUrl and creates a new isolated container', async () => {
      const existing = await navigateIsolatedInSameGroup({ group: {} });

      expect(containerWrapper.contains(existing)).toBe(false);
      expect(containerWrapper.children.length).toBe(1);
    });
  });

  describe('back navigation to a preserved view (core skips isolation on isNavigateBack)', () => {
    const goBackTo = async (opts: { globalIsolate: boolean; nodeIsolate?: boolean; isNavigateBack?: boolean }) => {
      mockLuigi.getConfigValue.mockImplementation((key: string) =>
        key === 'navigation.defaults.isolateView' ? opts.globalIsolate : undefined
      );
      (UIModule as any).navService.getPreservedViewsLength.mockReturnValue(1);
      (UIModule as any).navService.getGoBackContext.mockReturnValue({ back: true });
      const preserved = createMockContainer('/a.html');
      preserved._luigiPreserved = true;
      preserved.style.display = 'none';
      preserved.currentNode = { viewUrl: '/a.html', isolateView: opts.nodeIsolate };
      const current = createMockContainer('/b.html');
      current.currentNode = { viewUrl: '/b.html', isolateView: opts.nodeIsolate };
      containerWrapper.append(preserved, current);

      await UIModule.updateMainContent(
        { viewUrl: '/a.html', isolateView: opts.nodeIsolate } as any,
        mockLuigi,
        {},
        false,
        false,
        false,
        opts.isNavigateBack ?? true
      );

      return { preserved, current };
    };

    it('restores the preserved view without isolation', async () => {
      const { preserved, current } = await goBackTo({ globalIsolate: false });

      expect(containerWrapper.contains(preserved)).toBe(true);
      expect(preserved.style.display).toBe('block');
      expect(containerWrapper.contains(current)).toBe(false);
      expect(containerWrapper.children.length).toBe(1);
    });

    it('restores the preserved view when the node has isolateView: true', async () => {
      const { preserved, current } = await goBackTo({ globalIsolate: false, nodeIsolate: true });

      expect(containerWrapper.contains(preserved)).toBe(true);
      expect(preserved.style.display).toBe('block');
      expect(containerWrapper.contains(current)).toBe(false);
      expect(containerWrapper.children.length).toBe(1);
    });

    it('restores the preserved view when navigation.defaults.isolateView is true', async () => {
      const { preserved, current } = await goBackTo({ globalIsolate: true });

      expect(containerWrapper.contains(preserved)).toBe(true);
      expect(preserved.style.display).toBe('block');
      expect(containerWrapper.contains(current)).toBe(false);
      expect(containerWrapper.children.length).toBe(1);
    });

    it.each([
      ['node isolateView: true', { globalIsolate: false, nodeIsolate: true }],
      ['navigation.defaults.isolateView: true', { globalIsolate: true }]
    ])('does not restore the preserved view on a forward navigation to the same URL (%s)', async (_label, opts) => {
      const { preserved } = await goBackTo({ ...opts, isNavigateBack: false });

      expect(containerWrapper.contains(preserved)).toBe(true);
      expect(preserved.style.display).toBe('none');
      expect(preserved._luigiPreserved).toBe(true);
      // the isolated view gets its own, new container
      expect([...containerWrapper.children].some((child) => child !== preserved)).toBe(true);
    });

    it('still restores the preserved view on a forward navigation when the view is not isolated', async () => {
      const { preserved } = await goBackTo({ globalIsolate: false, isNavigateBack: false });

      expect(preserved.style.display).toBe('block');
      expect(containerWrapper.children.length).toBe(1);
    });
  });

  it('preserves the isolated previous view when preserveView is requested', async () => {
    const existingContainer = createMockContainer('/shared.html');
    existingContainer.viewGroup = 'group';
    existingContainer.currentNode = { viewUrl: '/shared.html', viewGroup: 'group', isolateView: true };
    containerWrapper.appendChild(existingContainer);

    await UIModule.updateMainContent(
      { viewUrl: '/next.html', isolateView: false } as any,
      mockLuigi,
      {},
      false,
      false,
      true
    );

    expect(containerWrapper.contains(existingContainer)).toBe(true);
    expect(existingContainer._luigiPreserved).toBe(true);
    expect(existingContainer.style.display).toBe('none');
    expect(containerWrapper.children.length).toBe(2);
  });

  it('does not reuse an isolated previous view when preventContextUpdate is set', async () => {
    const existingContainer = createMockContainer('/shared.html');
    existingContainer.currentNode = { viewUrl: '/shared.html', isolateView: true };
    containerWrapper.appendChild(existingContainer);

    await UIModule.updateMainContent(
      { viewUrl: '/shared.html', isolateView: false } as any,
      mockLuigi,
      {},
      false,
      true
    );

    expect(containerWrapper.contains(existingContainer)).toBe(false);
    expect(containerWrapper.children.length).toBe(1);
  });

  it('does not remove the isolated previous view on withoutSync navigation', async () => {
    const existingContainer = createMockContainer('/shared.html');
    existingContainer.currentNode = { viewUrl: '/shared.html', isolateView: true };
    containerWrapper.appendChild(existingContainer);

    await UIModule.updateMainContent({ viewUrl: '/next.html', isolateView: false } as any, mockLuigi, {}, true);

    expect(containerWrapper.contains(existingContainer)).toBe(true);
    expect(existingContainer.updateContext).toHaveBeenCalledWith({}, { withoutSync: true });
  });

  it('should not match container when node has viewGroup even with preventContextUpdate', async () => {
    const existingContainer = createMockContainer('/withoptions.html');
    containerWrapper.appendChild(existingContainer);

    const targetNode = { viewUrl: '/multipurpose.html', viewGroup: 'myGroup' } as any;

    await UIModule.updateMainContent(targetNode, mockLuigi, {}, false, true);

    expect(containerWrapper.contains(existingContainer)).toBe(false);
  });
});
