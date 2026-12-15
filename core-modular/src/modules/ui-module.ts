import Events, { LuigiCompoundContainer, LuigiContainer } from '@luigi-project/container';
import type { Luigi } from '../core-api/luigi';
import { NavigationService } from '../services/navigation.service';
import { PreloadingService } from '../services/preloading.service';
import { RoutingService } from '../services/routing.service';
import { serviceRegistry } from '../services/service-registry';
import { DirtyStatusService } from '../services/dirty-status.service';
import { ViewUrlDecoratorSvc } from '../services/viewurl-decorator';
import { RoutingHelpers } from '../utilities/helpers/routing-helpers';
import { ModalService, type ModalPromiseObject } from '../services/modal.service';
import { NodeDataManagementService } from '../services/node-data-management.service';
import type { DrawerSettings, ModalSettings, Node, UserSettingsDialogSettings, MFType } from '../types/navigation';
import { NavigationHelpers } from '../utilities/helpers/navigation-helpers';
import type { LuigiParams } from '../types/routing';
import { GenericHelpers } from '../utilities/helpers/generic-helpers';
import { AuthHelpers } from '../utilities/helpers/auth-helpers';
import { ViewGroupHelpers } from '../utilities/helpers/view-group-helpers';

const hasIsolatedView = (
  isolateView: boolean | undefined,
  isSameViewGroup: boolean,
  isolateAllViews: boolean
): boolean => {
  return !!isolateView || (isolateAllViews && isolateView !== false && !isSameViewGroup);
};

const createContainer = async (
  node: Node,
  luigi: Luigi,
  luigiParams?: LuigiParams,
  microFrontendType?: MFType
): Promise<HTMLElement> => {
  const userSettingGroups = await luigi.readUserSettings();
  const hasUserSettings = node.userSettingsGroup && typeof userSettingGroups === 'object' && userSettingGroups !== null;
  const userSettings = hasUserSettings && node.userSettingsGroup ? userSettingGroups[node.userSettingsGroup] : null;
  const nodeParams = luigiParams?.nodeParams || {};
  const pathParams = luigiParams?.pathParams || {};
  const searchParams = luigiParams?.searchParams || {};

  if (node.webcomponent && node.viewUrl && !RoutingHelpers.checkWCUrl(node.viewUrl, luigi)) {
    console.warn(`View URL '${node.viewUrl}' not allowed to be included`);
    return document.createElement('div');
  }

  if (node.compound) {
    const lcc: LuigiCompoundContainer = document.createElement('luigi-compound-container') as LuigiCompoundContainer;

    lcc.setAttribute('lui_container', 'true');
    lcc.viewurl = node.viewUrl
      ? serviceRegistry
          .get(ViewUrlDecoratorSvc)
          .applyDecorators(
            RoutingHelpers.substituteViewUrl(node, pathParams, nodeParams, luigi),
            node.decodeViewUrl ?? false
          )
      : '';
    lcc.webcomponent = node.webcomponent ?? false;
    lcc.compoundConfig = node.compound;
    (lcc as any).context = node.context;
    lcc.clientPermissions = node.clientPermissions ?? {};
    lcc.nodeParams = nodeParams;
    lcc.pathParams = pathParams;
    lcc.userSettings = {
      rootNodeUserSettingsGroup: node.userSettingsGroup,
      groupedUserSettings: userSettingGroups
    };
    lcc.searchParams = searchParams;
    lcc.activeFeatureToggleList = luigi.featureToggles().getActiveFeatureToggleList();
    lcc.locale = luigi.i18n().getCurrentLocale();
    lcc.theme = luigi.theming().getCurrentTheme();
    (lcc as any).viewGroup = node.viewGroup;
    (lcc as any).virtualTree = node.virtualTree || node._virtualTree;
    (lcc as any).virtualTreeRootNode = NavigationHelpers.findVirtualTreeRootNode(node);
    (lcc as any).luigiMfId = GenericHelpers.getRandomId();
    (lcc as any).currentNode = node;
    luigi.getEngine()._comm.addListeners(lcc, luigi);
    return lcc;
  } else {
    const lc: LuigiContainer = document.createElement('luigi-container') as LuigiContainer;

    lc.setAttribute('lui_container', 'true');
    if (microFrontendType === 'usersettings') {
      lc.classList.add('iframeUserSettingsCtn');
    }
    lc.viewurl = node.viewUrl
      ? serviceRegistry
          .get(ViewUrlDecoratorSvc)
          .applyDecorators(
            RoutingHelpers.substituteViewUrl(node, pathParams, nodeParams, luigi),
            node.decodeViewUrl ?? false
          )
      : '';
    lc.webcomponent = node.webcomponent ?? false;
    (lc as any).context = node.context;
    lc.authData = AuthHelpers.getStoredAuthData();
    lc.clientPermissions = node.clientPermissions ?? {};
    (lc as any).cssVariables = await luigi.theming().getCSSVariables();
    lc.nodeParams = nodeParams;
    lc.pathParams = pathParams;
    (lc as any).userSettingsGroup = node.userSettingsGroup;
    lc.userSettings = userSettings;
    lc.searchParams = searchParams;
    lc.activeFeatureToggleList = luigi.featureToggles().getActiveFeatureToggleList();
    lc.locale = luigi.i18n().getCurrentLocale();
    lc.theme = luigi.theming().getCurrentTheme();
    (lc as any).viewGroup = node.viewGroup;
    (lc as any).virtualTree = node.virtualTree || node._virtualTree;
    (lc as any).virtualTreeRootNode = NavigationHelpers.findVirtualTreeRootNode(node);
    setSandboxRules(lc, luigi);
    setAllowRules(lc, luigi);
    setIframeCreationInterceptor(lc, luigi, node, microFrontendType || 'main');
    setWebcomponentCreationInterceptor(lc, luigi, node, microFrontendType || 'main');
    (lc as any).luigiMfId = GenericHelpers.getRandomId();
    (lc as any).currentNode = node;
    luigi.getEngine()._comm.addListeners(lc, luigi);
    return lc;
  }
};

