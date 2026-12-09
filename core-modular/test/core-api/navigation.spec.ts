import { Navigation } from '../../src/core-api/navigation';
import { DirtyStatusService } from '../../src/services/dirty-status.service';
import { ModalService } from '../../src/services/modal.service';
import { NavigationService } from '../../src/services/navigation.service';
import { RoutingService } from '../../src/services/routing.service';
import { serviceRegistry } from '../../src/services/service-registry';
import type { DrawerSettings, NavigationRequestParams, Node } from '../../src/types/navigation';
import { RoutingHelpers } from '../../src/utilities/helpers/routing-helpers';

describe('Navigation', () => {
  let luigiMock: any;
  let navigation: Navigation;
  let dirtyStatusService: DirtyStatusService;
  let mockNavService: any;
  let routingServiceMock: RoutingService;
  let modalServiceMock: any;
  let options: {
    fromContext?: any;
    fromClosestContext?: boolean;
    fromVirtualTreeRoot?: boolean;
    fromParent?: boolean;
  };

  beforeEach(() => {
    jest.clearAllMocks();

    mockNavService = {
      getCurrentNode: jest.fn(),
      openViewInNewTab: jest.fn(),
      handleNavigationRequest: jest.fn(),
      shouldPreventNavigationForPath: jest.fn().mockReturnValue(false),
      getPreservedViewsLength: jest.fn().mockReturnValue(0),
      handleGoBackRequest: jest.fn(),
      getPathData: jest.fn().mockResolvedValue({ pathParams: {} })
    };

    luigiMock = {
      getConfig: jest.fn().mockReturnValue({ routing: { useHashRouting: false } }),
      getConfigValue: jest.fn(),
      configChanged: jest.fn(),
      navigation: jest.fn(() => ({ navigate: jest.fn(), navService: mockNavService })),
      getEngine: jest.fn().mockReturnValue({
        _ui: {
          openModal: jest.fn(),
          openDrawer: jest.fn()
        }
      }),
      i18n: jest.fn().mockReturnValue({
        getTranslation: (key: string) => key,
        getCurrentLocale: () => 'en'
      }),
      ux: jest.fn().mockReturnValue({
        showAlert: jest.fn()
      })
    };

    dirtyStatusService = new DirtyStatusService(luigiMock);

    modalServiceMock = {
      closeModals: jest.fn().mockResolvedValue(undefined),
      closeModalsWithDirtyCheck: jest.fn().mockResolvedValue(true),
      getModalStackLength: jest.fn().mockReturnValue(0),
      getModalSettings: jest.fn().mockReturnValue({}),
      registerModal: jest.fn(),
      clearModalStack: jest.fn(),
      updateLastModalSettings: jest.fn(),
      _modalStack: [],
      modalSettings: {}
    };

    jest.spyOn(serviceRegistry, 'get').mockReturnValue(mockNavService);
    routingServiceMock = new RoutingService(luigiMock);
    jest.spyOn(serviceRegistry, 'get').mockImplementation((service: any) => {
      if (service === ModalService) return modalServiceMock;
      if (service === NavigationService) return mockNavService;
      if (service === RoutingService) return routingServiceMock;
      return {} as any;
    });
    navigation = new Navigation(luigiMock);
  });

  afterEach(() => {
    jest.restoreAllMocks();
  });

  describe('navigate with pathRouting enabled', () => {
    it('should open a path as modal with pathRouting enabled', async () => {
      // make async
      const openModalSpy = jest.spyOn(luigiMock.getEngine()._ui, 'openModal');
      mockNavService.getCurrentNode.mockReturnValue({ pathSegment: 'home', label: 'Test Modal', children: [] });
      mockNavService.getPathData.mockResolvedValue({ isExistingRoute: true });
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);
      const modalSettings = { title: 'Custom Modal Title' };

      await navigation.openAsModal('/modal/path', modalSettings); // await

      expect(openModalSpy).toHaveBeenCalledWith(
        luigiMock,
        { pathSegment: 'home', label: 'Test Modal', children: [] },
        modalSettings,
        undefined,
        { nodeParams: {}, pathParams: {}, searchParams: {} }
      );
    });
    it('should not open modal with pathRouting enabled', async () => {
      // make async
      const openModalSpy = jest.spyOn(luigiMock.getEngine()._ui, 'openModal');
      mockNavService.getCurrentNode.mockReturnValue({ pathSegment: 'home', label: 'Test Modal', children: [] });
      // mockNavService.getPathData.mockResolvedValue({ isExistingRoute: true });
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(false);
      const modalSettings = { title: 'Custom Modal Title' };

      await navigation.openAsModal('/modal/path', modalSettings); // await

      expect(openModalSpy).not.toHaveBeenCalled();
    });
  });

  describe('navigate with hashRouting enabled', () => {
    beforeEach(() => {
      luigiMock.getConfig = jest.fn().mockReturnValue({ routing: { useHashRouting: true } });
      navigation = new Navigation(luigiMock);
    });
    it('should open a path as modal with hashRouting enabled', async () => {
      // make async
      const openModalSpy = jest.spyOn(luigiMock.getEngine()._ui, 'openModal');
      mockNavService.getCurrentNode.mockReturnValue({ label: 'Test Modal', children: [] });
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);
      const modalSettings = { title: 'Custom Modal Title' };

      await navigation.openAsModal('/modal/hashpath', modalSettings); // await

      expect(openModalSpy).toHaveBeenCalledWith(
        luigiMock,
        { label: 'Test Modal', children: [] },
        modalSettings,
        undefined,
        { nodeParams: {}, pathParams: {}, searchParams: {} }
      );
    });
  });

  describe('openAsModal', () => {
    it('should set modal title from node label if not provided', async () => {
      // async
      const openModalSpy = jest.spyOn(luigiMock.getEngine()._ui, 'openModal');
      mockNavService.getCurrentNode.mockReturnValue({ label: 'Node Label', children: [] });
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);
      await navigation.openAsModal('/modal/path', {}); // await

      expect(openModalSpy).toHaveBeenCalledWith(
        luigiMock,
        { label: 'Node Label', children: [] },
        {
          _dialogType: 'modal',
          _liveLabel: true,
          _modalId: expect.any(Number),
          _modalIndex: 0,
          title: 'Node Label',
          size: 'l',
          closebtn_data_testid: 'lui-modal-index-0'
        },
        undefined,
        { nodeParams: {}, pathParams: {}, searchParams: {} }
      );
    });
    it('should set default modal size to "l" if not provided', async () => {
      const openModalSpy = jest.spyOn(luigiMock.getEngine()._ui, 'openModal');
      mockNavService.getCurrentNode.mockReturnValue({ label: 'Node Label', children: [] });
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);

      await navigation.openAsModal('/modal/path', { title: 'Modal Title' });

      expect(openModalSpy).toHaveBeenCalledWith(
        luigiMock,
        { label: 'Node Label', children: [] },
        {
          _dialogType: 'modal',
          _liveLabel: false,
          _modalId: expect.any(Number),
          _modalIndex: 0,
          title: 'Modal Title',
          size: 'l',
          closebtn_data_testid: 'lui-modal-index-0'
        },
        undefined,
        { nodeParams: {}, pathParams: {}, searchParams: {} }
      );
    });
    it('should not override modal size if provided', async () => {
      const openModalSpy = jest.spyOn(luigiMock.getEngine()._ui, 'openModal');
      mockNavService.getCurrentNode.mockReturnValue({ label: 'Node Label', children: [] });
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);

      await navigation.openAsModal('/modal/path', { title: 'Modal Title', size: 'm' });

      expect(openModalSpy).toHaveBeenCalledWith(
        luigiMock,
        { label: 'Node Label', children: [] },
        {
          _dialogType: 'modal',
          _liveLabel: false,
          _modalId: expect.any(Number),
          _modalIndex: 0,
          title: 'Modal Title',
          size: 'm',
          closebtn_data_testid: 'lui-modal-index-0'
        },
        undefined,
        { nodeParams: {}, pathParams: {}, searchParams: {} }
      );
    });
    it('should set closebtn_data_testid based on current modal stack length', async () => {
      const openModalSpy = jest.spyOn(luigiMock.getEngine()._ui, 'openModal');
      mockNavService.getCurrentNode.mockReturnValue({ label: 'Node Label', children: [] });
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);
      // simulate one modal already open in the stack
      modalServiceMock.getModalStackLength.mockReturnValue(1);

      await navigation.openAsModal('/modal/path', { title: 'Modal Title', keepPrevious: true });

      expect(openModalSpy).toHaveBeenCalledWith(
        luigiMock,
        { label: 'Node Label', children: [] },
        {
          _dialogType: 'modal',
          _liveLabel: false,
          _modalId: expect.any(Number),
          _modalIndex: 1,
          title: 'Modal Title',
          keepPrevious: true,
          size: 'l',
          closebtn_data_testid: 'lui-modal-index-1'
        },
        undefined,
        { nodeParams: {}, pathParams: {}, searchParams: {} }
      );
    });
    it('should not override closebtn_data_testid if provided', async () => {
      const openModalSpy = jest.spyOn(luigiMock.getEngine()._ui, 'openModal');
      mockNavService.getCurrentNode.mockReturnValue({ label: 'Node Label', children: [] });
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);

      await navigation.openAsModal('/modal/path', { title: 'Modal Title', closebtn_data_testid: 'my-custom-testid' });

      expect(openModalSpy).toHaveBeenCalledWith(
        luigiMock,
        { label: 'Node Label', children: [] },
        {
          _dialogType: 'modal',
          _liveLabel: false,
          _modalId: expect.any(Number),
          _modalIndex: 0,
          title: 'Modal Title',
          size: 'l',
          closebtn_data_testid: 'my-custom-testid'
        },
        undefined,
        { nodeParams: {}, pathParams: {}, searchParams: {} }
      );
    });
    it('should not open modal when navigation for path is prevented', async () => {
      const openModalSpy = jest.spyOn(luigiMock.getEngine()._ui, 'openModal');

      mockNavService.getCurrentNode.mockReturnValue({ label: 'Node Label', children: [] });
      mockNavService.shouldPreventNavigationForPath.mockReturnValue(true);
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);
      await navigation.openAsModal('/modal/path', {});

      expect(openModalSpy).not.toHaveBeenCalled();
    });
    it('should append modal data to URL if configured', async () => {
      // async
      luigiMock.getConfigValue = jest.fn().mockImplementation((key: string) => {
        if (key === 'routing.showModalPathInUrl') return true;
        return null;
      });
      const appendModalDataToUrlSpy = jest.spyOn(routingServiceMock, 'appendModalDataToUrl');
      mockNavService.getCurrentNode.mockReturnValue({ label: 'Node Label', children: [] });
      navigation.routingService = routingServiceMock;
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);
      await navigation.openAsModal('/modal/path', { title: 'Modal Title' }); // await

      // navigation passes the full settings; RoutingService strips non-bookmarkable keys before serialization
      expect(appendModalDataToUrlSpy).toHaveBeenCalledWith('/modal/path', {
        _dialogType: 'modal',
        _liveLabel: false,
        _modalId: expect.any(Number),
        _modalIndex: 0,
        title: 'Modal Title',
        size: 'l',
        closebtn_data_testid: 'lui-modal-index-0'
      });
    });
    it('should append nodeParams to modal path in URL', async () => {
      luigiMock.getConfigValue = jest.fn().mockImplementation((key: string) => {
        if (key === 'routing.showModalPathInUrl') return true;
        if (key === 'routing.nodeParamPrefix') return undefined;
        return null;
      });
      const appendModalDataToUrlSpy = jest.spyOn(routingServiceMock, 'appendModalDataToUrl');
      mockNavService.getCurrentNode.mockReturnValue({ label: 'Node Label', children: [] });
      navigation.routingService = routingServiceMock;
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);

      await navigation.openAsModal('/modal/path', { title: 'Modal Title', nodeParams: { test: 'true', foo: 'bar' } });

      // nodeParams are appended to the modal path by navigation; the full settings
      // are passed on and stripped later in RoutingService
      expect(appendModalDataToUrlSpy).toHaveBeenCalledWith('/modal/path?~test=true&~foo=bar', {
        _dialogType: 'modal',
        _liveLabel: false,
        _modalId: expect.any(Number),
        _modalIndex: 0,
        title: 'Modal Title',
        size: 'l',
        closebtn_data_testid: 'lui-modal-index-0',
        nodeParams: { test: 'true', foo: 'bar' }
      });
    });
    it('should not append modal data to URL when showModalPathInUrl is false in settings', async () => {
      luigiMock.getConfigValue = jest.fn().mockImplementation((key: string) => {
        if (key === 'routing.showModalPathInUrl') return true;
        return null;
      });
      const appendModalDataToUrlSpy = jest.spyOn(routingServiceMock, 'appendModalDataToUrl');
      mockNavService.getCurrentNode.mockReturnValue({ label: 'Node Label', children: [] });
      navigation.routingService = routingServiceMock;
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);

      await navigation.openAsModal('/modal/path', { title: 'Modal Title', showModalPathInUrl: false });

      expect(appendModalDataToUrlSpy).not.toHaveBeenCalled();
    });
    it('should append modal data to URL when showModalPathInUrl is not overridden in settings', async () => {
      luigiMock.getConfigValue = jest.fn().mockImplementation((key: string) => {
        if (key === 'routing.showModalPathInUrl') return true;
        return null;
      });
      const appendModalDataToUrlSpy = jest.spyOn(routingServiceMock, 'appendModalDataToUrl');
      mockNavService.getCurrentNode.mockReturnValue({ label: 'Node Label', children: [] });
      navigation.routingService = routingServiceMock;
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);

      await navigation.openAsModal('/modal/path', { title: 'Modal Title' });

      expect(appendModalDataToUrlSpy).toHaveBeenCalled();
    });
  });

  describe('openAsDrawer', () => {
    it('should set drawer title from node label if not provided', async () => {
      const openDrawerSpy = jest.spyOn(luigiMock.getEngine()._ui, 'openDrawer');
      await mockNavService.getCurrentNode.mockReturnValue({ label: 'Node Label', children: [] });
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);
      await navigation.openAsDrawer('/drawer/path', {});

      expect(openDrawerSpy).toHaveBeenCalled();
      expect(openDrawerSpy).toHaveBeenCalledWith(
        luigiMock,
        { label: 'Node Label', children: [] },
        {
          _dialogType: 'drawer',
          _liveLabel: true,
          header: { title: 'Node Label' },
          overlap: true,
          size: 's',
          title: 'Node Label'
        },
        undefined,
        { nodeParams: {}, pathParams: {}, searchParams: {} }
      );
    });

    it('should set default drawer size to "s" if not provided', async () => {
      const openDrawerSpy = jest.spyOn(luigiMock.getEngine()._ui, 'openDrawer');
      mockNavService.getCurrentNode.mockReturnValue({ label: 'Node Label', children: [] });
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);

      await navigation.openAsDrawer('/drawer/path', { header: { title: 'Custom Drawer Title' } });

      expect(openDrawerSpy).toHaveBeenCalledWith(
        luigiMock,
        { label: 'Node Label', children: [] },
        {
          _dialogType: 'drawer',
          _liveLabel: false,
          header: { title: 'Custom Drawer Title' },
          overlap: true,
          size: 's'
        },
        undefined,
        { nodeParams: {}, pathParams: {}, searchParams: {} }
      );
    });

    it('should not override drawer size if provided', async () => {
      const openDrawerSpy = jest.spyOn(luigiMock.getEngine()._ui, 'openDrawer');
      mockNavService.getCurrentNode.mockReturnValue({ label: 'Node Label', children: [] });
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);
      const drawerSettings: DrawerSettings = { header: { title: 'Custom Drawer Title' }, size: 'm' };

      await navigation.openAsDrawer('/drawer/path', drawerSettings);

      expect(openDrawerSpy).toHaveBeenCalledWith(
        luigiMock,
        { label: 'Node Label', children: [] },
        {
          _dialogType: 'drawer',
          _liveLabel: false,
          header: { title: 'Custom Drawer Title' },
          overlap: true,
          size: 'm'
        },
        undefined,
        { nodeParams: {}, pathParams: {}, searchParams: {} }
      );
    });

    it('should not open drawer when navigation for path is prevented', async () => {
      const openDrawerSpy = jest.spyOn(luigiMock.getEngine()._ui, 'openDrawer');

      mockNavService.getCurrentNode.mockReturnValue({ label: 'Node Label', children: [] });
      mockNavService.shouldPreventNavigationForPath.mockReturnValue(true);
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);
      await navigation.openAsDrawer('/drawer/path', {});

      expect(openDrawerSpy).not.toHaveBeenCalled();
    });

    it('should open drawer with provided settings', async () => {
      const openDrawerSpy = jest.spyOn(luigiMock.getEngine()._ui, 'openDrawer');
      await mockNavService.getCurrentNode.mockReturnValue({ label: 'Node Label', children: [] }); // FIX
      const drawerSettings: DrawerSettings = { header: { title: 'Custom Drawer Title' } };
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);

      await navigation.openAsDrawer('/drawer/path', drawerSettings);
      expect(openDrawerSpy).toHaveBeenCalled();
      expect(openDrawerSpy).toHaveBeenCalledWith(
        luigiMock,
        { label: 'Node Label', children: [] },
        drawerSettings,
        undefined,
        { nodeParams: {}, pathParams: {}, searchParams: {} }
      );
    });

    it('should not open drawer, path does not exist', async () => {
      const openDrawerSpy = jest.spyOn(luigiMock.getEngine()._ui, 'openDrawer');
      await mockNavService.getCurrentNode.mockReturnValue({ label: 'Node Label', children: [] }); // FIX
      const drawerSettings: DrawerSettings = { header: { title: 'Custom Drawer Title' } };
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(false);

      await navigation.openAsDrawer('/drawer/path', drawerSettings);
      expect(openDrawerSpy).not.toHaveBeenCalled();
    });
  });

  describe.each(['modal', 'drawer'] as const)('%s target path parameters', (dialogType) => {
    describe.each([false, true])('useHashRouting: %s', (useHashRouting) => {
      it.each([
        {
          path: '/projects/p1/details',
          pathSegment: 'details',
          virtualTree: false,
          pathParams: { projectId: 'p1' },
          viewUrl: 'https://example.test/projects/:projectId/details',
          expectedViewUrl: 'https://example.test/projects/p1/details'
        },
        {
          path: '/projects/p1/users/u2',
          pathSegment: ':userId',
          virtualTree: false,
          pathParams: { projectId: 'p1', userId: 'u2' },
          viewUrl: 'https://example.test/projects/:projectId/users/:userId',
          expectedViewUrl: 'https://example.test/projects/p1/users/u2'
        },
        {
          path: '/home2//vt2/blog',
          pathSegment: ':virtualSegment_1',
          virtualTree: true,
          pathParams: { virtualSegment_1: 'blog' },
          viewUrl: 'https://www.luigi-project.io/:virtualSegment_1/?q=v',
          expectedViewUrl: 'https://www.luigi-project.io/blog/?q=v'
        },
        {
          path: '/home2/vt2/blog/article',
          pathSegment: ':virtualSegment_2',
          virtualTree: true,
          pathParams: { virtualSegment_1: 'blog', virtualSegment_2: 'article' },
          viewUrl: 'https://www.luigi-project.io/:virtualSegment_1/:virtualSegment_2/?q=v',
          expectedViewUrl: 'https://www.luigi-project.io/blog/article/?q=v'
        }
      ])('forwards target parameters and resolves the view URL for $path', async (testCase) => {
        luigiMock.getConfig.mockReturnValue({ routing: { useHashRouting } });
        navigation = new Navigation(luigiMock);
        const node: Node = {
          label: 'Detail',
          pathSegment: testCase.pathSegment,
          viewUrl: testCase.viewUrl,
          ...(testCase.virtualTree ? { _virtualTree: true } : {})
        };
        const pathParams = { ...testCase.pathParams };
        const nodeParams = { tenant: 't1' };
        const onCloseCallback = jest.fn();
        mockNavService.getCurrentNode.mockResolvedValue(node);
        mockNavService.getPathData.mockResolvedValue({ pathParams });
        jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);
        const openDialog = luigiMock.getEngine()._ui[dialogType === 'modal' ? 'openModal' : 'openDrawer'];

        if (dialogType === 'modal') {
          await navigation.openAsModal(
            testCase.path,
            { title: 'Explicit title', nodeParams, showModalPathInUrl: false },
            onCloseCallback
          );
        } else {
          await navigation.openAsDrawer(
            testCase.path,
            { header: { title: 'Explicit title' }, nodeParams },
            onCloseCallback
          );
        }

        const normalizedPath = testCase.path.replace(/\/\/+/g, '/');
        expect(mockNavService.getCurrentNode).toHaveBeenCalledWith(normalizedPath);
        expect(mockNavService.getPathData).toHaveBeenCalledWith(normalizedPath);
        expect(openDialog).toHaveBeenCalledWith(luigiMock, node, expect.any(Object), onCloseCallback, {
          nodeParams,
          pathParams,
          searchParams: {}
        });
        const forwardedParams = openDialog.mock.calls[0][4];
        expect(
          RoutingHelpers.substituteViewUrl(node, forwardedParams.pathParams, forwardedParams.nodeParams, luigiMock)
        ).toBe(testCase.expectedViewUrl);
        expect(pathParams).toEqual(testCase.pathParams);
      });
    });
  });

  describe('runTimeErrorHandler', () => {
    it('should trigger runtime error handler when it is set for current node', async () => {
      const currentNode = {
        label: 'Node Label',
        runTimeErrorHandler: {
          errorFn: (obj: any, node: Node) => {
            return { obj, node };
          }
        }
      };
      const defaultRunTimeErrorHandler = undefined;
      const errorFnSpy = jest.spyOn(currentNode.runTimeErrorHandler, 'errorFn');
      const errorObj = { msg: 'error' };

      await mockNavService.getCurrentNode.mockReturnValue(currentNode);
      luigiMock.getConfigValue = jest.fn().mockImplementation((key: string) => {
        if (key === 'navigation.defaults.runTimeErrorHandler') return defaultRunTimeErrorHandler;
        return null;
      });

      await navigation.runTimeErrorHandler(errorObj);

      expect(errorFnSpy).toHaveBeenCalled();
      expect(errorFnSpy).toHaveBeenCalledWith({ msg: 'error' }, currentNode);
    });

    it('should trigger runtime error handler when it is not set for current node, but config fallback exists', async () => {
      const currentNode = { label: 'Node Label' };
      const defaultRunTimeErrorHandler = {
        errorFn: (obj: any, node: Node) => {
          return { obj, node };
        }
      };
      const errorFnSpy = jest.spyOn(defaultRunTimeErrorHandler, 'errorFn');
      const errorObj = { msg: 'error2' };

      await mockNavService.getCurrentNode.mockReturnValue(currentNode);
      luigiMock.getConfigValue = jest.fn().mockImplementation((key: string) => {
        if (key === 'navigation.defaults.runTimeErrorHandler') return defaultRunTimeErrorHandler;
        return null;
      });

      await navigation.runTimeErrorHandler(errorObj);

      expect(errorFnSpy).toHaveBeenCalled();
      expect(errorFnSpy).toHaveBeenCalledWith({ msg: 'error2' }, currentNode);
    });
  });

  describe('navigate', () => {
    it('check parameter for navigate function', () => {
      const handleNavigationRequestSpy = jest.spyOn(mockNavService, 'handleNavigationRequest');
      const navRequestParams: NavigationRequestParams = {
        modalSettings: { title: 'Modal Title' },
        newTab: false,
        path: '/test/path',
        preserveView: 'preserveViewValue',
        preventContextUpdate: false,
        preventHistoryEntry: false,
        withoutSync: false,
        options: {
          fromVirtualTreeRoot: false,
          fromContext: null,
          fromClosestContext: false,
          fromParent: false,
          nodeParams: {},
          relative: false
        }
      };

      navigation.navigate(
        '/test/path',
        'preserveViewValue',
        { title: 'Modal Title' },
        { splitView: true },
        { drawer: true }
      );

      expect(handleNavigationRequestSpy).toHaveBeenCalledWith(navRequestParams, undefined);
    });
  });

  describe('navigateToIntent', () => {
    it.each([
      { slug: null, params: null },
      { slug: 'Sales-settings', params: null },
      { slug: null, params: { project: 'pr2', user: 'john' } },
      { slug: 'Sales-settings', params: { project: 'pr2', user: 'john' } }
    ])('should call sendPostMessageToLuigiCore', (data) => {
      let payloadLink = `#?intent=${data.slug}`;

      if (data.params && Object.keys(data.params)?.length) {
        const paramList = Object.entries(data.params);

        if (paramList.length > 0) {
          payloadLink += '?';

          for (const [key, value] of paramList) {
            payloadLink += key + '=' + value + '&';
          }

          payloadLink = payloadLink.slice(0, -1);
        }
      }

      const handleNavigationRequestSpy = jest.spyOn(mockNavService, 'handleNavigationRequest');
      const navRequestParams: NavigationRequestParams = {
        modalSettings: undefined,
        newTab: false,
        options: {
          fromClosestContext: false,
          fromContext: null,
          fromParent: false,
          fromVirtualTreeRoot: false,
          nodeParams: {},
          relative: true
        },
        path: payloadLink,
        preserveView: undefined,
        preventContextUpdate: false,
        preventHistoryEntry: false,
        withoutSync: false
      };

      navigation.navigateToIntent(data.slug, data.params);

      expect(handleNavigationRequestSpy).toHaveBeenCalledWith(navRequestParams, undefined);
    });
  });

  describe('withOptions', () => {
    it('should set preventHistoryEntry option', () => {
      const result = navigation.withOptions({ preventHistoryEntry: true });

      expect(result).toBe(navigation);
      expect(navigation.preventHistoryEntry).toBe(true);
    });

    it('should set preventContextUpdate option', () => {
      const result = navigation.withOptions({ preventContextUpdate: true });

      expect(result).toBe(navigation);
      expect(navigation.preventContextUpdate).toBe(true);
    });

    it('should set both options together', () => {
      navigation.withOptions({ preventHistoryEntry: true, preventContextUpdate: true });

      expect(navigation.preventHistoryEntry).toBe(true);
      expect(navigation.preventContextUpdate).toBe(true);
    });

    it('should keep default values when options are not provided', () => {
      navigation.withOptions({});

      expect(navigation.preventHistoryEntry).toBe(false);
      expect(navigation.preventContextUpdate).toBe(false);
    });

    it('should ignore unknown options', () => {
      navigation.withOptions({ foo: 'bar' } as any);

      expect(navigation.preventHistoryEntry).toBe(false);
      expect(navigation.preventContextUpdate).toBe(false);
      expect((navigation.options as any).foo).toBeUndefined();
    });

    it('should allow explicitly setting options to false', () => {
      navigation.preventHistoryEntry = true;
      navigation.preventContextUpdate = true;

      navigation.withOptions({ preventHistoryEntry: false, preventContextUpdate: false });

      expect(navigation.preventHistoryEntry).toBe(false);
      expect(navigation.preventContextUpdate).toBe(false);
    });

    it('should return instance without modifying when a non-object is passed', () => {
      const result = navigation.withOptions('invalid' as any);

      expect(result).toBe(navigation);
      expect(navigation.preventHistoryEntry).toBe(false);
      expect(navigation.preventContextUpdate).toBe(false);
    });

    it('should return instance without modifying when null is passed', () => {
      const result = navigation.withOptions(null as any);

      expect(result).toBe(navigation);
      expect(navigation.preventHistoryEntry).toBe(false);
      expect(navigation.preventContextUpdate).toBe(false);
    });

    it('should pass options top-level to handleNavigationRequest when chained with navigate', () => {
      const handleNavigationRequestSpy = jest.spyOn(mockNavService, 'handleNavigationRequest');

      navigation.withOptions({ preventHistoryEntry: true, preventContextUpdate: true }).navigate('/overview');

      expect(handleNavigationRequestSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          path: '/overview',
          preventHistoryEntry: true,
          preventContextUpdate: true
        }),
        undefined
      );
      // the prevent flags live top-level on the request, not inside options
      const requestArg = handleNavigationRequestSpy.mock.calls[0][0] as NavigationRequestParams;
      expect(requestArg.options).not.toHaveProperty('preventHistoryEntry');
      expect(requestArg.options).not.toHaveProperty('preventContextUpdate');
    });
  });

  describe('updateTopNavigation', () => {
    it('should trigger config change for navigation', async () => {
      const configChangedSpy = jest.spyOn(luigiMock, 'configChanged');

      await navigation.updateTopNavigation();

      expect(configChangedSpy).toHaveBeenCalledWith('navigation');
    });
  });

  describe('hasBack', () => {
    it('should return false if there is no modal or preserved view in stack', () => {
      expect(navigation.hasBack()).toEqual(false);
    });

    it('should return true if there is at least one modal in stack', () => {
      mockNavService.getPreservedViewsLength.mockReturnValue(0);
      modalServiceMock.getModalStackLength.mockReturnValue(1);
      expect(navigation.hasBack()).toEqual(true);
    });

    it('should return true if there is at least one view in stack', () => {
      mockNavService.getPreservedViewsLength.mockReturnValue(1);
      modalServiceMock.getModalStackLength.mockReturnValue(0);
      expect(navigation.hasBack()).toEqual(true);
    });
  });

  describe('goBack', () => {
    it.each([{}, { foo: 'bar' }, true, false, '', 'test', [], [1, 2]])(
      'should handle "goBack" request with valid context',
      async (context) => {
        const goBackRequestSpy = jest.spyOn(mockNavService, 'handleGoBackRequest');
        jest.spyOn(mockNavService, 'getPreservedViewsLength').mockResolvedValue(1);

        navigation.goBack(context);

        expect.assertions(2);
        expect(goBackRequestSpy).toHaveBeenCalledWith(JSON.stringify(context));
        await expect(dirtyStatusService.getUnsavedChangesModalPromise()).resolves.toBeUndefined();
      }
    );

    it.each([null, undefined])('should handle "goBack" request with invalid context', async (context) => {
      const goBackRequestSpy = jest.spyOn(mockNavService, 'handleGoBackRequest');
      jest.spyOn(mockNavService, 'getPreservedViewsLength').mockResolvedValue(1);

      navigation.goBack(context);

      expect.assertions(2);
      expect(goBackRequestSpy).toHaveBeenCalledWith(context);
      await expect(dirtyStatusService.getUnsavedChangesModalPromise()).resolves.toBeUndefined();
    });

    it('should handle "goBack" request with no context', async () => {
      const goBackRequestSpy = jest.spyOn(mockNavService, 'handleGoBackRequest');
      jest.spyOn(mockNavService, 'getPreservedViewsLength').mockResolvedValue(1);

      navigation.goBack();

      expect.assertions(2);
      expect(goBackRequestSpy).toHaveBeenCalledWith(undefined);
      await expect(dirtyStatusService.getUnsavedChangesModalPromise()).resolves.toBeUndefined();
    });
  });
});
