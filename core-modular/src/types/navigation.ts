import type { GlobalSearch } from './global-search';

export interface TopNavData {
  appSwitcher?: AppSwitcher;
  appTitle: string;
  contextSwitcher?: ContextSwitcher;
  favicon?: string;
  isHeaderDisabled: boolean;
  globalSearch?: GlobalSearch;
  logo: string;
  logoAltText: string;
  navClick?: (item: NavItem) => Promise<void>;
  productSwitcher?: ProductSwitcher;
  profile?: ProfileSettings;
  topNodes: NavItem[];
}

export interface AppSwitcher {
  showMainAppEntry?: boolean;
  items?: AppSwitcherItem[];
  itemRenderer?: (item: AppSwitcherItem, slot: HTMLElement, appSwitcherApiObj?: any) => void;
}

export interface AppSwitcherItem {
  title?: string;
  subtitle?: string;
  link?: string;
  selectionConditions?: selectionConditions;
}

export interface ContextSwitcher {
  actions?: any[];
  config?: any;
  options?: ContextSwitcherItem[];
  selectedLabel?: string;
  selectedNodePath?: any;
  selectedOption?: ContextSwitcherItem;
  switcherChange?: (selectedValue: string, selectedType?: string | undefined) => void;
}

export interface ContextSwitcherItem {
  clickHandler?: any;
  customRendererCategory?: any;
  id?: string;
  label?: string;
  link?: string;
  linkFromPath?: null | string;
  position?: 'bottom' | 'top';
  testId?: string;
}

export interface selectionConditions {
  route?: string;
  contextCriteria?: ContextCriteria[];
}

export interface ContextCriteria {
  key: string;
  value: string;
}

export interface ProfileSettings {
  authEnabled: boolean;
  signedIn: boolean;
  logout: ProfileLogout;
  items?: ProfileItem[];
  staticUserInfoFn?: () => Promise<UserInfo>;
  onUserInfoUpdate: (fn: (uInfo: UserInfo) => void) => void;
  settings?: UserSettingsProfileMenuEntry;
  itemClick: (item: ProfileItem) => void;
}

export interface UserSettingsProfileMenuEntry {
  label?: string;
  link?: string;
  openUserSettings?: () => void;
}

export interface ProfileLogout {
  label?: string;
  icon?: string;
  testId?: string;
  altText?: string;
  doLogout: () => void;
}

export interface ProfileItem {
  altText?: string;
  children?: ProfileItem[];
  externalLink?: ExternalLink;
  icon?: string;
  label?: string;
  link?: string;
  openNodeInModal?: boolean | ModalSettings;
  statusBadge?: {
    align: 'left' | 'right';
    label: string;
    type: StatusBadgeType;
  };
  testId?: string;
}

export interface UserSettingsDialogSettings {
  dialogHeader?: string;
  saveBtn?: string;
  dismissBtn?: string;
  /**
   * Render the micro-frontend container for a user-settings group.
   *
   * The head calls this **when a group becomes active** (selected/visible) and
   * mounts the returned element into the group's content area. Core owns the
   * per-group cache: a repeated call for the same `groupKey` returns the already
   * created container instead of building a new one, so the micro-frontend's
   * init handshake fires once per group on activation (not at dialog-open),
   * matching legacy Luigi core — and the head needs no cache of its own.
   *
   * @param groupConfig the group's configuration (viewUrl, context, webcomponent, …)
   * @param groupKey the group's key
   * @returns the `<luigi-container>` element to mount into the group's content area
   */
  renderMicroFrontendContainer?: (groupConfig: Record<string, any>, groupKey: string) => Promise<any>;
  onCloseCallback?: (storedUserSettings: any) => void;
  showFullScreenOnMobile?: boolean;
}

export interface UserInfo {
  name?: string;
  initials?: string;
  email?: string;
  picture?: string;
  description?: string;
}

export interface LeftNavData {
  selectedNode: Node;
  items: NavItem[];
  basePath: string;
  sideNavFooterText?: string;
  navClick?: (item: NavItem) => Promise<void>;
}