const setSandboxRules = (container: LuigiContainer, luigi: Luigi): void => {
  const customSandboxRules: string[] = luigi.getConfigValue('settings.customSandboxRules');

  if (!customSandboxRules?.length) {
    return;
  }

  const luigiDefaultSandboxRules: string[] = [
    'allow-forms', // Allows the resource to submit forms. If this keyword is not used, form submission is blocked.
    'allow-modals', // Lets the resource open modal windows.
    // 'allow-orientation-lock', // Lets the resource lock the screen orientation.
    // 'allow-pointer-lock', // Lets the resource use the Pointer Lock API.
    'allow-popups', // Allows popups (such as window.open(), _blank as target attribute, or showModalDialog()). If this keyword is not used, the popup will silently fail to open.
    'allow-popups-to-escape-sandbox', // Lets the sandboxed document open new windows without those windows inheriting the sandboxing. For example, this can safely sandbox an advertisement without forcing the same restrictions upon the page the ad links to.
    // 'allow-presentation', // Lets the resource start a presentation session.
    'allow-same-origin', // If this token is not used, the resource is treated as being from a special origin that always fails the same-origin policy.
    'allow-scripts' // Lets the resource run scripts (but not create popup windows).
    // 'allow-storage-access-by-user-activation', // Lets the resource request access to the parent's storage capabilities with the Storage Access API.
    // 'allow-top-navigation', // Lets the resource navigate the top-level browsing context (the one named _top).
    // 'allow-top-navigation-by-user-activation', // Lets the resource navigate the top-level browsing context, but only if initiated by a user gesture.
    // 'allow-downloads-without-user-activation' // Allows for downloads to occur without a gesture from the user.
  ];
  const activeSandboxRules: string[] = customSandboxRules
    ? [...new Set([...luigiDefaultSandboxRules, ...customSandboxRules])]
    : luigiDefaultSandboxRules;

  container.sandboxRules = activeSandboxRules;
};

const setAllowRules = (container: LuigiContainer, luigi: Luigi): void => {
  const allowRules: string[] = luigi.getConfigValue('settings.allowRules');

  if (!allowRules?.length) {
    return;
  }

  allowRules.forEach((rule: string, index: number) => {
    allowRules[index] = rule + (rule.indexOf(';') != -1 ? '' : ';');
  });

  container.allowRules = allowRules;
};

const setIframeCreationInterceptor = (
  container: LuigiContainer,
  luigi: Luigi,
  currentNode: Node,
  microFrontendType: string
): void => {
  const interceptor = luigi.getConfigValue('settings.iframeCreationInterceptor');
  if (GenericHelpers.isFunction(interceptor)) {
    (container as any).iframeCreationInterceptor = interceptor;
    (container as any)._luigiCurrentNode = currentNode;
    (container as any)._luigiMicroFrontendType = microFrontendType;
  }
};

