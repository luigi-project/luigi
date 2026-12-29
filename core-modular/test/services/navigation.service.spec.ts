import { serviceRegistry } from '../../src/services/service-registry';
import { NavigationService } from '../../src/services/navigation.service';
import type { NavigationRequestParams, Node, PathData } from '../../src/types/navigation';
import { AsyncHelpers } from '../../src/utilities/helpers/async-helpers';
import { GenericHelpers } from '../../src/utilities/helpers/generic-helpers';
import { NavigationHelpers } from '../../src/utilities/helpers/navigation-helpers';
import { RoutingHelpers } from '../../src/utilities/helpers/routing-helpers';
import { ContextSwitcherHelpers } from '../../src/utilities/helpers/context-switcher-helpers';
import { UIModule } from '../../src/modules/ui-module';

describe('NavigationService', () => {
  let containerWrapper: HTMLElement;
  let activeContainer: any;
  let mockConnector: any;
  let luigiMock: any;
  let navigationService: NavigationService;
  let mockModalService: any;
  let mockNodeDataManagementService: any;

  function createMockContainer(viewurl: string): any {
    const el = document.createElement('luigi-container') as any;
    el.viewurl = viewurl;
    el.updateContext = jest.fn();
    el.updateViewUrl = jest.fn();
    return el;
  }

  function createMockElement(className: string): any {
    const el: any = {};
    Object.defineProperty(el, 'classList', {
      value: {
        classes: new Set(),
        add(...names) {
          names.forEach((name) => this.classes.add(name));
        },
        remove(...names) {
          names.forEach((name) => this.classes.delete(name));
        },
        toggle(name) {
          if (this.classes.has(name)) {
            this.classes.delete(name);
            return false;
          } else {
            this.classes.add(name);
            return true;
          }
        },
        contains(name) {
          return this.classes.has(name);
        },
        toString() {
          return Array.from(this.classes).join(' ');
        }
      },
      writable: false
    });
    el.classList.add(className);
    return el;
  }

  beforeEach(() => {
    containerWrapper = document.createElement('div');
    activeContainer = createMockContainer('/microfrontend.html');
    containerWrapper.appendChild(activeContainer);
    mockConnector = {
      getContainerWrapper: jest.fn().mockReturnValue(containerWrapper)
    };
    luigiMock = {
      getConfigValue: jest.fn(),
      getConfig: jest.fn(),
      getAsyncConfigValue: jest.fn(),
      getConfigValueAsync: jest.fn(),
      auth: jest.fn().mockReturnValue({
        isAuthorizationEnabled: jest.fn()
      }),
      featureToggles: jest.fn().mockReturnValue({
        getActiveFeatureToggleList: jest.fn()
      }),
      getEngine: () => ({
        _connector: mockConnector
      })
    };
    navigationService = new NavigationService(luigiMock);

    mockModalService = {
      clearModalStack: jest.fn(),
      closeModals: jest.fn(),
      closeModalsWithDirtyCheck: jest.fn().mockResolvedValue(true)
    };
    mockNodeDataManagementService = {
      setChildren: jest.fn(),
      getChildren: jest.fn(),
      hasChildren: jest.fn(),
      setRootNode: jest.fn(),
      getRootNode: jest.fn(),
      hasRootNode: jest.fn(),
      deleteNodesRecursively: jest.fn(),
      deleteCache: jest.fn(),
      dataManagement: {} as any,
      navPath: '' as any
    };
    jest.spyOn(serviceRegistry, 'get').mockImplementation((service: any) => {
      if (service.name === 'ModalService') {
        return mockModalService;
      }
      if (service.name === 'NodeDataManagementService') {
        return mockNodeDataManagementService;
      }
      if (service.name === 'DirtyStatusService') {
        return {
          getUnsavedChangesModalPromise: jest.fn().mockResolvedValue(undefined),
          shouldShowUnsavedChangesModal: jest.fn().mockReturnValue(false)
        };
      }
    });
  });

  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('NavigationService.onNodeChange', () => {
    let prevNode: Node;
    let nextNode: Node;

    beforeEach(async () => {
      prevNode = { label: 'prev', children: [] };
      nextNode = { label: 'next', children: [] };
    });

    it('should call nodeChangeHook function if it is a function', () => {
      const hook = jest.fn();
      luigiMock.getConfigValue.mockReturnValue(hook);

      navigationService.onNodeChange(prevNode, nextNode);

      expect(hook).toHaveBeenCalledWith(prevNode, nextNode);
    });

    it('should not call nodeChangeHook if it is undefined', () => {
      luigiMock.getConfigValue.mockReturnValue(undefined);
      // No error should be thrown
      expect(() => navigationService.onNodeChange(prevNode, nextNode)).not.toThrow();
    });

    it('should warn if nodeChangeHook is not a function but defined', () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      luigiMock.getConfigValue.mockReturnValue('notAFunction');

      navigationService.onNodeChange(prevNode, nextNode);

      expect(warnSpy).toHaveBeenCalledWith('nodeChangeHook is not a function!');
      warnSpy.mockRestore();
    });
  });

  describe('NavigationService.shouldPreventNavigation', () => {
    it('should prevent navigation if node has activation handler defined', async () => {
      const node: Node = {
        label: 'test',
        onNodeActivation: jest.fn().mockReturnValue(false)
      };

      expect(await navigationService.shouldPreventNavigation(node)).toEqual(true);
    });

    it('should not prevent navigation if node has activation handler undefined', async () => {
      const node: Node = {
        label: 'test',
        onNodeActivation: undefined
      };

      expect(await navigationService.shouldPreventNavigation(node)).toEqual(false);
    });
  });

  describe('NavigationService.shouldPreventNavigationForPath', () => {
    it('should prevent navigation for path if navigation is prevented', async () => {
      const nodepath = '/modal/path';

      navigationService.extractDataFromPath = jest.fn().mockReturnValue({ nodeObject: {}, pathData: {} });
      navigationService.shouldPreventNavigation = jest.fn().mockReturnValue(true);

      expect(await navigationService.shouldPreventNavigationForPath(nodepath)).toEqual(true);
    });

    it('should not prevent navigation for path if navigation is not prevented', async () => {
      const nodepath = '/modal/path';

      navigationService.extractDataFromPath = jest.fn().mockReturnValue({ nodeObject: {}, pathData: {} });
      navigationService.shouldPreventNavigation = jest.fn().mockReturnValue(false);

      expect(await navigationService.shouldPreventNavigationForPath(nodepath)).toEqual(false);
    });
  });

  describe('NavigationService.openViewInNewTab', () => {
    let windowOpenSpy: jest.SpyInstance;

    beforeEach(() => {
      (window as any).open = jest.fn();
      windowOpenSpy = jest.spyOn(window as any, 'open');
    });

    afterEach(() => {
      windowOpenSpy.mockRestore();
    });

    it('should open view in new tab if navigation is not prevented', async () => {
      const nodepath = '/modal/path';

      navigationService.shouldPreventNavigationForPath = jest.fn().mockReturnValue(false);

      await navigationService.openViewInNewTab(nodepath);

      expect(windowOpenSpy).toHaveBeenCalledWith(window.location.origin + nodepath, '_blank', 'noopener,noreferrer');
    });

    it('should not open view in new tab if navigation is prevented', async () => {
      const nodepath = '/modal/path';

      navigationService.shouldPreventNavigationForPath = jest.fn().mockReturnValue(true);

      await navigationService.openViewInNewTab(nodepath);

      expect(windowOpenSpy).not.toHaveBeenCalled();
    });
  });

  // describe('NavigationService.getParentNode', () => {
  //   it('should return undefined if selectedNode is undefined', () => {
  //     const parentNode = navigationService.getParentNode(undefined, { nodesInPath: [] });
  //     expect(parentNode).toBeUndefined();
  //   });

  //   it('should return undefined if selectedNode is root node', () => {
  //     const pathData = {
  //       nodesInPath: [{}, { pathSegment: 'root' }]
  //     };
  //     const selectedNode: Node = { pathSegment: 'root', children: [] };

  //     const parentNode = navigationService.getParentNode(selectedNode, pathData);
  //     expect(parentNode).toBeUndefined();
  //   });

  //   it('should return the correct parent node', () => {
  //     const parent: Node = { pathSegment: 'parent', children: [] };
  //     const pathData = {
  //       nodesInPath: [{}, parent, { pathSegment: 'child' }]
  //     };
  //     const selectedNode: Node = { pathSegment: 'child', children: []  };

  //     const parentNode = navigationService.getParentNode(selectedNode, pathData);
  //     expect(parentNode).toBe(parent);
  //   });
  // });

  describe('NavigationService.findMatchingNode', () => {
    it('should return the matching node based on path segment', () => {
      const nodes: Node[] = [
        { pathSegment: 'home', children: [] },
        { pathSegment: 'about', children: [] }
      ];

      const matchingNode = navigationService.findMatchingNode('about', nodes);
      expect(matchingNode).toBe(nodes[1]);
    });

    it('should return undefined if no matching node is found', () => {
      const nodes: Node[] = [
        { pathSegment: 'home', children: [] },
        { pathSegment: 'about', children: [] }
      ];

      const matchingNode = navigationService.findMatchingNode('contact', nodes);
      expect(matchingNode).toBeUndefined();
    });
    it('should return undefined if nodes array is empty', () => {
      const nodes: Node[] = [];

      const matchingNode = navigationService.findMatchingNode('home', nodes);
      expect(matchingNode).toBeUndefined();
    });
  });

  describe('NavigationService.getPathData', () => {
    it('should return path data with pathParams included', async () => {
      const cfg = {
        navigation: {
          nodes: [
            {
              pathSegment: 'home',
              children: [
                {
                  pathSegment: ':id',
                  children: []
                }
              ]
            }
          ],
          globalContext: {}
        }
      };
      luigiMock.getConfig.mockReturnValue(cfg);
      luigiMock.getConfigValueAsync.mockReturnValue(cfg.navigation.nodes);

      const path = 'home/123';
      const pathData = await navigationService.getPathData(path);

      expect(pathData.pathParams).toEqual({ id: '123' });
    });
    it('should return path data with empty pathParams if no dynamic segments', async () => {
      const cfg = {
        navigation: {
          nodes: [
            {
              pathSegment: 'home',
              children: []
            }
          ],
          globalContext: {}
        }
      };
      luigiMock.getConfig.mockReturnValue(cfg);

      const path = 'home';
      const pathData = await navigationService.getPathData(path);

      expect(pathData.pathParams).toEqual({});
    });
    it('should return path data with empty pathParams if no matching nodes', async () => {
      const cfg = {
        navigation: {
          nodes: [
            {
              pathSegment: 'home',
              children: []
            }
          ],
          globalContext: {}
        }
      };
      luigiMock.getConfig.mockReturnValue(cfg);

      const path = 'unknown/path';
      const pathData = await navigationService.getPathData(path);

      expect(pathData.pathParams).toEqual({});
    });
    it('should return path data with correct selectedNode and selectedNodeChildren', async () => {
      const cfg = {
        navigation: {
          nodes: [
            {
              pathSegment: 'home',
              children: [
                {
                  pathSegment: 'dashboard',
                  children: []
                }
              ]
            }
          ],
          globalContext: {}
        }
      };
      luigiMock.getConfig.mockReturnValue(cfg);
      luigiMock.getConfigValueAsync.mockReturnValue(cfg.navigation.nodes);

      const path = 'home/dashboard';
      const pathData = await navigationService.getPathData(path);
      const expectedNode = cfg.navigation.nodes[0].children[0];
      (expectedNode as any).context = {};
      expect(pathData.selectedNode).toEqual(expectedNode);
      expect(pathData.selectedNodeChildren).toEqual([]);
    });
    it('should return path data with undefined selectedNode and rootNodes as selectedNodeChildren for unknown path', async () => {
      const cfg = {
        navigation: {
          nodes: [
            {
              pathSegment: 'home',
              children: [],
              isRootNode: true
            }
          ],
          globalContext: {}
        }
      };
      luigiMock.getConfig.mockReturnValue(cfg);
      luigiMock.getConfigValueAsync.mockReturnValue(cfg.navigation.nodes);

      const path = 'unknown/path';
      const pathData = await navigationService.getPathData(path);

      expect(pathData.selectedNode).toBeUndefined();
      expect(pathData.selectedNodeChildren).toEqual(cfg.navigation.nodes);
    });
    it('should return path data with rootNodes as selectedNodeChildren for root path', async () => {
      const cfg = {
        navigation: {
          nodes: [
            {
              pathSegment: 'home',
              children: [],
              isRootNode: true
            }
          ],
          globalContext: {}
        }
      };
      luigiMock.getConfig.mockReturnValue(cfg);
      luigiMock.getConfigValueAsync.mockReturnValue(cfg.navigation.nodes);

      const path = '';
      const pathData = await navigationService.getPathData(path);

      expect(pathData.selectedNode).toBeUndefined();
      expect(pathData.selectedNodeChildren).toEqual(cfg.navigation.nodes);
    });
    it('should handle trailing slashes in path correctly', async () => {
      const cfg = {
        navigation: {
          nodes: [
            {
              pathSegment: 'home',
              children: [
                {
                  pathSegment: 'dashboard',
                  children: []
                }
              ]
            }
          ],
          globalContext: {}
        }
      };
      luigiMock.getConfig.mockReturnValue(cfg);
      luigiMock.getConfigValueAsync.mockReturnValue(cfg.navigation.nodes);

      const path = 'home/dashboard/';
      const pathData = await navigationService.getPathData(path);
      let expectedNode = cfg.navigation.nodes[0].children[0];
      (expectedNode as any).context = {};
      expect(pathData.selectedNode).toEqual(expectedNode);
      expect(pathData.selectedNodeChildren).toEqual([]);
    });
    it('inhert context from globalContext', async () => {
      const cfg = {
        navigation: {
          nodes: [
            {
              pathSegment: 'home',
              children: []
            }
          ],
          globalContext: {
            user: 'testUser',
            theme: 'dark'
          }
        }
      };
      luigiMock.getConfig.mockReturnValue(cfg);
      luigiMock.getConfigValueAsync.mockReturnValue(cfg.navigation.nodes);

      const path = 'home';
      const pathData = await navigationService.getPathData(path);

      expect(pathData.selectedNode?.context).toEqual({
        ...cfg.navigation.globalContext,
        parentNavigationContexts: []
      });
    });
    it('should return empty context if no globalContext is defined', async () => {
      const cfg = {
        navigation: {
          nodes: [
            {
              pathSegment: 'home',
              children: []
            }
          ]
          // no globalContext
        }
      };
      luigiMock.getConfig.mockReturnValue(cfg);
      luigiMock.getConfigValueAsync.mockReturnValue(cfg.navigation.nodes);

      const path = 'home';
      const pathData = await navigationService.getPathData(path);

      expect(pathData.selectedNode?.context).toEqual({ parentNavigationContexts: [] });
    });
    it('should merge globalContext with node context, node context takes precedence', async () => {
      const cfg = {
        navigation: {
          nodes: [
            {
              pathSegment: 'home',
              context: { theme: 'light' },
              children: []
            }
          ],
          globalContext: {
            user: 'testUser',
            theme: 'dark'
          }
        }
      };
      luigiMock.getConfig.mockReturnValue(cfg);
      luigiMock.getConfigValueAsync.mockReturnValue(cfg.navigation.nodes);

      const path = 'home';
      const pathData = await navigationService.getPathData(path);

      expect(pathData.selectedNode?.context).toEqual({
        user: 'testUser',
        theme: 'light',
        parentNavigationContexts: []
      });
    });
    it('inhert context from parent nodes', async () => {
      const cfg = {
        navigation: {
          nodes: [
            {
              pathSegment: 'home',
              context: { region: 'US' },
              children: [
                {
                  pathSegment: 'dashboard',
                  context: { theme: 'dark' },
                  children: []
                }
              ]
            }
          ],
          globalContext: { user: 'testUser' }
        }
      };
      luigiMock.getConfig.mockReturnValue(cfg);
      luigiMock.getConfigValueAsync.mockReturnValue(cfg.navigation.nodes);

      const path = 'home/dashboard';
      const pathData = await navigationService.getPathData(path);

      expect(pathData.selectedNode?.context).toEqual({
        user: 'testUser',
        region: 'US',
        theme: 'dark',
        parentNavigationContexts: []
      });
    });
  });

  describe('NavigationService.navItemClick', () => {
    afterEach(() => {
      jest.clearAllMocks();
    });

    it('should handle external link', async () => {
      const openExternalLinkSpy = jest.spyOn(NavigationHelpers, 'openExternalLink').mockImplementation(() => {});
      const i18nMock = { getCurrentLocale: () => 'en' };
      const navigateSpy = jest.fn();

      luigiMock.i18n = jest.fn().mockReturnValue(i18nMock);
      luigiMock.navigation = jest.fn().mockReturnValue({
        navigate: navigateSpy
      });

      const node = {
        label: 'External Link',
        context: { someValue: 'bar' },
        externalLink: {
          url: 'https://sap.com/overview'
        }
      };

      await navigationService.navItemClick(node as any);

      expect(openExternalLinkSpy).toHaveBeenCalledWith(
        {
          url: 'https://sap.com/overview'
        },
        {}
      );
      expect(navigateSpy).not.toHaveBeenCalled();
    });

    it('should handle external link with standard context templating', async () => {
      const openExternalLinkSpy = jest.spyOn(NavigationHelpers, 'openExternalLink').mockImplementation(() => {});
      const i18nMock = { getCurrentLocale: () => 'en' };
      const navigateSpy = jest.fn();

      luigiMock.i18n = jest.fn().mockReturnValue(i18nMock);
      luigiMock.navigation = jest.fn().mockReturnValue({
        navigate: navigateSpy
      });

      const node = {
        label: 'Context Value Replacement',
        context: { someValue: 'bar' },
        externalLink: {
          url: 'https://sap.com/{i18n.currentLocale}?foo={context.someValue}'
        }
      };

      await navigationService.navItemClick(node as any);

      expect(openExternalLinkSpy).toHaveBeenCalledWith(
        {
          url: 'https://sap.com/en?foo=bar'
        },
        {}
      );
      expect(navigateSpy).not.toHaveBeenCalled();
    });

    it('should handle external link with context templating plus path params', async () => {
      const openExternalLinkSpy = jest.spyOn(NavigationHelpers, 'openExternalLink').mockImplementation(() => {});
      const i18nMock = { getCurrentLocale: () => 'en' };
      const navigateSpy = jest.fn();

      luigiMock.i18n = jest.fn().mockReturnValue(i18nMock);
      luigiMock.navigation = jest.fn().mockReturnValue({
        navigate: navigateSpy
      });

      const node = {
        label: 'Context Value Replacement',
        pathSegment: ':tenantId',
        externalLink: {
          url: 'https://example.com/:tenantId/docs'
        }
      };

      await navigationService.navItemClick(node as any, { pathParams: { tenantId: 'myTenant' } } as any);

      expect(openExternalLinkSpy).toHaveBeenCalledWith(
        {
          url: 'https://example.com/myTenant/docs'
        },
        {
          tenantId: 'myTenant'
        }
      );
      expect(navigateSpy).not.toHaveBeenCalled();
    });

    it('should handle external link with context templating plus selected node context', async () => {
      const openExternalLinkSpy = jest.spyOn(NavigationHelpers, 'openExternalLink').mockImplementation(() => {});
      const i18nMock = { getCurrentLocale: () => 'en' };
      const navigateSpy = jest.fn();

      luigiMock.i18n = jest.fn().mockReturnValue(i18nMock);
      luigiMock.navigation = jest.fn().mockReturnValue({
        navigate: navigateSpy
      });

      const node = {
        label: 'Context Value Replacement',
        context: { tenantId: 'tenantA' },
        externalLink: {
          url: 'https://example.com/{context.tenantId}/docs'
        }
      };

      await navigationService.navItemClick(node as any, { selectedNode: { context: { tenantId: 'tenantB' } } } as any);

      expect(openExternalLinkSpy).toHaveBeenCalledWith(
        {
          url: 'https://example.com/tenantB/docs'
        },
        {}
      );
      expect(navigateSpy).not.toHaveBeenCalled();
    });

    it('should navigate to the given path', async () => {
      const navigateSpy = jest.fn();

      luigiMock.navigation = jest.fn().mockReturnValue({
        navigate: navigateSpy
      });

      jest.spyOn(RoutingHelpers, 'getNodePath').mockReturnValue('/home');
      jest.spyOn(GenericHelpers, 'replaceVars').mockReturnValue('/home');

      const node = {
        pathSegment: 'home',
        children: [],
        isRootNode: true
      };

      const pathData: PathData = {
        pathParams: {},
        rootNodes: []
      };

      await navigationService.navItemClick(node, pathData);

      expect(navigateSpy).toHaveBeenCalledWith('/home');
    });

    it('should not navigate if node is undefined', () => {
      const navigateSpy = jest.fn();
      luigiMock.navigation = jest.fn().mockReturnValue({
        navigate: navigateSpy
      });

      const pathData: PathData = {
        pathParams: {},
        rootNodes: []
      };

      jest.spyOn(RoutingHelpers, 'getNodePath').mockReturnValue(undefined as any);
      jest.spyOn(GenericHelpers, 'replaceVars').mockReturnValue(undefined as any);

      navigationService.navItemClick({ pathSegment: 'home' } as any, pathData);

      expect(navigateSpy).not.toHaveBeenCalled();
    });

    it('should navigate to absolute link path', async () => {
      const navigateSpy = jest.fn();
      luigiMock.navigation = jest.fn().mockReturnValue({
        navigate: navigateSpy
      });

      const node = {
        link: '/home/settings',
        label: 'Go to absolute path'
      };

      await navigationService.navItemClick(node as any);

      expect(navigateSpy).toHaveBeenCalledWith('/home/settings');
    });

    it('should resolve relative link path against parent node', async () => {
      const navigateSpy = jest.fn();
      luigiMock.navigation = jest.fn().mockReturnValue({
        navigate: navigateSpy
      });

      const parentNode = {
        pathSegment: 'pr1',
        parent: { pathSegment: 'projects', parent: null }
      };

      const node = {
        link: 'dps/dps1',
        label: 'Go to relative path',
        parent: parentNode
      };

      jest.spyOn(RoutingHelpers, 'getNodePath').mockReturnValue('/projects/pr1');

      await navigationService.navItemClick(node as any);

      expect(RoutingHelpers.getNodePath).toHaveBeenCalledWith(parentNode);
      expect(navigateSpy).toHaveBeenCalledWith('/projects/pr1/dps/dps1');
    });

    it('should resolve relative link path without parent to root-relative', async () => {
      const navigateSpy = jest.fn();
      luigiMock.navigation = jest.fn().mockReturnValue({
        navigate: navigateSpy
      });

      const node = {
        link: 'some/path',
        label: 'Relative without parent',
        parent: undefined
      };

      await navigationService.navItemClick(node as any);

      expect(navigateSpy).toHaveBeenCalledWith('/some/path');
    });

    it('should resolve relative link path when parent has dynamic path parameters', async () => {
      const navigateSpy = jest.fn();
      luigiMock.navigation = jest.fn().mockReturnValue({
        navigate: navigateSpy
      });

      const parentNode = {
        pathSegment: ':projectId',
        parent: { pathSegment: 'projects', parent: null }
      };

      const node = {
        link: 'settings/general',
        label: 'Go to settings',
        parent: parentNode
      };

      jest.spyOn(RoutingHelpers, 'getNodePath').mockReturnValue('/projects/:projectId');

      await navigationService.navItemClick(node as any);

      expect(RoutingHelpers.getNodePath).toHaveBeenCalledWith(parentNode);
      expect(navigateSpy).toHaveBeenCalledWith('/projects/:projectId/settings/general');
    });

    it('should open modal instead of navigating when openNodeInModal is true', async () => {
      const navigateSpy = jest.fn();
      const openAsModalSpy = jest.fn();
      luigiMock.navigation = jest.fn().mockReturnValue({
        navigate: navigateSpy,
        openAsModal: openAsModalSpy
      });

      jest.spyOn(RoutingHelpers, 'getNodePath').mockReturnValue('/projects/pr1/settings');
      jest.spyOn(GenericHelpers, 'replaceVars').mockReturnValue('/projects/pr1/settings');

      const node = {
        pathSegment: 'settings',
        label: 'Settings',
        openNodeInModal: true,
        children: []
      };

      const pathData: PathData = {
        pathParams: {},
        rootNodes: []
      };

      await navigationService.navItemClick(node, pathData);

      expect(openAsModalSpy).toHaveBeenCalledWith('/projects/pr1/settings', {});
      expect(navigateSpy).not.toHaveBeenCalled();
    });

    it('should pass modal settings to openAsModal when openNodeInModal is an object', async () => {
      const navigateSpy = jest.fn();
      const openAsModalSpy = jest.fn();
      luigiMock.navigation = jest.fn().mockReturnValue({
        navigate: navigateSpy,
        openAsModal: openAsModalSpy
      });

      jest.spyOn(RoutingHelpers, 'getNodePath').mockReturnValue('/projects/pr1/settings');
      jest.spyOn(GenericHelpers, 'replaceVars').mockReturnValue('/projects/pr1/settings');

      const modalSettings = { size: 'm', title: 'Settings' };
      const node = {
        pathSegment: 'settings',
        label: 'Settings',
        openNodeInModal: modalSettings,
        children: []
      };

      const pathData: PathData = {
        pathParams: {},
        rootNodes: []
      };

      await navigationService.navItemClick(node, pathData);

      expect(openAsModalSpy).toHaveBeenCalledWith('/projects/pr1/settings', modalSettings);
      expect(navigateSpy).not.toHaveBeenCalled();
    });

    it('should replace path params when opening modal', async () => {
      const openAsModalSpy = jest.fn();
      luigiMock.navigation = jest.fn().mockReturnValue({
        navigate: jest.fn(),
        openAsModal: openAsModalSpy
      });

      jest.spyOn(RoutingHelpers, 'getNodePath').mockReturnValue('/projects/:projectId/settings');
      jest.spyOn(GenericHelpers, 'replaceVars').mockReturnValue('/projects/pr1/settings');

      const node = {
        pathSegment: 'settings',
        label: 'Settings',
        openNodeInModal: true,
        children: []
      };

      const pathData: PathData = {
        pathParams: { projectId: 'pr1' },
        rootNodes: []
      };

      await navigationService.navItemClick(node, pathData);

      expect(GenericHelpers.replaceVars).toHaveBeenCalledWith(
        '/projects/:projectId/settings',
        { projectId: 'pr1' },
        ':',
        false
      );
      expect(openAsModalSpy).toHaveBeenCalledWith('/projects/pr1/settings', {});
    });
  });

  describe('NavigationService.handleNavigationRequest', () => {
    beforeEach(() => {
      const cfg = {
        routing: {
          useHashRouting: true
        }
      };
      luigiMock.getConfig.mockReturnValue(cfg);
      jest.spyOn(RoutingHelpers, 'pathExists').mockResolvedValue(true);
    });

    it('should not navigate when navigation for path is prevented', async () => {
      const openViewInNewTabSpy = jest.spyOn(navigationService, 'openViewInNewTab');
      const pushStateSpy = jest.spyOn(window.history, 'pushState');
      const dispatchEventSpy = jest.spyOn(window, 'dispatchEvent');
      const navRequestParams: NavigationRequestParams = {
        modalSettings: undefined,
        newTab: false,
        path: '/not-navigated',
        preserveView: undefined,
        preventContextUpdate: false,
        preventHistoryEntry: false,
        withoutSync: false
      };

      jest.spyOn(navigationService, 'buildPath').mockResolvedValue('/not-navigated');
      navigationService.shouldPreventNavigationForPath = jest.fn().mockReturnValue(true);

      await navigationService.handleNavigationRequest(navRequestParams);

      expect(openViewInNewTabSpy).not.toHaveBeenCalled();
      expect(pushStateSpy).not.toHaveBeenCalled();
      expect(dispatchEventSpy).not.toHaveBeenCalled();
    });

    it('should call openAsModal if modalSettings are provided', async () => {
      const openAsModalMock = jest.fn();
      jest.spyOn(navigationService, 'buildPath').mockResolvedValue('/modal/path');
      const navRequestParams: NavigationRequestParams = {
        modalSettings: { size: 'l' },
        newTab: false,
        options: {
          fromVirtualTreeRoot: false,
          fromClosestContext: false,
          fromParent: false,
          nodeParams: {}
        },
        path: '/modal/path',
        preserveView: undefined,
        preventContextUpdate: false,
        preventHistoryEntry: false,
        withoutSync: false
      };

      luigiMock.navigation = jest.fn().mockReturnValue({ openAsModal: openAsModalMock });

      await navigationService.handleNavigationRequest(navRequestParams, jest.fn());

      expect(openAsModalMock).toHaveBeenCalledWith('/modal/path', { size: 'l' }, expect.any(Function));
    });

    it('should call openAsModal even when the path equals the current location', async () => {
      const openAsModalMock = jest.fn();
      jest.spyOn(navigationService, 'buildPath').mockResolvedValue('/projects/pr2');
      jest.spyOn(RoutingHelpers, 'getCurrentPath').mockReturnValue({ path: '/projects/pr2', query: '' });
      const navRequestParams: NavigationRequestParams = {
        modalSettings: { size: 'l', keepPrevious: true },
        newTab: false,
        path: '/projects/pr2',
        preserveView: undefined,
        preventContextUpdate: false,
        preventHistoryEntry: false,
        withoutSync: false
      };

      luigiMock.navigation = jest.fn().mockReturnValue({ openAsModal: openAsModalMock });

      await navigationService.handleNavigationRequest(navRequestParams, jest.fn());

      expect(openAsModalMock).toHaveBeenCalledWith(
        '/projects/pr2',
        { size: 'l', keepPrevious: true },
        expect.any(Function)
      );
    });

    it('should call openAsDrawer even when the path equals the current location', async () => {
      const openAsDrawerMock = jest.fn();
      jest.spyOn(navigationService, 'buildPath').mockResolvedValue('/projects/pr2');
      jest.spyOn(RoutingHelpers, 'getCurrentPath').mockReturnValue({ path: '/projects/pr2', query: '' });
      const navRequestParams: NavigationRequestParams = {
        drawerSettings: { size: 's' },
        newTab: false,
        path: '/projects/pr2',
        preserveView: undefined,
        preventContextUpdate: false,
        preventHistoryEntry: false,
        withoutSync: false
      };

      luigiMock.navigation = jest.fn().mockReturnValue({ openAsDrawer: openAsDrawerMock });

      await navigationService.handleNavigationRequest(navRequestParams, jest.fn());

      expect(openAsDrawerMock).toHaveBeenCalledWith('/projects/pr2', { size: 's' }, expect.any(Function));
    });

    it('should reload the current microfrontend without changing history when navigating to the current location', async () => {
      luigiMock.getConfig.mockReturnValue({ routing: { useHashRouting: false } });
      jest.spyOn(navigationService, 'buildPath').mockResolvedValue('/projects/pr2');
      jest.spyOn(RoutingHelpers, 'getCurrentPath').mockReturnValue({ path: '/projects/pr2', query: '' });

      // Active main container that must be dropped and rebuilt (parity with classic core).
      const activeContainer = document.createElement('luigi-container');
      const removeSpy = jest.spyOn(activeContainer, 'remove');
      const containerWrapper = document.createElement('div');
      containerWrapper.appendChild(activeContainer);
      luigiMock.getEngine = jest.fn().mockReturnValue({
        _connector: { getContainerWrapper: jest.fn().mockReturnValue(containerWrapper) }
      });
      const handleRouteChangeSpy = jest.fn().mockResolvedValue(undefined);
      (UIModule as any).routingService = { handleRouteChange: handleRouteChangeSpy };

      const pushStateSpy = jest.spyOn(window.history, 'pushState').mockImplementation(() => {});
      const dispatchEventSpy = jest.spyOn(window, 'dispatchEvent').mockImplementation(() => true);
      const navRequestParams: NavigationRequestParams = {
        modalSettings: undefined,
        newTab: false,
        path: '/projects/pr2',
        preserveView: undefined,
        preventContextUpdate: false,
        preventHistoryEntry: false,
        withoutSync: false
      };

      await navigationService.handleNavigationRequest(navRequestParams);

      // Same-path navigation must not add a history entry / dispatch a route change ...
      expect(pushStateSpy).not.toHaveBeenCalled();
      expect(dispatchEventSpy).not.toHaveBeenCalled();
      // ... but it must drop the active container and re-run route handling to rebuild it.
      expect(removeSpy).toHaveBeenCalled();
      expect(handleRouteChangeSpy).toHaveBeenCalledWith({ path: '/projects/pr2', query: '' });

      pushStateSpy.mockRestore();
      dispatchEventSpy.mockRestore();
    });

    it('should reload a view-group microfrontend by removing + rebuilding the container (same-path)', async () => {
      luigiMock.getConfig.mockReturnValue({ routing: { useHashRouting: false } });
      jest.spyOn(navigationService, 'buildPath').mockResolvedValue('/projects/pr2');
      jest.spyOn(RoutingHelpers, 'getCurrentPath').mockReturnValue({ path: '/projects/pr2', query: '' });

      // A view-group container shares one element in core-modular (no separate hidden cache), so a
      // same-path reload drops + rebuilds it just like any other container — a true reload.
      const activeContainer = document.createElement('luigi-container') as any;
      activeContainer.viewGroup = 'group1';
      activeContainer.viewurl = 'http://localhost:4400/microfrontend.html#child2';
      const removeSpy = jest.spyOn(activeContainer, 'remove');
      const containerWrapper = document.createElement('div');
      containerWrapper.appendChild(activeContainer);
      luigiMock.getEngine = jest.fn().mockReturnValue({
        _connector: { getContainerWrapper: jest.fn().mockReturnValue(containerWrapper) }
      });
      const handleRouteChangeSpy = jest.fn().mockResolvedValue(undefined);
      (UIModule as any).routingService = { handleRouteChange: handleRouteChangeSpy };

      const navRequestParams: NavigationRequestParams = {
        modalSettings: undefined,
        newTab: false,
        path: '/projects/pr2',
        preserveView: undefined,
        preventContextUpdate: false,
        preventHistoryEntry: false,
        withoutSync: false
      };

      await navigationService.handleNavigationRequest(navRequestParams);

      // Reload = remove the active container and re-run route handling to rebuild it.
      expect(removeSpy).toHaveBeenCalled();
      expect(handleRouteChangeSpy).toHaveBeenCalledWith({ path: '/projects/pr2', query: '' });
    });

    it('should close modals and update history if no modalSettings and not using hash routing', async () => {
      luigiMock.getConfig.mockReturnValue({ routing: { useHashRouting: false } });

      const navRequestParams: NavigationRequestParams = {
        path: '/normal/path'
      };
      const pushStateSpy = jest.spyOn(window.history, 'pushState').mockImplementation(() => {});
      const dispatchEventSpy = jest.spyOn(window, 'dispatchEvent').mockImplementation(() => true);

      await navigationService.handleNavigationRequest(navRequestParams);

      expect(mockModalService.closeModalsWithDirtyCheck).toHaveBeenCalled();
      expect(pushStateSpy).toHaveBeenCalledWith({ path: '/normal/path' }, '', '/normal/path');
      expect(dispatchEventSpy).toHaveBeenCalledWith(expect.any(CustomEvent));

      pushStateSpy.mockRestore();
      dispatchEventSpy.mockRestore();
    });

    it('should set location.hash if useHashRouting is true', async () => {
      luigiMock.getConfig.mockReturnValue({ routing: { useHashRouting: true } });

      const navRequestParams: NavigationRequestParams = {
        path: '/hash/path'
      };
      const originalHash = window.location.hash;

      await navigationService.handleNavigationRequest(navRequestParams);

      expect(window.location.hash).toBe('#/hash/path');

      window.location.hash = originalHash;
    });

    it('should dispatch CustomEvent with preventContextUpdate detail instead of setting location.hash directly', async () => {
      luigiMock.getConfig.mockReturnValue({ routing: { useHashRouting: true } });

      const pushStateSpy = jest.spyOn(window.history, 'pushState').mockImplementation(() => {});
      const dispatchEventSpy = jest.spyOn(window, 'dispatchEvent').mockImplementation(() => true);
      const navRequestParams: NavigationRequestParams = {
        modalSettings: undefined,
        newTab: false,
        path: '/projects',
        preserveView: undefined,
        preventContextUpdate: true,
        preventHistoryEntry: false,
        withoutSync: false
      };

      await navigationService.handleNavigationRequest(navRequestParams);

      expect(mockModalService.closeModalsWithDirtyCheck).toHaveBeenCalled();
      expect(pushStateSpy).toHaveBeenCalledWith({ path: '/#/projects' }, '', '/#/projects');
      expect(dispatchEventSpy).toHaveBeenCalledWith(expect.any(CustomEvent));

      const dispatchedEvent = dispatchEventSpy.mock.calls[0][0] as CustomEvent;

      expect(dispatchedEvent.type).toEqual('hashchange');
      expect(dispatchedEvent.detail).toEqual({
        preserveView: false,
        preventContextUpdate: true,
        preventHistoryEntry: false,
        withoutSync: false
      });

      pushStateSpy.mockRestore();
      dispatchEventSpy.mockRestore();
    });

    it('should navigate to a path in new browser tab', async () => {
      const openViewInNewTabSpy = jest.spyOn(navigationService, 'openViewInNewTab');
      jest.spyOn(navigationService, 'buildPath').mockResolvedValue('/test/path');
      const pushStateSpy = jest.spyOn(window.history, 'pushState');
      const dispatchEventSpy = jest.spyOn(window, 'dispatchEvent');
      const navRequestParams: NavigationRequestParams = {
        modalSettings: undefined,
        newTab: true,
        path: '/test/path',
        preserveView: undefined,
        preventContextUpdate: false,
        preventHistoryEntry: false,
        withoutSync: false
      };

      navigationService.shouldPreventNavigationForPath = jest.fn().mockReturnValue(false);

      await navigationService.handleNavigationRequest(navRequestParams);

      expect(mockModalService.closeModalsWithDirtyCheck).toHaveBeenCalled();
      expect(openViewInNewTabSpy).toHaveBeenCalledWith('/test/path');
      expect(pushStateSpy).not.toHaveBeenCalled();
      expect(dispatchEventSpy).not.toHaveBeenCalled();
    });

    it('should close modals and update history if no modalSettings and using withoutSync', async () => {
      luigiMock.getConfig.mockReturnValue({ routing: { useHashRouting: false } });

      const pushStateSpy = jest.spyOn(window.history, 'pushState').mockImplementation(() => {});
      const dispatchEventSpy = jest.spyOn(window, 'dispatchEvent').mockImplementation(() => true);
      const navRequestParams: NavigationRequestParams = {
        modalSettings: undefined,
        newTab: false,
        path: '/normal/path',
        preserveView: undefined,
        preventContextUpdate: false,
        preventHistoryEntry: false,
        withoutSync: true
      };

      await navigationService.handleNavigationRequest(navRequestParams);

      expect(mockModalService.closeModalsWithDirtyCheck).toHaveBeenCalled();
      expect(pushStateSpy).toHaveBeenCalledWith({ path: '/normal/path' }, '', '/normal/path');
      expect(dispatchEventSpy).toHaveBeenCalledWith(
        expect.any(
          CustomEvent<{
            preventContextUpdate: boolean;
            preventHistoryEntry: boolean;
            withoutSync: boolean;
          }>
        )
      );

      const dispatchedEvent = dispatchEventSpy.mock.calls[0][0] as CustomEvent;

      expect(dispatchedEvent.type).toEqual('popstate');
      expect(dispatchedEvent.detail).toEqual({
        preserveView: false,
        preventContextUpdate: false,
        preventHistoryEntry: false,
        withoutSync: true
      });

      pushStateSpy.mockRestore();
      dispatchEventSpy.mockRestore();
    });

    it('should close modals and replace history state if no modalSettings and using preventHistoryEntry', async () => {
      luigiMock.getConfig.mockReturnValue({ routing: { useHashRouting: false } });
      const pushStateSpy = jest.spyOn(window.history, 'pushState').mockImplementation(() => {});
      const replaceStateSpy = jest.spyOn(window.history, 'replaceState').mockImplementation(() => {});
      const dispatchEventSpy = jest.spyOn(window, 'dispatchEvent').mockImplementation(() => true);
      const navRequestParams: NavigationRequestParams = {
        modalSettings: undefined,
        newTab: false,
        path: '/normal/path',
        preserveView: undefined,
        preventContextUpdate: false,
        preventHistoryEntry: true,
        withoutSync: false
      };

      await navigationService.handleNavigationRequest(navRequestParams);

      expect(mockModalService.closeModalsWithDirtyCheck).toHaveBeenCalled();
      expect(pushStateSpy).not.toHaveBeenCalled();
      expect(replaceStateSpy).toHaveBeenCalledWith({ path: '/normal/path' }, '', '/normal/path');
      expect(dispatchEventSpy).toHaveBeenCalledWith(
        expect.any(
          CustomEvent<{
            preventContextUpdate: boolean;
            preventHistoryEntry: boolean;
            withoutSync: boolean;
          }>
        )
      );

      const dispatchedEvent = dispatchEventSpy.mock.calls[0][0] as CustomEvent;

      expect(dispatchedEvent.type).toEqual('popstate');
      expect(dispatchedEvent.detail).toEqual({
        preserveView: false,
        preventContextUpdate: false,
        preventHistoryEntry: true,
        withoutSync: false
      });

      pushStateSpy.mockRestore();
      replaceStateSpy.mockRestore();
      dispatchEventSpy.mockRestore();
    });
  });

  describe('NavigationService.buildNavItems', () => {
    it('should return empty array if nodes is empty', async () => {
      const pathData: any = {
        selectedNode: undefined,
        selectedNodeChildren: [],
        nodesInPath: [],
        rootNodes: [],
        pathParams: {}
      };
      const data = await navigationService.buildNavItems([], undefined, pathData);
      expect(data.items).toEqual([]);
    });

    it('should mark selected node as selected', async () => {
      const node1: Node = {
        pathSegment: 'node1',
        label: 'Node 1',
        children: [],
        badgeCounter: { count: () => 1, label: '' }
      };
      const node2: Node = { pathSegment: 'node2', label: 'Node 2', children: [] };
      const selectedNode: Node = node2;
      luigiMock.i18n = jest.fn().mockReturnValue({ getTranslation: (key: string) => key });
      const pathData: any = {
        selectedNode,
        selectedNodeChildren: [node1, node2],
        nodesInPath: [],
        rootNodes: [node1, node2],
        pathParams: {}
      };
      const data = await navigationService.buildNavItems([node1, node2], selectedNode, pathData);
      expect(data.items).toEqual([
        {
          altText: undefined,
          badgeCounter: { count: expect.any(Function), label: '' },
          externalLink: undefined,
          href: undefined,
          icon: undefined,
          label: 'Node 1',
          node: node1,
          selected: false,
          tooltip: 'Node 1'
        },
        {
          altText: undefined,
          badgeCounter: undefined,
          externalLink: undefined,
          href: undefined,
          icon: undefined,
          label: 'Node 2',
          node: node2,
          selected: true,
          tooltip: 'Node 2'
        }
      ]);
    });

    it('should group nodes by category', async () => {
      const category = { id: 'cat1', label: 'Category 1' };
      const node1: Node = {
        pathSegment: 'node1',
        label: 'Node 1',
        category,
        children: [],
        badgeCounter: { count: () => 1 }
      };
      const node2: Node = {
        pathSegment: 'node2',
        label: 'Node 2',
        category,
        children: [],
        badgeCounter: { count: () => 2 }
      };
      luigiMock.i18n = jest.fn().mockReturnValue({ getTranslation: (key: string) => key });
      const pathData: any = {
        selectedNode: undefined,
        selectedNodeChildren: [node1, node2],
        nodesInPath: [],
        rootNodes: [node1, node2],
        pathParams: {}
      };
      const data = await navigationService.buildNavItems([node1, node2], undefined, pathData);
      expect(data.items.length).toBe(1);
      expect(data.items[0].category?.id).toBe('cat1');
      expect(data.items[0].category?.nodes?.length).toBe(2);
      // The engine no longer aggregates badge counters; it passes each node's
      // counter through so heads can sum category/overflow totals themselves.
      expect(data.items[0].category?.nodes?.[0].node?.badgeCounter?.count?.()).toBe(1);
      expect(data.items[0].category?.nodes?.[1].node?.badgeCounter?.count?.()).toBe(2);
    });

    it('test translated category label and tooltip', async () => {
      const category = { id: 'cat1', label: 'Category 1' };
      const node1: Node = { pathSegment: 'node1', label: 'Node 1', category, children: [] };
      luigiMock.i18n = jest.fn().mockReturnValue({ getTranslation: (key: string) => 'Translated ' + key });
      const pathData: any = {
        selectedNode: undefined,
        selectedNodeChildren: [node1],
        nodesInPath: [],
        rootNodes: [node1],
        pathParams: {}
      };
      const data = await navigationService.buildNavItems([node1], undefined, pathData);
      expect(data.items.length).toBe(1);
      expect(data.items[0].category?.label).toBe('Translated Category 1');
      expect(data.items[0].category?.tooltip).toBe('Translated Category 1');
    });

    it('translated node label and tooltip', async () => {
      const node1: Node = { pathSegment: 'node1', label: 'Node 1', tooltipText: 'Tooltip 1', children: [] };
      luigiMock.i18n = jest.fn().mockReturnValue({ getTranslation: (key: string) => 'Translated ' + key });
      const pathData: any = {
        selectedNode: undefined,
        selectedNodeChildren: [node1],
        nodesInPath: [],
        rootNodes: [node1],
        pathParams: {}
      };
      const data = await navigationService.buildNavItems([node1], undefined, pathData);
      expect(data.items.length).toBe(1);
      expect(data.items[0].label).toBe('Translated Node 1');
      expect(data.items[0].tooltip).toBe('Translated Tooltip 1');
    });

    it('should include href when addNavHrefs is true', async () => {
      const node1: Node = { pathSegment: 'projects', label: 'Projects', children: [] };
      jest.spyOn(RoutingHelpers, 'getNodeHref').mockReturnValue('#/projects');
      luigiMock.i18n = jest.fn().mockReturnValue({ getTranslation: (key: string) => key });
      const pathData: PathData = {
        selectedNode: undefined,
        selectedNodeChildren: [node1],
        nodesInPath: [],
        rootNodes: [node1],
        pathParams: {},
        matchedPath: ''
      };
      const data = await navigationService.buildNavItems([node1], undefined, pathData);
      expect(data.items[0].href).toBe('#/projects');
      expect(RoutingHelpers.getNodeHref).toHaveBeenCalledWith(node1, {}, luigiMock);
      jest.restoreAllMocks();
    });

    it('should not include href when addNavHrefs is false', async () => {
      const node1: Node = { pathSegment: 'projects', label: 'Projects', children: [] };
      jest.spyOn(RoutingHelpers, 'getNodeHref').mockReturnValue(undefined);
      luigiMock.i18n = jest.fn().mockReturnValue({ getTranslation: (key: string) => key });
      const pathData: PathData = {
        selectedNode: undefined,
        selectedNodeChildren: [node1],
        nodesInPath: [],
        rootNodes: [node1],
        pathParams: {},
        matchedPath: ''
      };
      const data = await navigationService.buildNavItems([node1], undefined, pathData);
      expect(data.items[0].href).toBeUndefined();
      jest.restoreAllMocks();
    });

    it('should include href on category nodes when addNavHrefs is true', async () => {
      const category = { id: 'cat1', label: 'Category 1' };
      const node1: Node = { pathSegment: 'node1', label: 'Node 1', category, children: [] };
      jest.spyOn(RoutingHelpers, 'getNodeHref').mockReturnValue('/node1');
      luigiMock.i18n = jest.fn().mockReturnValue({ getTranslation: (key: string) => key });
      const pathData: PathData = {
        selectedNode: undefined,
        selectedNodeChildren: [node1],
        nodesInPath: [],
        rootNodes: [node1],
        pathParams: {},
        matchedPath: ''
      };
      const data = await navigationService.buildNavItems([node1], undefined, pathData);
      expect(data.items[0].category?.nodes?.[0].href).toBe('/node1');
      jest.restoreAllMocks();
    });

    it('should include href on openNodeInModal nodes (same as core, navigation is prevented at UI layer)', async () => {
      const node1: Node = { pathSegment: 'settings', label: 'Settings', openNodeInModal: true, children: [] };
      jest.spyOn(RoutingHelpers, 'getNodeHref').mockReturnValue('#/settings');
      luigiMock.i18n = jest.fn().mockReturnValue({ getTranslation: (key: string) => key });
      const pathData: PathData = {
        selectedNode: undefined,
        selectedNodeChildren: [node1],
        nodesInPath: [],
        rootNodes: [node1],
        pathParams: {},
        matchedPath: ''
      };
      const data = await navigationService.buildNavItems([node1], undefined, pathData);
      expect(data.items[0].href).toBe('#/settings');
      jest.restoreAllMocks();
    });
    it('should preserve insertion order for items with invalid category', async () => {
      const invalidCategory = { id: '', label: '' };
      const nodeA: Node = { pathSegment: 'a', label: 'A', category: invalidCategory, children: [] };
      const nodeB: Node = { pathSegment: 'b', label: 'B', category: invalidCategory, children: [] };
      const nodeC: Node = { pathSegment: 'c', label: 'C', category: invalidCategory, children: [] };
      luigiMock.i18n = jest.fn().mockReturnValue({ getTranslation: (key: string) => key });
      const pathData: PathData = {
        selectedNode: undefined,
        selectedNodeChildren: [nodeA, nodeB, nodeC],
        nodesInPath: [],
        rootNodes: [nodeA, nodeB, nodeC],
        pathParams: {},
        matchedPath: ''
      };
      const data = await navigationService.buildNavItems([nodeA, nodeB, nodeC], undefined, pathData);
      expect(data.items.map((i: any) => i.label)).toEqual(['A', 'B', 'C']);
    });

    it('should place invalid-category items before regular items', async () => {
      const invalidCategory = { id: '', label: '' };
      const orphanNode: Node = { pathSegment: 'orphan', label: 'Orphan', category: invalidCategory, children: [] };
      const regularNode: Node = { pathSegment: 'regular', label: 'Regular', children: [] };
      luigiMock.i18n = jest.fn().mockReturnValue({ getTranslation: (key: string) => key });
      const pathData: PathData = {
        selectedNode: undefined,
        selectedNodeChildren: [regularNode, orphanNode],
        nodesInPath: [],
        rootNodes: [regularNode, orphanNode],
        pathParams: {},
        matchedPath: ''
      };
      const data = await navigationService.buildNavItems([regularNode, orphanNode], undefined, pathData);
      expect(data.items[0].label).toBe('Orphan');
      expect(data.items[1].label).toBe('Regular');
    });

    it('should place multiple invalid-category items before categorized and regular items in order', async () => {
      const invalidCategory = { id: '', label: '' };
      const validCategory = { id: 'cat1', label: 'Cat 1' };
      const orphanA: Node = { pathSegment: 'oa', label: 'OrphanA', category: invalidCategory, children: [] };
      const catNode: Node = { pathSegment: 'cn', label: 'CatNode', category: validCategory, children: [] };
      const orphanB: Node = { pathSegment: 'ob', label: 'OrphanB', category: invalidCategory, children: [] };
      const regularNode: Node = { pathSegment: 'rn', label: 'Regular', children: [] };
      luigiMock.i18n = jest.fn().mockReturnValue({ getTranslation: (key: string) => key });
      const nodes = [orphanA, catNode, orphanB, regularNode];
      const pathData: PathData = {
        selectedNode: undefined,
        selectedNodeChildren: nodes,
        nodesInPath: [],
        rootNodes: nodes,
        pathParams: {},
        matchedPath: ''
      };
      const data = await navigationService.buildNavItems(nodes, undefined, pathData);
      expect(data.items[0].label).toBe('OrphanA');
      expect(data.items[1].label).toBe('OrphanB');
      expect(data.items[2].category?.id).toBe('cat1');
      expect(data.items[3].label).toBe('Regular');
    });

    describe('node category with children', () => {
      const buildPathData = (nodes: Node[]): PathData => ({
        selectedNode: undefined,
        selectedNodeChildren: nodes,
        nodesInPath: [],
        rootNodes: nodes,
        pathParams: {},
        matchedPath: ''
      });

      beforeEach(() => {
        luigiMock.i18n = jest.fn().mockReturnValue({ getTranslation: (key: string) => key });
      });

      it('creates a category so it is included in generated data', async () => {
        const target: Node = {
          pathSegment: 'alert17',
          label: 'Alert 17',
          category: { id: 'cat', label: 'Cat', navigateOnClick: true },
          children: []
        };
        const sibling: Node = { pathSegment: 'alert18', label: 'Alert 18', category: 'cat', children: [] };
        const nodes = [target, sibling];

        const data = await navigationService.buildNavItems(nodes, undefined, buildPathData(nodes));

        expect(data.items?.length).toEqual(1);
        expect(data.items[0].category?.nodes?.length).toEqual(2);
      });

      it('cuts a labelless target so it is not included in generated data', async () => {
        const target: Node = {
          pathSegment: 'alert17',
          category: { id: 'cat', label: 'Cat', navigateOnClick: true },
          children: []
        };
        const sibling: Node = { pathSegment: 'alert18', label: 'Alert 18', category: 'cat', children: [] };
        const nodes = [target, sibling];

        const data = await navigationService.buildNavItems(nodes, undefined, buildPathData(nodes));

        const catNodes = data.items[0].category?.nodes ?? [];
        const targetItem = catNodes.find((n: any) => n.node?.pathSegment === 'alert17');
        expect(catNodes?.length).toEqual(1);
        expect(targetItem).toBeUndefined();
      });

      it('cuts a hidden target so it is not included in generated data', async () => {
        const target: Node = {
          pathSegment: 'alert17',
          label: 'Alert 17',
          hideFromNav: true,
          category: { id: 'cat', label: 'Cat', navigateOnClick: true },
          children: []
        };
        const sibling: Node = { pathSegment: 'alert18', label: 'Alert 18', category: 'cat', children: [] };
        const nodes = [target, sibling];

        const data = await navigationService.buildNavItems(nodes, undefined, buildPathData(nodes));

        const catNodes = data.items[0].category?.nodes ?? [];
        const targetItem = catNodes.find((n: any) => n.node?.pathSegment === 'alert17');
        expect(catNodes?.length).toEqual(1);
        expect(targetItem).toBeUndefined();
      });

      it('cuts an empty category so it is not included in generated data', async () => {
        const target: Node = {
          pathSegment: 'alert17',
          label: 'Alert 17',
          hideFromNav: true,
          category: { id: 'cat', label: 'Cat', navigateOnClick: true },
          children: []
        };
        const sibling: Node = { pathSegment: 'alert18', category: 'cat', children: [] };
        const nodes = [target, sibling];

        const data = await navigationService.buildNavItems(nodes, undefined, buildPathData(nodes));

        expect(data.items?.length).toEqual(0);
      });
    });

    describe('navigateOnClick target resolution', () => {
      const buildPathData = (nodes: Node[]): PathData => ({
        selectedNode: undefined,
        selectedNodeChildren: nodes,
        nodesInPath: [],
        rootNodes: nodes,
        pathParams: {},
        matchedPath: ''
      });

      beforeEach(() => {
        luigiMock.i18n = jest.fn().mockReturnValue({ getTranslation: (key: string) => key });
      });

      it('flags the category-declaring node as navigateOnClick target when navigateOnClick is true', async () => {
        const target: Node = {
          pathSegment: 'alert17',
          label: 'Alert 17',
          category: { id: 'cat', label: 'Cat', navigateOnClick: true },
          children: []
        };
        const sibling: Node = { pathSegment: 'alert18', label: 'Alert 18', category: 'cat', children: [] };
        const nodes = [target, sibling];

        const data = await navigationService.buildNavItems(nodes, undefined, buildPathData(nodes));

        const catNodes = data.items[0].category?.nodes ?? [];
        const targetItem = catNodes.find((n: any) => n.node?.pathSegment === 'alert17');
        const siblingItem = catNodes.find((n: any) => n.node?.pathSegment === 'alert18');
        expect(targetItem?.navigateOnClick).toBe(true);
        expect(siblingItem?.navigateOnClick).toBeUndefined();
      });

      it('keeps a labelled navigateOnClick target visible in the dropdown', async () => {
        const target: Node = {
          pathSegment: 'alert17',
          label: 'Alert 17',
          category: { id: 'cat', label: 'Cat', navigateOnClick: true },
          children: []
        };
        const sibling: Node = { pathSegment: 'alert18', label: 'Alert 18', category: 'cat', children: [] };
        const nodes = [target, sibling];

        const data = await navigationService.buildNavItems(nodes, undefined, buildPathData(nodes));

        const catNodes = data.items[0].category?.nodes ?? [];
        const targetItem = catNodes.find((n: any) => n.node?.pathSegment === 'alert17');
        expect(targetItem?.navigateOnClick).toBe(true);
        expect(targetItem?.label).toBe('Alert 17');
      });

      it('resolves a string navigateOnClick to the sibling with the matching pathSegment', async () => {
        const declaring: Node = {
          pathSegment: 'strcat-first',
          label: 'First',
          category: { id: 'strcat', label: 'StrCat', navigateOnClick: 'strcat-second' },
          children: []
        };
        const target: Node = { pathSegment: 'strcat-second', label: 'Second', category: 'strcat', children: [] };
        const nodes = [declaring, target];

        const data = await navigationService.buildNavItems(nodes, undefined, buildPathData(nodes));

        const catNodes = data.items[0].category?.nodes ?? [];
        const targetItem = catNodes.find((n: any) => n.node?.pathSegment === 'strcat-second');
        const declaringItem = catNodes.find((n: any) => n.node?.pathSegment === 'strcat-first');
        expect(targetItem?.navigateOnClick).toBe(true);
        // labelled target stays in the dropdown
        expect(targetItem?.label).toBe('Second');
        expect(declaringItem?.navigateOnClick).toBeUndefined();
      });

      it('does not flag any node when the string navigateOnClick matches no sibling', async () => {
        const declaring: Node = {
          pathSegment: 'strcat-first',
          label: 'First',
          category: { id: 'strcat', label: 'StrCat', navigateOnClick: 'missing' },
          children: []
        };
        const nodes = [declaring];

        const data = await navigationService.buildNavItems(nodes, undefined, buildPathData(nodes));

        const catNodes = data.items[0].category?.nodes ?? [];
        expect(catNodes.some((n: any) => n.navigateOnClick)).toBe(false);
      });

      it('leaves category nodes unflagged when navigateOnClick is not set', async () => {
        const node1: Node = { pathSegment: 'n1', label: 'N1', category: { id: 'cat', label: 'Cat' }, children: [] };
        const node2: Node = { pathSegment: 'n2', label: 'N2', category: 'cat', children: [] };
        const nodes = [node1, node2];

        const data = await navigationService.buildNavItems(nodes, undefined, buildPathData(nodes));

        const catNodes = data.items[0].category?.nodes ?? [];
        expect(catNodes.some((n: any) => n.navigateOnClick)).toBe(false);
      });
    });
  });

  describe('NavigationService.getChildren', () => {
    let getAccessibleNodesSpy: jest.SpyInstance;
    beforeEach(() => {
      navigationService = new NavigationService(luigiMock);
      getAccessibleNodesSpy = jest.spyOn(navigationService as any, 'getAccessibleNodes');
    });
    it('should return children from NodeDataManagementService if available', async () => {
      const node: Node = { pathSegment: 'parent', label: 'Parent', children: [] };
      const children: Node[] = [
        { pathSegment: 'child1', label: 'Child 1', children: [] },
        { pathSegment: 'child2', label: 'Child 2', children: [] }
      ];

      mockNodeDataManagementService.hasChildren.mockReturnValue(true);
      mockNodeDataManagementService.getChildren.mockReturnValue({ children });
      getAccessibleNodesSpy.mockReturnValue(children);

      const result = await navigationService.getChildren(node);

      expect(getAccessibleNodesSpy).toHaveBeenCalledWith(node, children, {});
      expect(mockNodeDataManagementService.getChildren).toHaveBeenCalledWith(node);
      expect(result).toBe(children);
    });

    it('should return empty array if no children in NodeDataManagementService and no static children', async () => {
      const node: Node = { pathSegment: 'parent', label: 'Parent', children: [] };
      mockNodeDataManagementService.getChildren.mockResolvedValue(undefined);
      mockNodeDataManagementService.hasChildren.mockReturnValue(true);

      const result = await navigationService.getChildren(node);

      expect(mockNodeDataManagementService.getChildren).toHaveBeenCalledWith(node);
      expect(result).toEqual([]);
    });

    it('should return static children if no children in NodeDataManagementService', async () => {
      const staticChildren: Node[] = [
        { pathSegment: 'child1', label: 'Child 1', children: [] },
        { pathSegment: 'child2', label: 'Child 2', children: [] }
      ];
      const topNodes: Node[] = [
        { pathSegment: 'top1', label: 'Top 1', children: staticChildren },
        { pathSegment: 'top2', label: 'Top 2', children: staticChildren }
      ];
      jest.spyOn(AsyncHelpers, 'getConfigValueFromObjectAsync').mockResolvedValue(staticChildren);
      const expandSpy = jest.spyOn(navigationService, 'getExpandStructuralPathSegment');
      const bindChildToParent = jest.spyOn(navigationService, 'bindChildToParent');
      mockNodeDataManagementService.hasChildren.mockReturnValue(false);
      mockNodeDataManagementService.getChildren.mockResolvedValue(undefined);

      const result = await navigationService.getChildren({ children: topNodes }, {});

      expect(expandSpy).toHaveBeenCalledTimes(staticChildren.length);
      expect(bindChildToParent).toHaveBeenCalledTimes(staticChildren.length);

      expect(mockNodeDataManagementService.setChildren).toHaveBeenCalled();
      expect(result[0].pathSegment).toBe(staticChildren[0].pathSegment);
    });
  });

  describe('navigationService.getExpandStructuralPathSegment', () => {
    it('should expand structural path segment', async () => {
      const node: Node = {
        pathSegment: 'node',
        label: 'Node',
        children: []
      };
      const result = await navigationService.getExpandStructuralPathSegment(node);
      expect(result).toBe(node);
    });
    it('should expand structural when node is a virtual tree', async () => {
      const node: Node = {
        pathSegment: 'path/to/virtualNode',
        label: 'Virtual Node',
        children: [],
        viewUrl: 'virtual.html'
      };
      const result = await navigationService.getExpandStructuralPathSegment(node);
      expect(result.children?.[0]?.pathSegment).toBe('to');
      expect(result.children?.[0]?.children?.[0]?.pathSegment).toBe('virtualNode');
    });
  });

  describe('navigationService.bindChildToParent', () => {
    it('should bind child to parent node', () => {
      const childNode: Node = {
        pathSegment: 'child',
        label: 'Child Node',
        children: []
      };
      const parentNode: Node = {
        pathSegment: 'parent',
        label: 'Parent Node',
        children: [childNode]
      };

      navigationService.bindChildToParent(childNode, parentNode);

      expect(childNode['parent']).toBe(parentNode);
    });
    it('should not fail if parent node has no children', () => {
      const childNode: Node = {
        label: 'Child Node',
        pathSegment: 'child'
      };
      const parentNode: Node = {
        label: 'Parent Node'
      };

      navigationService.bindChildToParent(childNode, parentNode);

      expect(childNode.parent).toBeUndefined();
      expect(childNode).toBe(childNode);
    });
  });

  describe('buildPath', () => {
    beforeEach(() => {
      jest.spyOn((navigationService as any).luigi, 'getConfig').mockReturnValue({
        navigation: {}
      });

      jest.spyOn(RoutingHelpers, 'getCurrentPath').mockReturnValue({ path: '/current', query: undefined } as any);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should return incomingPath if fromVirtualTreeRoot is false', async () => {
      const result = await navigationService.buildPath('/my/path', { fromVirtualTreeRoot: false });

      expect(result).toBe('/my/path');
    });

    it('should build full path from virtual tree root', async () => {
      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
        nodesInPath: [
          { pathSegment: '', virtualTree: false },
          { pathSegment: 'parent', virtualTree: false },
          { pathSegment: 'child', virtualTree: false }
        ]
      } as any);

      const result = await navigationService.buildPath('details', { fromVirtualTreeRoot: true });

      expect(result).toBe('/parent/child/details');
    });

    it('should stop at last virtualTree node', async () => {
      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
        nodesInPath: [
          { pathSegment: '', virtualTree: false },
          { pathSegment: 'level1', virtualTree: false },
          { pathSegment: 'virtual', virtualTree: true },
          { pathSegment: 'ignored', virtualTree: false }
        ]
      } as any);

      const result = await navigationService.buildPath('next', { fromVirtualTreeRoot: true });

      expect(result).toBe('/level1/virtual/next');
    });

    it('should ignore nodes without pathSegment', async () => {
      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
        nodesInPath: [
          { pathSegment: '', virtualTree: false },
          { virtualTree: false },
          { pathSegment: 'valid', virtualTree: false }
        ]
      } as any);

      const result = await navigationService.buildPath('end', { fromVirtualTreeRoot: true });

      expect(result).toBe('/valid/end');
    });

    it('should handle empty nodesInPath gracefully', async () => {
      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
        nodesInPath: []
      } as any);

      const result = await navigationService.buildPath('alone', { fromVirtualTreeRoot: true });

      expect(result).toBe('/alone');
    });

    it('should return incomingPath if nodesInPath is undefined', async () => {
      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
        nodesInPath: undefined
      } as any);

      const result = await navigationService.buildPath('fallback', { fromVirtualTreeRoot: true });

      expect(result).toBe('fallback');
    });

    describe('fromParent', () => {
      beforeEach(() => {
        jest.spyOn(RoutingHelpers, 'concatenatePath').mockImplementation((base, rel) => `${base}/${rel}`);
        jest.spyOn(GenericHelpers, 'replaceVars').mockImplementation((path) => path);
      });

      it('should build path from parent node', async () => {
        const parentNode = { pathSegment: 'parent', parent: { pathSegment: 'grandparent' } };
        const selectedNode = { pathSegment: 'current', parent: parentNode };

        jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
          nodesInPath: [{ pathSegment: '' }, { pathSegment: 'grandparent' }, parentNode, selectedNode],
          selectedNode: selectedNode,
          pathParams: {}
        } as any);
        jest.spyOn(RoutingHelpers, 'getSubPath').mockReturnValue('/parent/path');

        const result = await navigationService.buildPath('sibling', { fromParent: true });

        expect(RoutingHelpers.getSubPath).toHaveBeenCalledWith(parentNode, {});
        expect(result).toBe('/parent/path/sibling');
      });

      // TODO waiting for error handling implementation
      // it('should handle selectedNode without parent', async () => {
      //   const selectedNode = { pathSegment: 'current' };

      //   jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
      //     nodesInPath: [
      //       { pathSegment: '' },
      //       selectedNode
      //     ],
      //     selectedNode: selectedNode,
      //     pathParams: {}
      //   } as any);

      //   jest.spyOn(RoutingHelpers, 'getSubPath').mockReturnValue('');

      //   const result = await navigationService.buildPath('next', { fromParent: true });

      //   expect(RoutingHelpers.getSubPath).toHaveBeenCalledWith(undefined, {});
      //   expect(result).toBe('/next');
      // });

      // it('should handle no selectedNode', async () => {
      //   jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
      //     nodesInPath: [
      //       { pathSegment: '' },
      //       { pathSegment: 'some' }
      //     ],
      //     selectedNode: undefined,
      //     pathParams: {}
      //   } as any);

      //   jest.spyOn(RoutingHelpers, 'getSubPath').mockReturnValue('');

      //   const result = await navigationService.buildPath('path', { fromParent: true });

      //   expect(RoutingHelpers.getSubPath).toHaveBeenCalledWith(undefined, {});
      //   expect(result).toBe('/path');
      // });
    });

    describe('relative', () => {
      beforeEach(() => {
        const homeNodeMock = { pathSegment: 'home' };
        const baseNodeMock = { pathSegment: 'base', parent: homeNodeMock };

        jest.spyOn(RoutingHelpers, 'getCurrentPath').mockReturnValue({ path: '/home/base', query: undefined } as any);
        jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
          nodesInPath: [
            {
              children: [homeNodeMock]
            },
            homeNodeMock,
            baseNodeMock
          ],
          selectedNode: baseNodeMock,
          pathParams: {}
        } as any);
      });

      afterEach(() => {
        jest.restoreAllMocks();
      });

      it('relative path from existing path', async () => {
        const result = await navigationService.buildPath('relative/path', { relative: true });

        expect(result).toBe('home/base/relative/path');
      });

      it('relative path with nodeParams', async () => {
        jest.spyOn(RoutingHelpers, 'getContentViewParamPrefix').mockReturnValue('~');
        const result = await navigationService.buildPath('relative/path', {
          relative: true,
          nodeParams: { id: '123' }
        });

        expect(result).toBe('home/base/relative/path?~id=123');
      });

      //TODO waiting for error handling implementation
      // it('wrong relative path from existing path', async () => {
      //   const result = await navigationService.buildPath('blaaa', { relative: true });

      //   expect(result).toBe('home/base');

      // });
    });
  });

  describe('getCurrentRoutePath', () => {
    beforeEach(() => {
      jest.spyOn(RoutingHelpers, 'getCurrentPath').mockReturnValue({ path: '/home2/wc', query: undefined } as any);
      jest.spyOn(GenericHelpers, 'replaceVars').mockImplementation((path) => path);
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should return empty string if nodesInPath is undefined', async () => {
      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
        nodesInPath: undefined,
        selectedNode: undefined,
        pathParams: {}
      } as any);

      const result = await navigationService.getCurrentRoutePath({});

      expect(result).toBe('');
    });

    it('should return empty string if selectedNode is undefined', async () => {
      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
        nodesInPath: [{ pathSegment: 'home2' }],
        selectedNode: undefined,
        pathParams: {}
      } as any);

      const result = await navigationService.getCurrentRoutePath({});

      expect(result).toBe('');
    });

    it('should return full subpath when no options provided', async () => {
      const parentNode = { pathSegment: 'home2' };
      const selectedNode = { pathSegment: 'wc', parent: parentNode };

      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
        nodesInPath: [{ pathSegment: '' }, parentNode, selectedNode],
        selectedNode,
        pathParams: {}
      } as any);

      const result = await navigationService.getCurrentRoutePath({});

      expect(result).toBe('/home2/wc');
    });

    it('should return path relative to parent with fromParent', async () => {
      const parentNode = { pathSegment: 'home2' };
      const selectedNode = { pathSegment: 'wc', parent: parentNode };

      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
        nodesInPath: [{ pathSegment: '' }, parentNode, selectedNode],
        selectedNode,
        pathParams: {}
      } as any);

      const result = await navigationService.getCurrentRoutePath({ fromParent: true });

      expect(result).toBe('/wc');
    });

    it('should return path relative to closest navigation context with fromClosestContext', async () => {
      const rootNode = { pathSegment: '' };
      const contextNode = { pathSegment: 'home2', navigationContext: 'home', parent: rootNode };
      const selectedNode = { pathSegment: 'wc', parent: contextNode };

      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
        nodesInPath: [rootNode, contextNode, selectedNode],
        selectedNode,
        pathParams: {}
      } as any);

      const result = await navigationService.getCurrentRoutePath({ fromClosestContext: true });

      expect(result).toBe('/wc');
    });

    it('should return path relative to named navigation context with fromContext', async () => {
      const rootNode = { pathSegment: '' };
      const contextNode = { pathSegment: 'home2', navigationContext: 'home', parent: rootNode };
      const middleNode = { pathSegment: 'section', parent: contextNode };
      const selectedNode = { pathSegment: 'detail', parent: middleNode };

      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
        nodesInPath: [rootNode, contextNode, middleNode, selectedNode],
        selectedNode,
        pathParams: {}
      } as any);
      jest
        .spyOn(RoutingHelpers, 'getCurrentPath')
        .mockReturnValue({ path: '/home2/section/detail', query: undefined } as any);

      const result = await navigationService.getCurrentRoutePath({ fromContext: 'home' });

      expect(result).toBe('/section/detail');
    });

    it('should return path relative to virtual tree root with fromVirtualTreeRoot', async () => {
      const rootNode = { pathSegment: '' };
      const virtualNode = { pathSegment: 'virtual', virtualTree: true, parent: rootNode };
      const selectedNode = { pathSegment: 'deep', parent: virtualNode };

      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
        nodesInPath: [rootNode, virtualNode, selectedNode],
        selectedNode,
        pathParams: {}
      } as any);
      jest.spyOn(RoutingHelpers, 'getCurrentPath').mockReturnValue({ path: '/virtual/deep', query: undefined } as any);

      const result = await navigationService.getCurrentRoutePath({ fromVirtualTreeRoot: true });

      expect(result).toBe('/deep');
    });

    it('should return undefined if fromVirtualTreeRoot but no virtual tree node exists', async () => {
      const rootNode = { pathSegment: '' };
      const parentNode = { pathSegment: 'home2', parent: rootNode };
      const selectedNode = { pathSegment: 'wc', parent: parentNode };

      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
        nodesInPath: [rootNode, parentNode, selectedNode],
        selectedNode,
        pathParams: {}
      } as any);

      const result = await navigationService.getCurrentRoutePath({ fromVirtualTreeRoot: true });

      expect(result).toBeUndefined();
    });

    it('should handle dynamic path params correctly', async () => {
      const rootNode = { pathSegment: '' };
      const parentNode = { pathSegment: 'projects', parent: rootNode };
      const selectedNode = { pathSegment: ':projectId', parent: parentNode };

      jest.spyOn(navigationService, 'getPathData').mockResolvedValue({
        nodesInPath: [rootNode, parentNode, selectedNode],
        selectedNode,
        pathParams: { projectId: 'abc123' }
      } as any);
      jest.spyOn(GenericHelpers, 'replaceVars').mockImplementation((path, params) => {
        return path.replace(':projectId', params.projectId);
      });
      jest
        .spyOn(RoutingHelpers, 'getCurrentPath')
        .mockReturnValue({ path: '/projects/abc123', query: undefined } as any);

      const result = await navigationService.getCurrentRoutePath({ fromParent: true });

      expect(result).toBe('/abc123');
    });
  });

  describe('buildVirtualViewUrl', () => {
    it('should return original string if _virtualPathIndex is 0', () => {
      const result = navigationService.buildVirtualViewUrl('/base', { virtualSegment_1: 'abc' }, 0);

      expect(result).toBe('/base');
    });

    it('should return original string if _virtualPathIndex is undefined', () => {
      const result = navigationService.buildVirtualViewUrl('/base', { virtualSegment_1: 'abc' }, undefined as any);

      expect(result).toBe('/base');
    });

    it('should append virtual segments from pathParams and index', () => {
      const result = navigationService.buildVirtualViewUrl(
        '/base',
        {
          virtualSegment_1: 'foo',
          virtualSegment_2: 'bar',
          otherParam: 'ignoreMe'
        },
        3
      );

      expect(result).toBe('/base/:virtualSegment_1/:virtualSegment_2/:virtualSegment_3/');
    });

    it('should append only index if no matching virtualSegment keys exist', () => {
      const result = navigationService.buildVirtualViewUrl('/base', { someParam: 'value' }, 2);

      expect(result).toBe('/base/:virtualSegment_2/');
    });

    it('should handle empty pathParams object', () => {
      const result = navigationService.buildVirtualViewUrl('/base', {}, 1);

      expect(result).toBe('/base/:virtualSegment_1/');
    });

    it('should replace {virtualTreePath} placeholder instead of appending', () => {
      const result = navigationService.buildVirtualViewUrl(
        'https://mf.luigi-project.io/app/{virtualTreePath}details',
        {
          virtualSegment_1: 'foo',
          virtualSegment_2: 'bar'
        },
        3
      );

      expect(result).toBe(
        'https://mf.luigi-project.io/app/:virtualSegment_1/:virtualSegment_2/:virtualSegment_3/details'
      );
    });

    it('should replace {virtualTreePath} placeholder with only the new index segment when no prior virtualSegments exist', () => {
      const result = navigationService.buildVirtualViewUrl('https://mf.luigi-project.io/{virtualTreePath}view', {}, 1);

      expect(result).toBe('https://mf.luigi-project.io/:virtualSegment_1/view');
    });

    it('should return original string and log error when {virtualTreePath} is part of the origin', () => {
      const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
      const str = 'https://{virtualTreePath}.luigi-project.io/app';

      const result = navigationService.buildVirtualViewUrl(str, {}, 1);

      expect(result).toBe(str);
      expect(errorSpy).toHaveBeenCalledWith(
        'Error building virtual view URL -- make sure virtualTreePath is not part of origin.',
        expect.any(Error)
      );
      errorSpy.mockRestore();
    });
  });

  describe('buildVirtualTree', () => {
    beforeEach(() => {
      jest.spyOn(GenericHelpers, 'removeProperties').mockImplementation((obj: any) => ({ ...obj }));

      jest.spyOn(GenericHelpers, 'trimTrailingSlash').mockImplementation((str: string) => str.replace(/\/$/, ''));

      jest.spyOn(navigationService, 'buildVirtualViewUrl').mockReturnValue('/virtual/url');
    });

    afterEach(() => {
      jest.restoreAllMocks();
    });

    it('should do nothing if node is not virtualTree or _virtualTree', () => {
      const node: any = { pathSegment: 'test' };
      const nodesInPath = [{}];

      navigationService.buildVirtualTree(node, nodesInPath, {});

      expect(node.children).toBeUndefined();
    });

    it('should create virtual child when virtualTree is true', () => {
      const node: any = {
        virtualTree: true,
        viewUrl: '/base'
      };

      const nodesInPath = [{}];

      const children = navigationService.buildVirtualTree(node, nodesInPath, {});

      expect(node.keepSelectedForChildren).toBe(true);
      expect(children).toHaveLength(1);

      const child = children ? children[0] : undefined;

      expect(child).toBeDefined();
      expect(child!.pathSegment).toBe(':virtualSegment_1');
      expect(child!._virtualTree).toBe(true);
      expect(child!._virtualPathIndex).toBe(1);
      expect(child!.viewUrl).toBe('/virtual/url');
    });

    it('should increment _virtualPathIndex if provided', () => {
      const node: any = {
        _virtualTree: true,
        _virtualPathIndex: 2,
        viewUrl: '/base'
      };

      const nodesInPath = [{}];

      const children = navigationService.buildVirtualTree(node, nodesInPath, {}) || [];

      expect(children[0]!._virtualPathIndex).toBe(3);
      expect(children[0]!.pathSegment).toBe(':virtualSegment_3');
    });

    it('should stop if _virtualPathIndex exceeds max depth', () => {
      const node: any = {
        _virtualTree: true,
        _virtualPathIndex: 51
      };

      const nodesInPath = [{}];

      navigationService.buildVirtualTree(node, nodesInPath, {});

      expect(node.children).toBeUndefined();
    });

    it('should warn if both virtualTree and children exist', () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation();

      const node: any = {
        virtualTree: true,
        viewUrl: '/base',
        children: [{ pathSegment: 'realChild' }]
      };

      const nodesInPath = [{}];

      navigationService.buildVirtualTree(node, nodesInPath, {});

      expect(warnSpy).toHaveBeenCalled();
    });

    it('should not execute if nodesInPath[0] is missing', () => {
      const node: any = {
        virtualTree: true
      };

      navigationService.buildVirtualTree(node, [], {});

      expect(node.children).toBeUndefined();
    });
  });

  describe('Navigation nodes with viewurl in rootNode and nodes defined as object', () => {
    let cfg: any;
    let getAccessibleNodesSpy: jest.SpyInstance;
    let details2Children: Node[];
    let dasboard2Children: Node[];
    beforeEach(async () => {
      details2Children = [
        {
          pathSegment: 'detail2_aa',
          label: 'detail2 aa',
          viewUrl: '/microfrontend.html#detail2_aa'
        }
      ];
      dasboard2Children = [
        {
          pathSegment: 'details2',
          label: 'details2',
          viewUrl: '/microfrontend.html#details2',
          children: details2Children
        }
      ];
      let topNavNodes: Node[] = [
        {
          pathSegment: 'dashboard',
          icon: 'employee',
          label: 'dashboard',
          viewUrl: '/microfrontend.html#dashboard',
          children: [
            {
              pathSegment: 'details',
              label: 'details',
              viewUrl: '/microfrontend.html#details',
              children: [
                {
                  pathSegment: 'detail',
                  label: 'detail',
                  viewUrl: '/microfrontend.html#detail'
                }
              ]
            }
          ]
        },
        {
          pathSegment: 'dashboard2',
          icon: 'settings',
          label: 'dashboard2',
          viewUrl: '/microfrontend.html#dashboard2',
          children: dasboard2Children
        }
      ];
      cfg = {
        navigation: {
          nodes: {
            pathSegment: 'home',
            label: 'home',
            icon: 'home',
            viewUrl: '/microfrontend.html#home',
            children: topNavNodes
          },
          globalContext: {}
        }
      };
      luigiMock.getConfig.mockReturnValue(cfg);
      luigiMock.getConfigValueAsync.mockReturnValue(cfg.navigation.nodes);

      navigationService = new NavigationService(luigiMock);
      getAccessibleNodesSpy = jest.spyOn(navigationService as any, 'getAccessibleNodes').mockReturnValue(topNavNodes);
      jest.spyOn(AsyncHelpers, 'getConfigValueFromObjectAsync').mockResolvedValue(topNavNodes);
    });

    afterEach(() => {
      jest.clearAllMocks();
    });

    it('rootNode and topNav nodes check', async () => {
      const pathData = await navigationService.getPathData('');
      expect(pathData.selectedNode?.pathSegment).toBe('');
      expect(pathData.selectedNode?.viewUrl).toBe('/microfrontend.html#home');
      expect(pathData.nodesInPath?.[0]?.pathSegment).toBe('');
      expect(pathData.nodesInPath?.[0]?.children?.length).toBe(2);
      expect(pathData.rootNodes?.[0]?.pathSegment).toBe('dashboard');
      expect(pathData.rootNodes?.[1]?.pathSegment).toBe('dashboard2');
    });

    it('rootNode and topNav nodes and selectedNode check', async () => {
      getAccessibleNodesSpy.mockImplementation((node: Node, children: Node[], context: any) => children);
      jest.spyOn(AsyncHelpers, 'getConfigValueFromObjectAsync').mockImplementation((obj: any, prop: string) => {
        return Promise.resolve(obj[prop]);
      });
      const pathData = await navigationService.getPathData('dashboard2/details2');
      expect(pathData.selectedNode?.pathSegment).toBe('details2');
      expect(pathData.selectedNode?.viewUrl).toBe('/microfrontend.html#details2');
      expect(pathData.nodesInPath?.[0]?.pathSegment).toBe('');
      expect(pathData.nodesInPath?.[0]?.children?.length).toBe(2);
      expect(pathData.rootNodes?.[0]?.pathSegment).toBe('dashboard');
      expect(pathData.rootNodes?.[1]?.pathSegment).toBe('dashboard2');
    });
    it('selectedNode check', async () => {
      getAccessibleNodesSpy.mockImplementation((node: Node, children: Node[], context: any) => children);
      jest.spyOn(AsyncHelpers, 'getConfigValueFromObjectAsync').mockImplementation((obj: any, prop: string) => {
        return Promise.resolve(obj[prop]);
      });
      const pathData = await navigationService.getPathData('dashboard2/details2/detail2_aa');
      expect(pathData.selectedNode?.pathSegment).toBe('detail2_aa');
      expect(pathData.selectedNode?.viewUrl).toBe('/microfrontend.html#detail2_aa');
      expect(pathData.nodesInPath?.[0]?.pathSegment).toBe('');
      expect(pathData.nodesInPath?.[0]?.children?.length).toBe(2);
      expect(pathData.rootNodes?.[0]?.pathSegment).toBe('dashboard');
      expect(pathData.rootNodes?.[1]?.pathSegment).toBe('dashboard2');
    });
  });

  describe('getBreadcrumbData', () => {
    const pathData = {
      selectedNode: undefined,
      selectedNodeChildren: [],
      nodesInPath: [
        { pathSegment: '', virtualTree: false },
        { pathSegment: 'parent', virtualTree: false },
        { pathSegment: 'child', virtualTree: false }
      ],
      rootNodes: [],
      pathParams: {}
    };

    beforeEach(() => {
      luigiMock.getConfigValue.mockReturnValue({
        clearBeforeRender: true,
        pendingItemLabel: 'not loaded yet',
        omitRoot: false,
        autoHide: false
      });
      luigiMock.getConfig.mockReturnValue({ routing: { useHashRouting: false } });
    });

    afterEach(() => {
      jest.clearAllMocks();
    });

    it('should return full breadcrumb data', async () => {
      const result = await navigationService.getBreadcrumbData('/base', pathData);

      expect(result).toEqual({
        clearBeforeRender: true,
        basePath: '',
        items: [
          {
            label: 'parent',
            node: {
              pathSegment: 'parent',
              virtualTree: false
            },
            route: undefined
          },
          {
            label: 'child',
            last: true,
            node: {
              pathSegment: 'child',
              virtualTree: false
            },
            route: undefined
          }
        ],
        renderer: undefined,
        selectedNode: {}
      });
    });

    it('should return limited breadcrumb data', async () => {
      pathData.nodesInPath[2].showBreadcrumbs = false;

      const result = await navigationService.getBreadcrumbData('/base', pathData);

      expect(result).toEqual({
        clearBeforeRender: true
      });
    });

    it('should only toggle showBreadcrumb on explicit true/false', async () => {
      const pd = {
        selectedNode: undefined,
        selectedNodeChildren: [],
        nodesInPath: [
          { pathSegment: '', children: [] },
          { pathSegment: 'a', showBreadcrumbs: false },
          { pathSegment: 'b' }
        ],
        rootNodes: [],
        pathParams: {}
      };

      const result = await navigationService.getBreadcrumbData('/base', pd);

      expect(result).toEqual({ clearBeforeRender: true });
    });

    describe('titleResolver', () => {
      const i18nMock = { getTranslation: (key: string) => key };

      beforeEach(() => {
        luigiMock.i18n = jest.fn().mockReturnValue(i18nMock);
        luigiMock.navigation = jest.fn().mockReturnValue({
          navService: {
            extractDataFromPath: jest.fn().mockResolvedValue({ pathData: { context: {}, pathParams: {} } })
          }
        });
        jest.spyOn(RoutingHelpers, 'getCurrentPath').mockReturnValue({ path: '/current', query: undefined } as any);
        jest.spyOn(RoutingHelpers, 'mapPathToNode').mockReturnValue('/some/route');
      });

      it('should create pending item with pendingItemLabel when no prerenderFallback', async () => {
        const pd = {
          selectedNode: undefined,
          nodesInPath: [
            { pathSegment: '', children: [] },
            { pathSegment: 'parent' },
            {
              pathSegment: ':id',
              titleResolver: {
                request: { method: 'GET', url: '/api/test' },
                titlePropertyChain: 'name'
              }
            }
          ],
          rootNodes: [],
          pathParams: {}
        };

        const onResolve = jest.fn();
        const result = await navigationService.getBreadcrumbData('/base', pd, onResolve);

        const pendingItem = result.items?.find((i) => i.pending);
        expect(pendingItem).toBeDefined();
        expect(pendingItem!.label).toBe('not loaded yet');
        expect(pendingItem!.pending).toBe(true);
      });

      it('should create pending item with fallbackTitle when prerenderFallback is true', async () => {
        const pd = {
          selectedNode: undefined,
          nodesInPath: [
            { pathSegment: '', children: [] },
            { pathSegment: 'parent' },
            {
              pathSegment: ':id',
              titleResolver: {
                prerenderFallback: true,
                fallbackTitle: 'Loading...',
                request: { method: 'GET', url: '/api/test' },
                titlePropertyChain: 'name'
              }
            }
          ],
          rootNodes: [],
          pathParams: {}
        };

        const onResolve = jest.fn();
        const result = await navigationService.getBreadcrumbData('/base', pd, onResolve);

        const pendingItem = result.items?.find((i) => i.pending);
        expect(pendingItem).toBeDefined();
        expect(pendingItem!.label).toBe('Loading...');
      });

      it('should return pre-render data immediately and call onResolve with resolved data', async () => {
        const titleResolver = {
          request: { method: 'GET', url: '/api/test' },
          titlePropertyChain: 'name'
        };
        const pd = {
          selectedNode: undefined,
          nodesInPath: [
            { pathSegment: '', children: [] },
            { pathSegment: 'parent' },
            { pathSegment: ':id', titleResolver }
          ],
          rootNodes: [],
          pathParams: {}
        };

        jest.spyOn(NavigationHelpers, 'fetchNodeTitleData').mockResolvedValue({ label: 'Resolved Title' });
        navigationService.extractDataFromPath = jest.fn().mockResolvedValue({
          pathData: { context: {}, pathParams: {} }
        });
        jest.spyOn(RoutingHelpers, 'substituteDynamicParamsInObject').mockReturnValue({});

        const onResolve = jest.fn();
        const preRenderResult = await navigationService.getBreadcrumbData('/base', pd, onResolve);

        expect(preRenderResult.items?.some((i) => i.pending)).toBe(true);

        await new Promise(process.nextTick);

        expect(onResolve).toHaveBeenCalledTimes(1);
        const resolvedData = onResolve.mock.calls[0][0];
        expect(resolvedData.items?.some((i: any) => i.label === 'Resolved Title')).toBe(true);
        expect(resolvedData.items?.some((i: any) => i.pending)).toBeFalsy();
      });

      it('should fall back to getNodeLabel when fetchNodeTitleData rejects', async () => {
        const titleResolver = {
          request: { method: 'GET', url: '/api/fail' },
          titlePropertyChain: 'name'
        };
        const pd = {
          selectedNode: undefined,
          nodesInPath: [
            { pathSegment: '', children: [] },
            { pathSegment: 'parent' },
            { pathSegment: 'fallback-node', label: 'Fallback Label', titleResolver }
          ],
          rootNodes: [],
          pathParams: {}
        };

        jest.spyOn(NavigationHelpers, 'fetchNodeTitleData').mockRejectedValue(new Error('API error'));
        navigationService.extractDataFromPath = jest.fn().mockResolvedValue({
          pathData: { context: {}, pathParams: {} }
        });
        jest.spyOn(RoutingHelpers, 'substituteDynamicParamsInObject').mockReturnValue({});
        jest.spyOn(RoutingHelpers, 'getNodeLabel').mockResolvedValue('Fallback Label');

        const onResolve = jest.fn();
        await navigationService.getBreadcrumbData('/base', pd, onResolve);

        await new Promise(process.nextTick);

        expect(onResolve).toHaveBeenCalledTimes(1);
        const resolvedData = onResolve.mock.calls[0][0];
        expect(resolvedData.items?.some((i: any) => i.label === 'Fallback Label')).toBe(true);
      });

      it('should not call onResolve when there are no pending items', async () => {
        const pd = {
          selectedNode: undefined,
          nodesInPath: [
            { pathSegment: '', children: [] },
            { pathSegment: 'parent' },
            { pathSegment: 'child', label: 'Static Label' }
          ],
          rootNodes: [],
          pathParams: {}
        };

        const onResolve = jest.fn();
        const result = await navigationService.getBreadcrumbData('/base', pd, onResolve);

        await new Promise(process.nextTick);

        expect(onResolve).not.toHaveBeenCalled();
        expect(result.items?.every((i) => !i.pending)).toBe(true);
      });
    });
  });

  describe('buildContextSwitcher', () => {
    const optionsMocker = () =>
      [...Array(3).keys()]
        .filter((n) => n !== 0)
        .map((n) => ({
          customRendererCategory: undefined,
          testId: undefined,
          label: 'Environment ' + n,
          id: 'env' + n,
          link: '/environments/env' + n
        }));
    const configMock = {
      navigation: {
        contextSwitcher: {
          defaultLabel: 'Select Environment',
          parentNodePath: '/environments',
          lazyloadOptions: true,
          options: optionsMocker(),
          actions: [
            {
              label: '+ New Environment (top)',
              link: '/create-environment'
            },
            {
              label: '+ New Environment (bottom)',
              link: '/create-environment',
              position: 'bottom'
            },
            {
              label: '+ New Project',
              link: '/projects',
              position: 'bottom'
            }
          ],
          fallbackLabelResolver: (id) => (id ? id.replace(/\b\w/g, (l) => l.toUpperCase()) : 'Environment')
        }
      }
    };

    beforeEach(() => {
      luigiMock.getConfig.mockReturnValue({ routing: { useHashRouting: true } });
      luigiMock.getConfigValueAsync.mockReturnValue(configMock.navigation.contextSwitcher.actions);
      ContextSwitcherHelpers.fetchOptions = jest.fn().mockReturnValue(configMock.navigation.contextSwitcher.options);
    });

    it('should create data for context switcher when configuration is set', async () => {
      luigiMock.getConfigValue.mockReturnValue(configMock.navigation.contextSwitcher);

      const resetFallbackLabelCacheSpy = jest.spyOn(ContextSwitcherHelpers, 'resetFallbackLabelCache');
      const result = await (navigationService as any).buildContextSwitcher();

      expect(resetFallbackLabelCacheSpy).toHaveBeenCalled();
      expect(result).toEqual({
        actions: configMock.navigation.contextSwitcher.actions,
        config: configMock.navigation.contextSwitcher,
        options: configMock.navigation.contextSwitcher.options,
        selectedLabel: undefined,
        selectedNodePath: undefined,
        selectedOption: undefined,
        switcherChange: expect.any(Function)
      });
    });

    it('should not create data for context switcher when configuration is not set', async () => {
      luigiMock.getConfigValue.mockReturnValue(undefined);

      const result = await (navigationService as any).buildContextSwitcher();

      expect(result).toEqual(undefined);
    });
  });

  describe('NavigationService.getTabNavData', () => {
    const childNode1: Node = { pathSegment: 'child1', label: 'Child 1', viewUrl: '/child1.html', children: [] };
    const childNode2: Node = { pathSegment: 'child2', label: 'Child 2', viewUrl: '/child2.html', children: [] };

    beforeEach(() => {
      luigiMock.i18n = jest.fn().mockReturnValue({
        getTranslation: jest.fn((key: string) => key)
      });
    });

    it('should return empty object when path is empty and root has viewUrl', async () => {
      const pathData: PathData = {
        nodesInPath: [{ pathSegment: '', viewUrl: '/root.html', children: [] }],
        selectedNode: { pathSegment: '', viewUrl: '/root.html', children: [] },
        pathParams: {},
        context: {}
      };
      jest.spyOn(navigationService, 'getPathData').mockResolvedValue(pathData);

      const result = await navigationService.getTabNavData('', pathData);
      expect(result).toEqual({});
    });

    it('should return empty object when selectedNode is undefined', async () => {
      const pathData: PathData = {
        nodesInPath: [],
        selectedNode: undefined,
        pathParams: {},
        context: {}
      };

      const result = await navigationService.getTabNavData('/nonexistent', pathData);
      expect(result).toEqual({});
    });

    it('should return empty object when neither node nor parent has tabNav', async () => {
      const parentNode: Node = { pathSegment: 'parent', label: 'Parent', children: [childNode1] };
      childNode1.parent = parentNode;
      const pathData: PathData = {
        nodesInPath: [parentNode, childNode1],
        selectedNode: childNode1,
        pathParams: {},
        context: {}
      };

      const result = await navigationService.getTabNavData('/parent/child1', pathData);
      expect(result).toEqual({});
    });

    it('should return tab nav data when selectedNode has tabNav: true', async () => {
      const tabNode: Node = {
        pathSegment: 'tabs',
        label: 'Tabs',
        tabNav: true,
        viewUrl: '/tabs.html',
        children: [childNode1, childNode2]
      };
      const pathData: PathData = {
        nodesInPath: [tabNode],
        selectedNode: tabNode,
        pathParams: {},
        context: {}
      };

      const result = await navigationService.getTabNavData('/tabs', pathData);

      expect(result.selectedNode).toBe(tabNode);
      expect(result.items).toBeDefined();
      expect(result.basePath).toBeDefined();
      expect(result.navClick).toBeInstanceOf(Function);
      expect(result.overflowLabel).toBe('luigi.navigation.tabNav.more');
    });

    it('should translate the overflow ("More") label via i18n', async () => {
      luigiMock.i18n = jest.fn().mockReturnValue({
        getTranslation: jest.fn((key: string) => (key === 'luigi.navigation.tabNav.more' ? 'Mehr' : key))
      });
      const tabNode: Node = {
        pathSegment: 'tabs',
        label: 'Tabs',
        tabNav: true,
        viewUrl: '/tabs.html',
        children: [childNode1, childNode2]
      };
      const pathData: PathData = {
        nodesInPath: [tabNode],
        selectedNode: tabNode,
        pathParams: {},
        context: {}
      };

      const result = await navigationService.getTabNavData('/tabs', pathData);

      expect(result.overflowLabel).toBe('Mehr');
    });

    it('should return tab nav data when parent has tabNav: true', async () => {
      const parentNode: Node = {
        pathSegment: 'tabs',
        label: 'Tabs',
        tabNav: true,
        children: [childNode1, childNode2]
      };
      childNode1.parent = parentNode;
      const pathData: PathData = {
        nodesInPath: [parentNode, childNode1],
        selectedNode: childNode1,
        pathParams: {},
        context: {}
      };

      const result = await navigationService.getTabNavData('/tabs/child1', pathData);

      expect(result.selectedNode).toBe(childNode1);
      expect(result.items).toBeDefined();
      expect(result.navClick).toBeInstanceOf(Function);
    });

    it('should return empty object when hideTabNavAutomatically is true and only 1 child', async () => {
      const tabNode: Node = {
        pathSegment: 'tabs',
        label: 'Tabs',
        tabNav: { hideTabNavAutomatically: true },
        viewUrl: '/tabs.html',
        children: [childNode1]
      };
      const pathData: PathData = {
        nodesInPath: [tabNode],
        selectedNode: tabNode,
        pathParams: {},
        context: {}
      };

      const result = await navigationService.getTabNavData('/tabs', pathData);
      expect(result).toEqual({});
    });

    it('should return tab nav data when hideTabNavAutomatically is true but more than 1 child', async () => {
      const tabNode: Node = {
        pathSegment: 'tabs',
        label: 'Tabs',
        tabNav: { hideTabNavAutomatically: true },
        viewUrl: '/tabs.html',
        children: [childNode1, childNode2]
      };
      const pathData: PathData = {
        nodesInPath: [tabNode],
        selectedNode: tabNode,
        pathParams: {},
        context: {}
      };

      const result = await navigationService.getTabNavData('/tabs', pathData);

      expect(result.selectedNode).toBe(tabNode);
      expect(result.items).toBeDefined();
      expect(result.items!.length).toBeGreaterThan(0);
    });

    it('should include headerNode when showAsTabHeader is true and node is a webcomponent', async () => {
      const tabNode: Node = {
        pathSegment: 'tabs',
        label: 'Tabs',
        tabNav: { showAsTabHeader: true },
        viewUrl: 'http://localhost/header.js',
        webcomponent: true,
        context: { title: 'Header' },
        children: [childNode1, childNode2]
      };
      const pathData: PathData = {
        nodesInPath: [tabNode],
        selectedNode: tabNode,
        pathParams: {},
        context: { title: 'Current Context' }
      };

      const result = await navigationService.getTabNavData('/tabs', pathData);

      expect(result.headerNode).toBeDefined();
      expect(result.headerNode!.viewUrl).toBe('http://localhost/header.js');
      expect(result.headerNode!.webcomponent).toBe(true);
      expect(result.headerNode!.context).toEqual({ title: 'Current Context' });
    });

    it('should not include headerNode when showAsTabHeader is true but node is not a webcomponent', async () => {
      const tabNode: Node = {
        pathSegment: 'tabs',
        label: 'Tabs',
        tabNav: { showAsTabHeader: true },
        viewUrl: '/tabs.html',
        children: [childNode1, childNode2]
      };
      const pathData: PathData = {
        nodesInPath: [tabNode],
        selectedNode: tabNode,
        pathParams: {},
        context: {}
      };

      const result = await navigationService.getTabNavData('/tabs', pathData);

      expect(result.headerNode).toBeUndefined();
    });

    it('should use pathData.context for headerNode context', async () => {
      const tabNode: Node = {
        pathSegment: 'tabs',
        label: 'Tabs',
        tabNav: { showAsTabHeader: true },
        viewUrl: 'http://localhost/header.js',
        webcomponent: true,
        context: { static: 'node-context' },
        children: [childNode1, childNode2]
      };
      const pathData: PathData = {
        nodesInPath: [tabNode],
        selectedNode: tabNode,
        pathParams: {},
        context: { dynamic: 'route-context' }
      };

      const result = await navigationService.getTabNavData('/tabs', pathData);

      expect(result.headerNode!.context).toEqual({ dynamic: 'route-context' });
    });

    it('should log console.warn when tabNav is an object without hideTabNavAutomatically or showAsTabHeader', async () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const tabNode: Node = {
        pathSegment: 'tabs',
        label: 'Tabs',
        tabNav: {} as any,
        viewUrl: '/tabs.html',
        children: [childNode1, childNode2]
      };
      const pathData: PathData = {
        nodesInPath: [tabNode],
        selectedNode: tabNode,
        pathParams: {},
        context: {}
      };

      await navigationService.getTabNavData('/tabs', pathData);

      expect(warnSpy).toHaveBeenCalledWith('tabNav:{hideTabNavAutomatically:true|false} is not configured correctly.');
      warnSpy.mockRestore();
    });

    it('should not log console.warn when tabNav has hideTabNavAutomatically', async () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const tabNode: Node = {
        pathSegment: 'tabs',
        label: 'Tabs',
        tabNav: { hideTabNavAutomatically: true },
        viewUrl: '/tabs.html',
        children: [childNode1, childNode2]
      };
      const pathData: PathData = {
        nodesInPath: [tabNode],
        selectedNode: tabNode,
        pathParams: {},
        context: {}
      };

      await navigationService.getTabNavData('/tabs', pathData);

      expect(warnSpy).not.toHaveBeenCalled();
      warnSpy.mockRestore();
    });

    it('should not log console.warn when tabNav has showAsTabHeader', async () => {
      const warnSpy = jest.spyOn(console, 'warn').mockImplementation(() => {});
      const tabNode: Node = {
        pathSegment: 'tabs',
        label: 'Tabs',
        tabNav: { showAsTabHeader: true },
        viewUrl: 'http://localhost/header.js',
        webcomponent: true,
        children: [childNode1, childNode2]
      };
      const pathData: PathData = {
        nodesInPath: [tabNode],
        selectedNode: tabNode,
        pathParams: {},
        context: {}
      };

      await navigationService.getTabNavData('/tabs', pathData);

      expect(warnSpy).not.toHaveBeenCalled();
      warnSpy.mockRestore();
    });

    it('should fall back to tabNavNode.context when pathData.context is falsy', async () => {
      const tabNode: Node = {
        pathSegment: 'tabs',
        label: 'Tabs',
        tabNav: { showAsTabHeader: true },
        viewUrl: 'http://localhost/header.js',
        webcomponent: true,
        context: { fallback: 'node-context' },
        children: [childNode1, childNode2]
      };
      const pathData: PathData = {
        nodesInPath: [tabNode],
        selectedNode: tabNode,
        pathParams: {},
        context: undefined as any
      };

      const result = await navigationService.getTabNavData('/tabs', pathData);

      expect(result.headerNode!.context).toEqual({ fallback: 'node-context' });
    });
  });

  describe('NavigationService.isValidBackRoute', () => {
    it.each(['', 'fake-route'])('should return false when route is invalid', (route) => {
      navigationService._preservedViews.push({
        context: {},
        nextPath: '/next-route',
        path: '/current-route'
      });

      const result = navigationService.isValidBackRoute(route);

      expect(result).toEqual(false);
    });

    it('should return false when there are no preserved views', () => {
      navigationService._preservedViews = [];

      const result = navigationService.isValidBackRoute('/current-route');

      expect(result).toEqual(false);
    });

    it('should return true when route is valid', () => {
      navigationService._preservedViews.push({
        context: {},
        nextPath: '/next-route',
        path: '/current-route'
      });

      const result = navigationService.isValidBackRoute('/current-route');

      expect(result).toEqual(true);
    });
  });

  describe('NavigationService.processGoBackContext', () => {
    it.each([undefined, null])('should not handle dialog container when context is invalid', (ctx) => {
      const handleDialogContainerSpy = jest.spyOn(navigationService, 'handleDialogContainer');

      navigationService.processGoBackContext(ctx);

      expect(handleDialogContainerSpy).not.toHaveBeenCalled();
    });

    it.each([{ foo: 'bar' }, {}, true, false])('should handle dialog container when context is valid', (ctx) => {
      const activeContainerSpy = jest.spyOn(activeContainer, 'updateContext');
      const handleDialogContainerSpy = jest.spyOn(navigationService, 'handleDialogContainer');

      navigationService.processGoBackContext(ctx);

      expect(activeContainerSpy).toHaveBeenCalledWith({ goBackContext: ctx }, { withoutSync: false });
      expect(handleDialogContainerSpy).toHaveBeenCalledWith(ctx);
    });
  });

  describe('NavigationService._preservedViews', () => {
    it('should clear preserved views', () => {
      navigationService._preservedViews.push({
        context: {},
        nextPath: '/next-route',
        path: '/current-route'
      });

      expect(navigationService._preservedViews.length).toEqual(1);
      navigationService.clearPreservedViews();
      expect(navigationService._preservedViews.length).toEqual(0);
    });

    it('should remove last preserved view', () => {
      navigationService._preservedViews.push(
        {
          context: {},
          nextPath: '/next-route',
          path: '/current-route'
        },
        {
          context: {},
          nextPath: '/another-route',
          path: '/next-route'
        }
      );

      expect(navigationService._preservedViews.length).toEqual(2);
      navigationService.removeLastPreservedView();
      expect(navigationService._preservedViews.length).toEqual(1);
    });

    it('should get number of preserved views', () => {
      navigationService._preservedViews.push(
        {
          context: {},
          nextPath: '/next-route',
          path: '/current-route'
        },
        {
          context: {},
          nextPath: '/another-route',
          path: '/next-route'
        }
      );

      const result = navigationService.getPreservedViewsLength();
      expect(result).toEqual(2);
    });
  });

  describe('NavigationService.handleDialogContainer', () => {
    it('should update context in active container', () => {
      const ctx = { foo: 'bar' };
      const parentOne: any = createMockElement('dialog');
      const parentTwo: any = createMockElement('content');
      const containers = [
        { context: { existing: 'data' }, parentNode: parentOne, updateContext: jest.fn() },
        { context: { other: 'value' }, parentNode: parentTwo, updateContext: jest.fn() }
      ];
      jest.spyOn(GenericHelpers, 'getNodeList').mockReturnValue(containers as any);

      const result = (navigationService as any).handleDialogContainer(ctx);

      expect(containers[0].updateContext).toHaveBeenCalled();
      expect(containers[1].updateContext).not.toHaveBeenCalled();
      expect(result).toEqual(true);
    });

    it('should not update context in any container', () => {
      const ctx = { foo: 'bar' };
      const parentOne: any = createMockElement('dialog');
      const containers = [{ context: { existing: 'data' }, parentNode: parentOne, updateContext: jest.fn() }];
      jest.spyOn(GenericHelpers, 'getNodeList').mockReturnValue(containers as any);

      const result = (navigationService as any).handleDialogContainer(ctx);

      expect(containers[0].updateContext).not.toHaveBeenCalled();
      expect(result).toEqual(false);
    });
  });

  describe('NavigationService.handleGoBackRequest', () => {
    const flushPromises = () => new Promise(process.nextTick);

    it('should handle goBack request and trigger navigation when preserved view is stored', async () => {
      const ctx = { foo: 'bar' };
      const clearGoBackContextSpy = jest.spyOn(navigationService, 'clearGoBackContext');
      const prepareGoBackContextForNavigationSpy = jest.spyOn(navigationService, 'prepareGoBackContextForNavigation');
      const handleNavigationRequestSpy = jest
        .spyOn(navigationService, 'handleNavigationRequest')
        .mockResolvedValue(true);

      navigationService._preservedViews.push({
        context: {},
        nextPath: '/next-route',
        path: '/current-route'
      });
      navigationService.handleGoBackRequest(ctx);

      expect.assertions(3);
      expect(clearGoBackContextSpy).toHaveBeenCalled();
      await flushPromises();
      expect(prepareGoBackContextForNavigationSpy).toHaveBeenCalledWith(ctx);
      expect(handleNavigationRequestSpy).toHaveBeenCalledWith({
        path: '/current-route',
        withoutSync: false
      });
    });

    it('should handle goBack request and not trigger navigation when preserved view is not stored', async () => {
      const ctx = { foo: 'bar' };
      const clearGoBackContextSpy = jest.spyOn(navigationService, 'clearGoBackContext');
      const prepareGoBackContextForNavigationSpy = jest.spyOn(navigationService, 'prepareGoBackContextForNavigation');
      const handleNavigationRequestSpy = jest
        .spyOn(navigationService, 'handleNavigationRequest')
        .mockResolvedValue(true);

      jest.spyOn(navigationService, 'getPreservedViewsLength').mockReturnValue(0);
      navigationService.handleGoBackRequest(ctx);

      expect.assertions(3);
      expect(clearGoBackContextSpy).toHaveBeenCalled();
      await flushPromises();
      expect(prepareGoBackContextForNavigationSpy).not.toHaveBeenCalled();
      expect(handleNavigationRequestSpy).not.toHaveBeenCalled();
    });
  });

  describe('NavigationService.prepareGoBackContextForNavigation', () => {
    it('should update local "go-back" context when it is valid', () => {
      const ctx = { foo: 'bar' };
      const handleDialogContainerSpy = jest.spyOn(navigationService, 'handleDialogContainer');

      (navigationService as any).prepareGoBackContextForNavigation(ctx);

      expect(handleDialogContainerSpy).toHaveBeenCalledWith(ctx);
      expect((navigationService as any).goBackContext).toEqual({ goBackContext: ctx });
    });

    it.each([undefined, null])('should not update local "go-back" context when it is invalid', (ctx) => {
      const handleDialogContainerSpy = jest.spyOn(navigationService, 'handleDialogContainer');

      (navigationService as any).prepareGoBackContextForNavigation(ctx);

      expect(handleDialogContainerSpy).not.toHaveBeenCalled();
      expect((navigationService as any).goBackContext).toEqual(null);
    });
  });
});
