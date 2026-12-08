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
  NavigationHelpers: { findVirtualTreeRootNode: jest.fn() }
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
import { GenericHelpers } from '../../src/utilities/helpers/generic-helpers';

describe('UIModule.updateMainContent - view group container removal (core parity)', () => {
  let mockLuigi: any;
  let containerWrapper: HTMLElement;
  let viewGroupSettings: Record<string, any> | undefined;

  beforeEach(() => {
    containerWrapper = document.createElement('div');
    viewGroupSettings = undefined;
    const mockConnector = {
      getContainerWrapper: jest.fn().mockReturnValue(containerWrapper),
      showLoadingIndicator: jest.fn(),
      hideLoadingIndicator: jest.fn()
    };
    mockLuigi = {
      getConfigValue: jest
        .fn()
        .mockImplementation((key: string) => (key === 'navigation.viewGroupSettings' ? viewGroupSettings : undefined)),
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
    (serviceRegistry.get as jest.Mock).mockImplementation((service: any) => {
      if (service === ViewUrlDecoratorSvc) return mockViewUrlDecoratorSvc;
      if (service === ModalService) return mockModalService;
      if (service === DirtyStatusService) return mockDirtyStatusService;
      return {};
    });

    UIModule.modalContainer = [];
    UIModule.drawerContainer = undefined;
    (UIModule as any).navService = {
      clearGoBackContext: jest.fn(),
      getPreservedViewsLength: jest.fn().mockReturnValue(0),
      getGoBackContext: jest.fn().mockReturnValue(null)
    };
  });

  function createVgContainer(viewurl: string, viewGroup?: string): any {
    const el = document.createElement('luigi-container') as any;
    el.viewurl = viewurl;
    el.viewGroup = viewGroup;
    el.updateContext = jest.fn();
    el.updateViewUrl = jest.fn();
    return el;
  }

  it('removes the container of a view group without preloadUrl when navigating to a node without view group', async () => {
    const c1 = createVgContainer('/a.html', 'vg1');
    containerWrapper.appendChild(c1);

    await UIModule.updateMainContent({ viewUrl: '/b.html' } as any, mockLuigi);

    expect(containerWrapper.contains(c1)).toBe(false);
    expect(containerWrapper.querySelectorAll('luigi-container').length).toBe(1);
    expect((containerWrapper.children[0] as any).viewurl).toBe('/b.html');
  });

  it('removes the container when navigating to a different view group without preloadUrl', async () => {
    viewGroupSettings = { vg1: {}, vg2: {} };
    const c1 = createVgContainer('/a.html', 'vg1');
    containerWrapper.appendChild(c1);

    await UIModule.updateMainContent({ viewUrl: '/b.html', viewGroup: 'vg2' } as any, mockLuigi);

    expect(containerWrapper.contains(c1)).toBe(false);
    expect(containerWrapper.querySelectorAll('luigi-container').length).toBe(1);
  });

  it('keeps the container hidden and resets it to preloadUrl when the view group has a preloadUrl', async () => {
    viewGroupSettings = { vg1: { preloadUrl: '/preload.html' } };
    const c1 = createVgContainer('/a.html', 'vg1');
    containerWrapper.appendChild(c1);

    await UIModule.updateMainContent({ viewUrl: '/b.html' } as any, mockLuigi);

    expect(containerWrapper.contains(c1)).toBe(true);
    expect(c1.style.display).toBe('none');
    expect(c1.viewurl).toBe('/preload.html');
    expect(containerWrapper.querySelectorAll('luigi-container').length).toBe(2);
  });

  it('keeps and marks the container as preserved on preserveView navigation away from a view group', async () => {
    const c1 = createVgContainer('/a.html', 'vg1');
    containerWrapper.appendChild(c1);

    await UIModule.updateMainContent({ viewUrl: '/b.html' } as any, mockLuigi, {}, false, false, true);

    expect(containerWrapper.contains(c1)).toBe(true);
    expect(c1.style.display).toBe('none');
    expect(c1._luigiPreserved).toBe(true);
  });

  it('keeps an already preserved view group container on a later regular navigation', async () => {
    const c1 = createVgContainer('/a.html', 'vg1');
    c1._luigiPreserved = true;
    containerWrapper.appendChild(c1);

    await UIModule.updateMainContent({ viewUrl: '/b.html' } as any, mockLuigi);

    expect(containerWrapper.contains(c1)).toBe(true);
    expect(c1.style.display).toBe('none');
  });

  it('does not remove the container on withoutSync updates', async () => {
    const c1 = createVgContainer('/a.html', 'vg1');
    containerWrapper.appendChild(c1);

    await UIModule.updateMainContent({ viewUrl: '/b.html' } as any, mockLuigi, {}, true);

    expect(containerWrapper.contains(c1)).toBe(true);
  });

  it('reuses the container when navigating within the same view group', async () => {
    const c1 = createVgContainer('/a.html', 'vg1');
    containerWrapper.appendChild(c1);

    await UIModule.updateMainContent({ viewUrl: '/b.html', viewGroup: 'vg1' } as any, mockLuigi);

    expect(containerWrapper.contains(c1)).toBe(true);
    expect(c1.viewurl).toBe('/b.html');
    expect(containerWrapper.querySelectorAll('luigi-container').length).toBe(1);
  });
  describe('reuse within a view group (core parity)', () => {
    it('informs the client via updateViewUrl when the same view group points to a different page', async () => {
      const c1 = createVgContainer('http://localhost:4400/microfrontend.html#a', 'vg1');
      containerWrapper.appendChild(c1);

      await UIModule.updateMainContent(
        { viewUrl: 'http://localhost:4400/microfrontend2.html#b', viewGroup: 'vg1' } as any,
        mockLuigi
      );

      expect(containerWrapper.querySelectorAll('luigi-container').length).toBe(1);
      expect(containerWrapper.contains(c1)).toBe(true);
      expect(c1.updateViewUrl).toHaveBeenCalledWith('http://localhost:4400/microfrontend2.html#b');
      expect(c1.updateContext).not.toHaveBeenCalled();
    });

    it('informs the client via updateViewUrl when only the hash differs', async () => {
      const c1 = createVgContainer('http://localhost:4400/microfrontend.html#a', 'vg1');
      containerWrapper.appendChild(c1);

      await UIModule.updateMainContent(
        { viewUrl: 'http://localhost:4400/microfrontend.html#b', viewGroup: 'vg1' } as any,
        mockLuigi
      );

      expect(c1.updateViewUrl).toHaveBeenCalledWith('http://localhost:4400/microfrontend.html#b');
    });

    it('still updates dialog containers when the viewUrl is sent via updateViewUrl', async () => {
      const c1 = createVgContainer('http://localhost:4400/microfrontend.html#a', 'vg1');
      containerWrapper.appendChild(c1);
      const dialog: any = { updateContext: jest.fn(), parentNode: { classList: { contains: () => false } } };
      (GenericHelpers.getNodeList as jest.Mock).mockReturnValue([c1, dialog]);

      try {
        await UIModule.updateMainContent(
          { viewUrl: 'http://localhost:4400/microfrontend2.html#b', viewGroup: 'vg1', context: { a: 1 } } as any,
          mockLuigi
        );
      } finally {
        (GenericHelpers.getNodeList as jest.Mock).mockReturnValue([]);
      }

      expect(c1.updateViewUrl).toHaveBeenCalled();
      expect(dialog.updateContext).toHaveBeenCalledWith({ a: 1 }, { withoutSync: false });
    });

    it('only updates the context when the viewUrl is unchanged', async () => {
      const c1 = createVgContainer('http://localhost:4400/microfrontend.html#a', 'vg1');
      containerWrapper.appendChild(c1);

      await UIModule.updateMainContent(
        { viewUrl: 'http://localhost:4400/microfrontend.html#a', viewGroup: 'vg1' } as any,
        mockLuigi
      );

      expect(c1.updateViewUrl).not.toHaveBeenCalled();
      expect(c1.updateContext).toHaveBeenCalled();
    });

    it('does not reuse the container of the same view group when the origin differs', async () => {
      const c1 = createVgContainer('http://localhost:4400/microfrontend.html#a', 'vg1');
      containerWrapper.appendChild(c1);

      await UIModule.updateMainContent(
        { viewUrl: 'http://other-host:5000/app.html#b', viewGroup: 'vg1' } as any,
        mockLuigi
      );

      expect(containerWrapper.contains(c1)).toBe(false);
      expect(containerWrapper.querySelectorAll('luigi-container').length).toBe(1);
      expect((containerWrapper.children[0] as any).viewurl).toBe('http://other-host:5000/app.html#b');
    });

    it('keeps the container of the same view group on a different origin on preserveView', async () => {
      const c1 = createVgContainer('http://localhost:4400/microfrontend.html#a', 'vg1');
      containerWrapper.appendChild(c1);

      await UIModule.updateMainContent(
        { viewUrl: 'http://other-host:5000/app.html#b', viewGroup: 'vg1' } as any,
        mockLuigi,
        {},
        false,
        false,
        true
      );

      expect(containerWrapper.contains(c1)).toBe(true);
      expect(c1.style.display).toBe('none');
      expect(c1._luigiPreserved).toBe(true);
      expect(containerWrapper.querySelectorAll('luigi-container').length).toBe(2);
    });

    it('reuses a cached (preloadUrl) view group container regardless of the origin', async () => {
      viewGroupSettings = { vg1: { preloadUrl: 'http://localhost:4400/preload.html#cache' } };
      const c1 = createVgContainer('http://localhost:4400/preload.html#cache', 'vg1');
      containerWrapper.appendChild(c1);

      await UIModule.updateMainContent(
        { viewUrl: 'http://other-host:5000/app.html#b', viewGroup: 'vg1' } as any,
        mockLuigi
      );

      expect(containerWrapper.contains(c1)).toBe(true);
      expect(containerWrapper.querySelectorAll('luigi-container').length).toBe(1);
      expect(c1.updateViewUrl).toHaveBeenCalledWith('http://other-host:5000/app.html#b');
    });
  });
});