export interface PathData {
  context?: Record<string, any>;
  selectedNode?: Node;
  selectedNodeChildren?: Node[];
  nodesInPath?: Node[];
  rootNodes: Node[];
  pathParams: Record<string, any>;
  matchedPath: string;
}

export interface RootNode {
  node: Node;
}

export interface BadgeCounter {
  count?: () => number | Promise<number>;
  label?: string;
}

export type StatusBadgeType = 'critical' | 'informative' | 'negative' | 'neutral' | 'positive';

export interface Node {
  altText?: string;
  anonymousAccess?: any;
  badgeCounter?: BadgeCounter;
  category?: any;
  children?: Node[];
  clientPermissions?: {
    changeCurrentLocale?: boolean;
    urlParameters?: Record<string, any>;
  };
  compound?: CompoundConfig;
  context?: Record<string, any>;
  drawer?: DrawerSettings;
  decodeViewUrl?: boolean;
  externalLink?: ExternalLink;
  hideFromNav?: boolean;
  hideSideNav?: boolean;
  icon?: string;
  intendToHaveEmptyViewUrl?: boolean;
  isRootNode?: boolean;
  keepSelectedForChildren?: boolean;
  label?: string;
  link?: string;
  loadingIndicator?: {
    enabled: boolean;
  };
  navigationContext?: string;
  onNodeActivation?: (node: Node) => boolean | void;
  openNodeInModal?: boolean | ModalSettings;
  pageErrorHandler?: PageErrorHandler;
  parent?: Node;
  pathSegment?: string;
  runTimeErrorHandler?: RunTimeErrorHandler;
  showBreadcrumbs?: boolean;
  statusBadge?: {
    align: 'left' | 'right';
    label: string;
    type: StatusBadgeType;
  };
  tabNav?: boolean | TabNavConfig;
  titleResolver?: TitleResolver;
  tooltipText?: string;
  userSettingsGroup?: string;
  isolateView?: boolean;
  viewUrl?: string;
  visibleForFeatureToggles?: string[];
  virtualTree?: boolean;
  viewGroup?: string;
  webcomponent?:
    | boolean
    | {
        type?: string;
        selfRegistered?: boolean;
        tagName?: string;
      };
  _virtualTree?: Node;
  _virtualPathIndex?: number;
  _virtualViewUrl?: string;
  _rawContext?: Record<string, any>;
}

export interface PageErrorHandler {
  timeout: number;
  viewUrl?: string;
  redirectPath?: string;
  errorFn?: (node?: Node) => void;
}

export interface RunTimeErrorHandler {
  errorFn?: (error: object, node?: Node) => void;
}

export interface Category {
  altText?: string;
  collapsible?: boolean;
  icon?: string;
  id: string;
  isGroup?: boolean;
  label?: string;
  nodes?: NavItem[];
  tooltip?: string;
  navigateOnClick?: boolean | string;
}

export interface BreadcrumbItem {
  label: string;
  last?: boolean;
  node: Node;
  pending?: boolean;
  route: string | undefined;
}

export interface NavItem {
  altText?: string;
  badgeCounter?: BadgeCounter;
  category?: Category;
  externalLink?: ExternalLink;
  href?: string;
  icon?: string;
  node?: Node;
  label?: string;
  selected?: boolean;
  tooltip?: string;
  navigateOnClick?: boolean;
}

export interface TabNavConfig {
  showAsTabHeader?: boolean;
  hideTabNavAutomatically?: boolean;
}

export interface TabNavData {
  basePath?: string;
  headerNode?: {
    viewUrl: string;
    context?: Record<string, any>;
    webcomponent?: boolean | { type?: string; selfRegistered?: boolean; tagName?: string };
  };
  items?: NavItem[];
  navClick?: (item: NavItem) => Promise<void>;
  overflowLabel?: string;
  selectedNode?: any;
}