const setWebcomponentCreationInterceptor = (
  container: LuigiContainer,
  luigi: Luigi,
  currentNode: Node,
  microFrontendType: string
): void => {
  const interceptor = luigi.getConfigValue('settings.webcomponentCreationInterceptor');
  if (GenericHelpers.isFunction(interceptor)) {
    (container as any).webcomponentCreationInterceptor = interceptor;
    (container as any).currentNode = currentNode;
    (container as any)._luigiMicroFrontendType = microFrontendType !== 'main';
  }
};

const handleDialogContainers = async (
  context: Record<string, any>,
  withoutSync: boolean,
  luigi: Luigi
): Promise<void> => {
  const showModalPathInUrl = luigi.getConfigValue('routing.showModalPathInUrl');
  const modalService = serviceRegistry.get(ModalService);

  if (showModalPathInUrl) {
    const routingService = serviceRegistry.get(RoutingService);
    const hashRouting = !!luigi.getConfigValue('routing.useHashRouting');
    const routeInfo = RoutingHelpers.getCurrentPath(luigi, hashRouting, true);
    const closed = await modalService.closeModalsWithDirtyCheck();

    if (closed) {
      await routingService.handleBookmarkableModalPath(routeInfo, false);

      if (UIModule.drawerContainer && UIModule.drawerContainer?.updateContext) {
        UIModule.drawerContainer.updateContext(context || {}, { withoutSync });
      }
    }
  } else {
    const allContainers = GenericHelpers.getNodeList('luigi-container[lui_container]', true);
    const dirtyStatusService = serviceRegistry.get(DirtyStatusService);
    const checkContainer = async (container: any): Promise<void> => {
      if (dirtyStatusService.shouldShowUnsavedChangesModal(container)) {
        try {
          await dirtyStatusService.getUnsavedChangesModalPromise(container);
        } catch (e) {
          return;
        }
      }
    };

    if (UIModule.modalContainer.length) {
      for (const container of UIModule.modalContainer) {
        await checkContainer(container);
      }
    }

    if (UIModule.drawerContainer) {
      await checkContainer(UIModule.drawerContainer);
    }

    if (allContainers?.length > 1) {
      const dialogContainers = allContainers.filter(
        (container: any) => !container.parentNode.classList.contains('content')
      );

      dialogContainers.forEach((container: any) => {
        if (container?.updateContext) {
          container.updateContext(context || {}, { withoutSync });
        }
      });
    }
  }
};