export interface BreadcrumbData {
  basePath?: string;
  clearBeforeRender?: boolean;
  items?: BreadcrumbItem[];
  renderer?: any;
  selectedNode?: Node;
}

export interface DrawerHeader {
  title: string;
}

export interface DialogSettings {
  nodeParams?: Record<string, any>;
  title?: string;
  _dialogType?: 'drawer' | 'modal';
  _liveLabel?: boolean;
}

export interface DrawerSettings extends DialogSettings {
  backdrop?: boolean;
  header?: DrawerHeader;
  overlap?: boolean;
  size?: 'l' | 'm' | 's' | 'xs';
}

export interface ModalSettings extends DialogSettings {
  closebtn_data_testid?: string;
  height?: string;
  keepPrevious?: boolean;
  showModalPathInUrl?: boolean;
  size?: 'fullscreen' | 'l' | 'm' | 's';
  width?: string;
  _modalId?: number;
  _modalIndex?: number;
}

export interface ProductSwitcher {
  altText?: string;
  columns?: number;
  icon?: string;
  items?: [ProductSwitcherItem];
  label?: string;
  testId?: string;
  productSwitcherItemClick?: (item: ProductSwitcherItem) => void;
}

export interface ProductSwitcherItem {
  altText?: string;
  externalLink?: ExternalLink;
  icon?: string;
  label?: string;
  link?: string;
  selected?: boolean;
  subTitle?: string;
  testId?: string;
}

export interface ExternalLink {
  url?: string;
  sameWindow?: boolean;
}

export interface NavigationOptions {
  fromContext?: string | null;
  fromClosestContext?: boolean;
  fromVirtualTreeRoot?: boolean;
  fromParent?: boolean;
  relative?: boolean;
  nodeParams?: Record<string, any>;
}

export interface NavigationRequestBase {
  /** Marks a navigation back to a preserved view (`goBack`); isolation does not apply to it, like in core. */
  isNavigateBack?: boolean;
  preserveView?: boolean;
  preventContextUpdate?: boolean;
  preventHistoryEntry?: boolean;
  withoutSync?: boolean;
  options?: NavigationOptions;
}

export interface NavigationRequestParams extends NavigationRequestBase {
  drawerSettings?: any;
  intent?: boolean;
  modalSettings?: any;
  newTab?: boolean;
  path: string;
}

export interface NavigationRequestEvent {
  detail: NavigationRequestBase;
}

export interface NavigationRequestDetail {
  drawer: unknown;
  fromClosestContext: boolean;
  fromContext: string | null;
  fromParent: boolean;
  fromVirtualTreeRoot: boolean;
  intent: boolean;
  link: string;
  modal: unknown;
  newTab: boolean;
  nodeParams: Record<string, string>;
  preserveView: boolean;
  preventContextUpdate: boolean;
  preventHistoryEntry: boolean;
  relative: boolean;
  withoutSync: boolean;
}

/**
 * Configuration for compound web components in Luigi.
 * Compound allows you to layout multiple web components in one micro frontend.
 */
import type { CompoundConfig } from './compound-config';
export type { CompoundConfig, LayoutConfig, RendererConfig } from './compound-config';

export interface TitleResolverCache {
  key: string;
  value: {
    label: string;
    icon?: string;
  };
}

export interface TitleResolver {
  request: {
    method: string;
    url: string;
    headers?: Record<string, string>;
    body?: any;
  };
  titlePropertyChain: string;
  titleDecorator?: string;
  iconPropertyChain?: string;
  prerenderFallback?: boolean;
  responsePath?: string;
  fallbackTitle?: string;
  fallbackIcon?: string;
  /** @internal runtime cache – not user-configured */
  _cache?: TitleResolverCache;
}

export interface ViewGroupSettings {
  preloadUrl?: string;
  loadOnStartup?: boolean;
  customData?: Record<string, any>;
  _liveCustomData?: Record<string, any>;
}

export type HistoryMethod = 'pushState' | 'replaceState';

export type MFType = 'main' | 'modal' | 'drawer' | 'usersettings';