export const UIModule = {
  navService: undefined as unknown as NavigationService,
  routingService: undefined as unknown as RoutingService,
  luigi: undefined as unknown as Luigi,
  modalContainer: [] as any,
  drawerContainer: undefined as any,
  drawerData: undefined as any,
  init: (luigi: Luigi) => {
    UIModule.navService = serviceRegistry.get(NavigationService);
    UIModule.routingService = serviceRegistry.get(RoutingService);
    UIModule.luigi = luigi;
    luigi.getEngine()._connector?.renderMainLayout();
    const preloadingService = serviceRegistry.get(PreloadingService);
    preloadingService.shouldPreload = true;
    preloadingService.preload(true);
    preloadingService.shouldPreload = false;
  },
  update: async (scopes?: string[]) => {
    const croute = UIModule.routingService.getCurrentRoute();
    if (!croute) {
      return;
    }
    const noScopes = !scopes || scopes.length === 0;

    /*
      Available scopes:

        navigation
        navigation.badges
        navigation.nodes
        navigation.profile
        navigation.contextSwitcher
        navigation.viewgroupdata
        navigation.productSwitcher
        settings
        settings.theming
        settings.footer
        settings.header
    */

    if (noScopes || scopes.includes('navigation') || scopes.includes('navigation.nodes')) {
      serviceRegistry.get(NodeDataManagementService).deleteCache();
    }

    const shouldUpdateLiveLabels =
      noScopes ||
      scopes.includes('navigation') ||
      scopes.includes('navigation.nodes') ||
      scopes.includes('navigation.viewgroupdata');

    if (shouldUpdateLiveLabels) {
      const modalService = serviceRegistry.get(ModalService);
      if (modalService.getModalStackLength()) {
        UIModule.modalContainer.forEach(async (modal: any, index: number) => {
          const settings = modalService.getModalSettings(index) as ModalSettings;
          const node = (modal?.currentNode || { label: settings?.title ?? '' }) as Node;
          if (settings._liveLabel) {
            const id = settings._modalId;
            const title = RoutingHelpers.resolveNodeLabel(node, UIModule.luigi);
            modalService.updateModalSettings({ title }, index, id);
            UIModule.luigi.getEngine()._connector?.updateModalSettings(modalService.getModalSettings(index));
          }
        });
      }
      if (UIModule.drawerContainer && UIModule.drawerData) {
        const node = UIModule.drawerData.node;
        const settings = { ...(UIModule.drawerData.settings as DrawerSettings) };
        if (settings._liveLabel) {
          const title = RoutingHelpers.resolveNodeLabel(node, UIModule.luigi);
          if (settings.header && GenericHelpers.isObject(settings.header)) {
            settings.header.title = title;
          }
          UIModule.luigi.getEngine()._connector?.updateModalSettings({ ...settings, ...{ title } });
        }
      }
    }

    const isViewGroupDataOnly = scopes?.length === 1 && scopes[0] === 'navigation.viewgroupdata';

    if (isViewGroupDataOnly) {
      const pathData = await UIModule.navService.getPathData(croute.path);
      const connector = UIModule.luigi.getEngine()._connector;
      const [topNavData, leftNavData, tabNavData, breadcrumbData] = await Promise.all([
        UIModule.navService.getTopNavData(croute.path, pathData),
        UIModule.navService.getLeftNavData(croute.path, pathData),
        UIModule.navService.getTabNavData(croute.path, pathData),
        UIModule.navService.getBreadcrumbData(croute.path, pathData, (resolved) => {
          connector?.renderBreadcrumbs(resolved);
        })
      ]);
      connector?.renderTopNav(topNavData);
      connector?.renderLeftNav(leftNavData);
      connector?.renderTabNav(tabNavData);
      connector?.renderBreadcrumbs(breadcrumbData);
      return;
    }

    if (
      noScopes ||
      scopes.includes('settings.header') ||
      scopes.includes('settings') ||
      scopes.includes('navigation') ||
      scopes.includes('navigation.badges') ||
      scopes.includes('navigation.profile') ||
      scopes.includes('navigation.contextSwitcher') ||
      scopes.includes('navigation.productSwitcher') ||
      scopes.includes('navigation.viewgroupdata')
    ) {
      UIModule.luigi.getEngine()._connector?.renderTopNav(await UIModule.navService.getTopNavData(croute.path));
    }
    if (
      noScopes ||
      scopes.includes('navigation') ||
      scopes.includes('navigation.nodes') ||
      scopes.includes('navigation.viewgroupdata') ||
      scopes.includes('settings') ||
      scopes.includes('settings.footer')
    ) {
      UIModule.luigi.getEngine()._connector?.renderLeftNav(await UIModule.navService.getLeftNavData(croute.path));
    }
    if (
      noScopes ||
      scopes.includes('navigation') ||
      scopes.includes('navigation.nodes') ||
      scopes.includes('navigation.viewgroupdata') ||
      scopes.includes('settings') ||
      scopes.includes('settings.footer')
    ) {
      UIModule.luigi.getEngine()._connector?.renderTabNav(await UIModule.navService.getTabNavData(croute.path));
      const uiConnector = UIModule.luigi.getEngine()._connector;
      uiConnector?.renderBreadcrumbs(
        await UIModule.navService.getBreadcrumbData(croute.path, undefined, (resolved) => {
          uiConnector?.renderBreadcrumbs(resolved);
        })
      );
    }
    if (noScopes || scopes.includes('navigation') || scopes.includes('navigation.nodes')) {
      if (croute.path) {
        const pathData = await UIModule.navService.getPathData(croute.path);
        const currentNode = pathData?.selectedNode ?? croute.node;
        if (currentNode) {
          croute.node = currentNode;
          UIModule.updateMainContent(currentNode, UIModule.luigi);
        }
      }
    } else if (scopes.includes('settings.theming')) {
      if (croute.node) {
        UIModule.updateMainContent(croute.node, UIModule.luigi);
      }
    }
  },
  updateMainContent: async (
    currentNode: Node,
    luigi: Luigi,
    luigiParams?: LuigiParams,
    withoutSync?: boolean,
    preventContextUpdate?: boolean,
    preserveView?: boolean,
    isNavigateBack?: boolean
  ) => {
    const userSettingGroups = await luigi.readUserSettings();
    const hasUserSettings =
      currentNode.userSettingsGroup && typeof userSettingGroups === 'object' && userSettingGroups !== null;
    const userSettings =
      hasUserSettings && currentNode.userSettingsGroup ? userSettingGroups[currentNode.userSettingsGroup] : null;
    const containerWrapper = luigi.getEngine()._connector?.getContainerWrapper();
    luigi.getEngine()._connector?.hideLoadingIndicator(containerWrapper);
    const nodeParams = luigiParams?.nodeParams || {};
    const pathParams = luigiParams?.pathParams || {};
    const searchParams = luigiParams?.searchParams || {};
    const isolateAllViews = !!luigi.getConfigValue('navigation.defaults.isolateView');

    if (currentNode && containerWrapper) {
      let currentContainer: any;
      let viewGroupContainer: any;
      let currentVirtualTreeRootNode: any;

      if (currentNode.virtualTree || currentNode._virtualTree) {
        currentVirtualTreeRootNode = NavigationHelpers.findVirtualTreeRootNode(currentNode);
      }

      const hasBackContext = !!UIModule.navService.getGoBackContext();
      const viewStackSize = UIModule.navService.getPreservedViewsLength();
      const resolvedViewUrl = currentNode.viewUrl
        ? serviceRegistry
            .get(ViewUrlDecoratorSvc)
            .applyDecorators(
              RoutingHelpers.substituteViewUrl(currentNode, pathParams, nodeParams, luigi),
              currentNode.decodeViewUrl ?? false
            )
        : '';

      [...containerWrapper.childNodes].forEach((element: any) => {
        if (element.tagName?.indexOf('LUIGI-') !== 0) return;

        const isSameViewGroup = !!currentNode.viewGroup && element.viewGroup === currentNode.viewGroup;
        const nextViewIsolated = hasIsolatedView(currentNode.isolateView, isSameViewGroup, isolateAllViews);
        // Navigating back restores a preserved view. Like core (isNavigateBack / pvSituation), isolation
        // does not apply to that case, otherwise goBack would lose the preserved view. A forward navigation
        // to the same URL is not a restore and stays isolated.
        const isolatedForReuse = nextViewIsolated && !(isNavigateBack && (element as any)._luigiPreserved);
        const previousNode = element.currentNode;
        const isSamePreviousViewGroup =
          isSameViewGroup &&
          previousNode?.viewGroup === currentNode.viewGroup &&
          !!previousNode?.viewUrl &&
          !!currentNode.viewUrl &&
          NavigationHelpers.getUrlOrigin(previousNode.viewUrl) === NavigationHelpers.getUrlOrigin(currentNode.viewUrl);
        const previousViewIsolated =
          previousNode && hasIsolatedView(previousNode.isolateView, isSamePreviousViewGroup, isolateAllViews);

        // Isolation applies on leaving the active view as well as on entering the next one.
        if (!withoutSync && element.style.display !== 'none' && previousViewIsolated && !element._luigiPreserved) {
          if (preserveView) {
            element._luigiPreserved = true;
            element.style.display = 'none';
          } else {
            element.remove();
          }
          return;
        }

        if (withoutSync) {
          currentContainer = element;
        }

        // The view group container is left: either another view group is navigated to, or the next view
        // is isolated while this container is a cached one (core: switchActiveIframe keeps cached `vg` iframes).
        const leavesViewGroup =
          element.viewGroup &&
          (currentNode.viewGroup !== element.viewGroup ||
            (isolatedForReuse && ViewGroupHelpers.canCache(element.viewGroup, luigi)));

        if (leavesViewGroup) {
          if (!withoutSync) {
            const vgSettings = luigi.getConfigValue('navigation.viewGroupSettings')?.[element.viewGroup];
            if (vgSettings?.preloadUrl) {
              element.style.display = 'none';
              element.viewurl = vgSettings.preloadUrl;
              element.context = {};
              element.nodeParams = {};
              element.pathParams = {};
            } else if (preserveView) {
              (element as any)._luigiPreserved = true;
              element.style.display = 'none';
            } else if ((element as any)._luigiPreserved) {
              element.style.display = 'none';
            } else {
              element.remove();
            }
          }
        } else if (element.webcomponent) {
          if (!withoutSync && !(element as any)._luigiPreserved) {
            element.remove();
          }
        } else {
          const canReuseViewGroup = ViewGroupHelpers.canReuseViewGroup(
            element.viewGroup,
            element.viewurl,
            resolvedViewUrl,
            luigi
          );

          if (
            withoutSync ||
            (!isolatedForReuse &&
              (canReuseViewGroup ||
                (element.virtualTree && currentVirtualTreeRootNode === element.virtualTreeRootNode)))
          ) {
            if (preserveView || ((element as any)._luigiPreserved && viewStackSize)) {
              (element as any)._luigiPreserved = !hasBackContext;
              element.style.display = 'none';
            } else {
              (element as any)._luigiPreserved = hasBackContext;
              element.style.display = 'block';
              viewGroupContainer = element;
            }
          } else if (
            !isolatedForReuse &&
            !currentNode.viewGroup &&
            !currentNode.webcomponent &&
            element.viewurl &&
            (preventContextUpdate || (resolvedViewUrl && GenericHelpers.isSameUrl(element.viewurl, resolvedViewUrl)))
          ) {
            (element as any)._luigiPreserved = false;
            element.style.display = 'block';
            viewGroupContainer = element;
          } else {
            if (preserveView) {
              (element as any)._luigiPreserved = true;
              element.style.display = 'none';
            } else if (!withoutSync && !(element as any)._luigiPreserved) {
              element.remove();
            }
          }
        }
      });

      if (viewGroupContainer && viewGroupContainer._luigiPreloading) {
        viewGroupContainer._luigiPreloading = false;
        serviceRegistry.get(PreloadingService).viewGroupLoaded(viewGroupContainer);
      }

      if (viewGroupContainer) {
        const previousViewUrl = viewGroupContainer.viewurl;

        viewGroupContainer.viewStackSize = viewStackSize;
        (viewGroupContainer as any).currentNode = currentNode;

        if (!withoutSync && !preventContextUpdate) {
          viewGroupContainer.style.display = 'block';
          viewGroupContainer.viewurl = resolvedViewUrl;
          viewGroupContainer.nodeParams = nodeParams;
          viewGroupContainer.pathParams = pathParams;
          viewGroupContainer.clientPermissions = currentNode.clientPermissions;
          viewGroupContainer.searchParams = searchParams;
          viewGroupContainer.locale = luigi.i18n().getCurrentLocale();
          viewGroupContainer.theme = luigi.theming().getCurrentTheme();
          viewGroupContainer.activeFeatureToggleList = luigi.featureToggles().getActiveFeatureToggleList();
          viewGroupContainer.userSettingsGroup = currentNode.userSettingsGroup;
          viewGroupContainer.userSettings = userSettings;

          setSandboxRules(viewGroupContainer, luigi);
          setAllowRules(viewGroupContainer, luigi);
        }

        if (withoutSync && !preventContextUpdate) {
          // withoutSync: forward the fresh params to the client so navigations that change
          // node/path/search params don't leave the client with stale params (parity with core).
          // Deliberately does NOT touch viewurl/display, preserving the no-reload guarantee.
          viewGroupContainer.nodeParams = nodeParams;
          viewGroupContainer.pathParams = pathParams;
          viewGroupContainer.searchParams = searchParams;
        }

        if (!preventContextUpdate) {
          //IMPORTANT!!! This needs to be at the end
          const viewUrlChanged = !!resolvedViewUrl && previousViewUrl !== resolvedViewUrl;
          const goBackContext = UIModule.navService.getGoBackContext() || {};
          const newContext = { ...currentNode.context, ...goBackContext };

          if (viewUrlChanged && !viewGroupContainer.virtualTree && !withoutSync) {
            viewGroupContainer.context = newContext;
            viewGroupContainer.updateViewUrl(resolvedViewUrl);
          } else {
            viewGroupContainer.updateContext(newContext, { withoutSync: !!withoutSync });
          }
          // Dialogs (modals/drawer) must be handled for every navigation, independent of how the main container is updated
          await handleDialogContainers(newContext, !!withoutSync, luigi);
        }
      } else {
        if (!withoutSync) {
          const container = await createContainer(currentNode, luigi, luigiParams, 'main');
          const connector = luigi.getEngine()._connector;

          (container as any).viewStackSize = viewStackSize;
          containerWrapper?.appendChild(container);

          if (currentNode.loadingIndicator?.enabled !== false) {
            connector?.showLoadingIndicator(containerWrapper);
          }
        } else {
          const goBackContext = UIModule.navService.getGoBackContext() || {};
          const newContext = { ...currentNode.context, ...goBackContext };

          currentContainer.viewStackSize = viewStackSize;
          (currentContainer as any).currentNode = currentNode;

          if (!preventContextUpdate && currentContainer) {
            currentContainer.updateContext(newContext, { withoutSync });
            await handleDialogContainers(newContext, !!withoutSync, luigi);
          }
        }
      }

      const allChildNodes = [...containerWrapper.childNodes];

      if (hasBackContext && !viewStackSize && allChildNodes.length > 1) {
        const lastItem: any = allChildNodes.at(-1);

        if (lastItem && lastItem.style.display === 'none') {
          lastItem.remove();
        }
      }

      UIModule.navService.clearGoBackContext();
    }
  },
  openModal: async (
    luigi: Luigi,
    node: Node,
    modalSettings: ModalSettings,
    onCloseCallback?: (goBackValue?: any) => void,
    luigiParams?: LuigiParams
  ) => {
    const lc = await createContainer(node, luigi, luigiParams, 'modal');
    UIModule.modalContainer.push(lc);
    const routingService = serviceRegistry.get(RoutingService);
    const modalService = serviceRegistry.get(ModalService);
    const dirtyStatusService = serviceRegistry.get(DirtyStatusService);

    let resolved = false;
    let resolveFn: ((goBackValue?: any) => void) | undefined;
    let onCloseRequestHandler: (() => void) | undefined;

    const completeClose = (updateUrl: boolean, ...args: [goBackValue?: any]) => {
      if (resolved) return;
      try {
        onCloseCallback?.(...args);
      } finally {
        resolveFn?.(...args);
        const showModalPathInUrl =
          modalSettings.showModalPathInUrl ?? luigi.getConfigValue('routing.showModalPathInUrl');
        if (updateUrl && showModalPathInUrl && modalService.getModalStackLength() === 0) {
          routingService.removeModalDataFromUrl(true);
        }
      }
    };

    const onCloseRequest = () => {
      return new Promise<void>((resolve) => {
        resolveFn = (goBackValue?: any) => {
          if (resolved) return;
          resolved = true;
          resolve();
          modalService.removeLastModalFromStack();
          if (typeof goBackValue === 'boolean' || (goBackValue && typeof goBackValue === 'object')) {
            UIModule.navService.removeLastPreservedView();
            setTimeout(() => UIModule.navService.processGoBackContext(goBackValue));
          }
        };

        onCloseRequestHandler = async () => {
          if (resolved) return;
          try {
            await dirtyStatusService.getUnsavedChangesModalPromise(lc);
          } catch (e) {
            return;
          }
          completeClose(true);
        };

        const onGoBackRequestHandler = async (event: any) => {
          if (resolved) return;
          try {
            await dirtyStatusService.getUnsavedChangesModalPromise(lc);
          } catch (e) {
            return;
          }
          const goBackContext = event?.detail || event?.payload;
          completeClose(true, goBackContext);
        };

        lc.addEventListener(Events.CLOSE_CURRENT_MODAL_REQUEST, onCloseRequestHandler);
        lc.addEventListener(Events.GO_BACK_REQUEST, onGoBackRequestHandler);
      });
    };

    const closePromise = onCloseRequest();

    modalSettings._modalIndex = modalService.getModalStackLength();

    const modalPromiseObj: ModalPromiseObject = {
      closePromise,
      resolveFn,
      onCloseRequestHandler,
      onInternalClose: () => {
        if (resolved) return;
        try {
          dirtyStatusService.clearDirtyState(lc);
          // Routing already changed the URL; only notify and resolve here.
          completeClose(false);
        } catch (e) {
          console.warn('onInternalClose failed', e);
        }
      },
      modalsettings: modalSettings
    };

    modalService.registerModal(modalPromiseObj);

    luigi.getEngine()._connector?.renderModal(
      lc,
      modalSettings,
      async () => {
        if (resolved) return;
        try {
          await dirtyStatusService.getUnsavedChangesModalPromise(lc);
        } catch (e) {
          return;
        }
        completeClose(true);
      },
      () => closePromise
    );

    const connector = luigi.getEngine()._connector;
    if (node.loadingIndicator?.enabled !== false) {
      connector?.showLoadingIndicator(lc.parentElement as HTMLElement);
    }
  },
  updateModalSettings: (modalSettings: ModalSettings, addHistoryEntry: boolean, luigi: Luigi) => {
    const modalService = serviceRegistry.get(ModalService);
    if (modalService.getModalStackLength() === 0) {
      return;
    }
    modalService.updateFirstModalSettings(modalSettings);
    const routingService = serviceRegistry.get(RoutingService);

    const modalPath = RoutingHelpers.getModalPathFromPath(luigi);
    if (modalPath) {
      routingService.updateModalDataInUrl(modalPath, modalService.getModalSettings(), addHistoryEntry);
    }
    luigi.getEngine()._connector?.updateModalSettings(modalService.getModalSettings());
  },
  openDrawer: async (
    luigi: Luigi,
    node: Node,
    drawerSettings: DrawerSettings,
    onCloseCallback?: (goBackValue?: any) => void,
    luigiParams?: LuigiParams
  ) => {
    const dirtyStatusService = serviceRegistry.get(DirtyStatusService);

    if (UIModule.drawerContainer) {
      if (dirtyStatusService.shouldShowUnsavedChangesModal(UIModule.drawerContainer)) {
        try {
          await dirtyStatusService.getUnsavedChangesModalPromise(UIModule.drawerContainer);
        } catch (e) {
          return;
        }
      }
    }

    const lc = await createContainer(node, luigi, luigiParams, 'drawer');
    UIModule.drawerContainer = lc;
    UIModule.drawerData = { node, settings: drawerSettings };

    let resolved = false;
    let resolveFn: ((goBackValue?: any) => void) | undefined;
    const closePromise = new Promise<void>((resolve) => {
      resolveFn = (goBackValue?: any) => {
        if (resolved) return;
        resolved = true;
        resolve();
        if (typeof goBackValue === 'boolean' || (goBackValue && typeof goBackValue === 'object')) {
          UIModule.navService.removeLastPreservedView();
          setTimeout(() => UIModule.navService.processGoBackContext(goBackValue));
        }
      };

      const onCloseRequestHandler = async () => {
        try {
          await dirtyStatusService.getUnsavedChangesModalPromise(lc);
        } catch (e) {
          return;
        }
        UIModule.drawerContainer = undefined;
        UIModule.drawerData = undefined;
        dirtyStatusService.clearDirtyState(lc);
        resolveFn && resolveFn();
      };

      const onGoBackRequestHandler = async (event: any) => {
        try {
          await dirtyStatusService.getUnsavedChangesModalPromise(lc);
        } catch (e) {
          return;
        }
        const goBackContext = event?.detail || event?.payload;
        onCloseCallback?.(goBackContext);
        resolveFn && resolveFn(goBackContext);
      };

      lc.addEventListener(Events.CLOSE_CURRENT_MODAL_REQUEST, onCloseRequestHandler);
      lc.addEventListener(Events.GO_BACK_REQUEST, onGoBackRequestHandler);
    });

    luigi.getEngine()._connector?.renderDrawer(
      lc,
      drawerSettings,
      async () => {
        try {
          await dirtyStatusService.getUnsavedChangesModalPromise(lc);
        } catch (e) {
          return;
        }
        onCloseCallback?.();
        UIModule.drawerContainer = undefined;
        UIModule.drawerData = undefined;
        dirtyStatusService.clearDirtyState(lc);
        resolveFn && resolveFn();
      },
      () => closePromise
    );

    const connector = luigi.getEngine()._connector;
    if (node.loadingIndicator?.enabled !== false) {
      connector?.showLoadingIndicator(lc.parentElement as HTMLElement);
    }
  },

  openUserSettings: async (
    userSettingsDialogSettings: UserSettingsDialogSettings,
    userSettingData: any,
    previousUserSettings: any,
    initialUserSettings: any,
    luigi: Luigi
  ) => {
    const mfeStoredSettings: Record<string, any> = {};
    const userSettingsContainers: Record<string, LuigiContainer> = {};

    const renderMicroFrontendContainer = async (groupConfig: any, groupKey: string): Promise<LuigiContainer> => {
      if (userSettingsContainers[groupKey]) {
        return userSettingsContainers[groupKey];
      }
      const viewUrl = groupConfig.viewUrl;
      const isWebComponent = groupConfig.webcomponent ?? false;
      const userSettingsData = previousUserSettings?.[groupKey] || {};
      const context = { ...groupConfig.context, userSettingsData: userSettingsData };
      const lc = (await createContainer(
        { viewUrl, userSettingsGroup: groupKey, webcomponent: isWebComponent, context } as Node,
        luigi,
        undefined,
        'usersettings'
      )) as LuigiContainer;
      userSettingsContainers[groupKey] = lc;
      lc.addEventListener(Events.CUSTOM_MESSAGE, (event: any) => {
        const message = event.detail;
        if (message?.id === 'luigi.updateUserSettings') {
          const data = message.data?.data ?? message.data;
          mfeStoredSettings[groupKey] = data;

          const target = userSettingsContainers[groupKey];
          if (target?.updateContext) {
            target.updateContext({ userSettingsData: data }, { withoutSync: false });
          }
        }
      });

      return lc;
    };
    const onCloseCallback = async (storedUserSettings: any) => {
      const merged = { ...storedUserSettings, ...mfeStoredSettings };
      await luigi.storeUserSettings(merged, previousUserSettings);
    };
    userSettingsDialogSettings.renderMicroFrontendContainer = renderMicroFrontendContainer;
    userSettingsDialogSettings.onCloseCallback = onCloseCallback;
    luigi.getEngine()._connector?.openUserSettings(userSettingsDialogSettings, userSettingData, initialUserSettings);
  }
};
