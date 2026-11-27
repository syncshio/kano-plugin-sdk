import type { DefineComponent, VNode } from 'vue'
import type { LaunchHelpers } from './api/launch-tools'

export interface HostMenuItem {
  id: string
  label: string
  icon?: string
  disabled?: boolean
  danger?: boolean
  divider?: boolean
  shortcut?: string
  checked?: boolean
  children?: HostMenuItem[]
}

export interface HostBreadcrumb {
  label: string
  path: string
}

interface MenuButtonProps {
  items: readonly HostMenuItem[]
  icon?: string
  disabled?: boolean
  size?: 'xs' | 'sm'
  severity?: string
  onSelect?: (item: HostMenuItem) => void
}

export interface PluginHostModule extends LaunchHelpers {
  PageShell: DefineComponent<{
    title?: string
    help?: string
    maxWidth?: 'prose' | 'standard' | 'fluid'
    padded?: boolean
  }>
  FilterBar: DefineComponent
  InspectorDrawer: DefineComponent<{
    visible?: boolean
    modal?: boolean
    title: string
    subtitle?: string
    widthClass?: string
    'onUpdate:visible'?: (visible: boolean) => void
    onAfterHide?: () => void
  }>
  FormField: DefineComponent<{
    label: string
    fieldId?: string
    help?: string
    hint?: string
    error?: string
    layout?: 'vertical' | 'inline'
  }> &
    (new () => {
      $slots: {
        default(props: { id: string; describedBy: string | undefined; invalid: boolean }): VNode[]
      }
    })
  KanoBadge: DefineComponent<{
    label: string
    icon?: string
    tone?: 'neutral' | 'success' | 'warning' | 'danger' | 'info'
    variant?: 'subtle' | 'outline' | 'overlay'
    size?: 'xs' | 'sm'
  }>
  FilterChip: DefineComponent<{
    active?: boolean
    label: string
    count?: number
    icon?: string
    size?: 'xs' | 'sm'
    disabled?: boolean
    onClick?: (event: MouseEvent) => void
  }>
  Disclosure: DefineComponent<{
    title: string
    badge?: string | number
    defaultOpen?: boolean
    open?: boolean
    variant?: 'card' | 'flush' | 'subtle'
    'onUpdate:open'?: (value: boolean) => void
  }>
  ActionMenu: DefineComponent<
    MenuButtonProps & { label?: string; iconOnly?: boolean; text?: boolean; outlined?: boolean }
  >
  ContextMenu: DefineComponent<{
    items: readonly HostMenuItem[]
    visible: boolean
    position?: { x: number; y: number }
    anchor?: HTMLElement | null
    label?: string
    onSelect?: (item: HostMenuItem) => void
    onClose?: () => void
  }>
  SplitButton: DefineComponent<
    MenuButtonProps & {
      label: string
      primaryDisabled?: boolean
      menuLabel?: string
      onClick?: (event: MouseEvent) => void
    }
  >
  BreadcrumbBar: DefineComponent<{
    items: readonly HostBreadcrumb[]
    label?: string
    disabled?: boolean
    onNavigate?: (item: HostBreadcrumb) => void
  }>
  DataList: DefineComponent
  DataRow: DefineComponent<{ actionsOpen?: boolean; alwaysShowActions?: boolean }>
  CapacityMeter: DefineComponent<{ label: string; percent: number; description: string }>
  VirtualModelGrid: new <T extends { id: string }>() => {
    $props: {
      items: readonly T[]
      scrollElement?: HTMLElement
      minCardWidth?: number
      /** Card height divided by width, excluding its border. */
      aspectRatio?: number
      compact?: boolean
      compactRowHeight?: number
      label?: string
      active: boolean
      loadingMore: boolean
      hasMore: boolean
      pageError: string
      onLoadMore?: () => void
    }
    $slots: { default(props: { item: T }): VNode[] }
  }
  VirtualGrid: PluginHostModule['VirtualModelGrid']
  LoadingSpinner: DefineComponent<{
    size?: 'sm' | 'md' | 'lg' | 'xl'
    color?: string
    label?: string
  }>
  Skeleton: DefineComponent<{
    width?: string
    height?: string
    rounded?: 'none' | 'sm' | 'md' | 'lg' | 'full'
    shimmer?: boolean
  }>
  Checkbox: DefineComponent<{
    modelValue?: unknown
    value?: unknown
    binary?: boolean
    indeterminate?: boolean
    inputId?: string
    disabled?: boolean
    'onUpdate:modelValue'?: (value: unknown) => void
  }>
  InputNumber: DefineComponent<{
    modelValue?: number | null
    inputId?: string
    min?: number
    max?: number
    step?: number
    maxFractionDigits?: number
    minFractionDigits?: number
    useGrouping?: boolean
    invalid?: boolean
    pt?: Record<string, unknown>
    showButtons?: boolean
    placeholder?: string
    disabled?: boolean
    size?: 'small' | 'large'
    'onUpdate:modelValue'?: (value: number | null) => void
  }>
  ProgressBar: DefineComponent<{
    value?: number
    showValue?: boolean
    mode?: 'determinate' | 'indeterminate'
  }>
  Button: DefineComponent<{
    label?: string
    icon?: string
    iconPos?: 'left' | 'right' | 'top' | 'bottom'
    badge?: string
    badgeSeverity?: string
    unstyled?: boolean
    disabled?: boolean
    loading?: boolean
    severity?: string
    size?: 'small' | 'large'
    text?: boolean
    rounded?: boolean
    outlined?: boolean
    title?: string
    type?: string
    onClick?: (e: MouseEvent) => void
  }>
  Select: DefineComponent<{
    modelValue?: unknown
    inputId?: string
    filter?: boolean
    invalid?: boolean
    size?: 'small' | 'large'
    options?: readonly unknown[]
    optionLabel?: string
    optionValue?: string
    disabled?: boolean
    placeholder?: string
    'onUpdate:modelValue'?: (v: unknown) => void
  }>
  ToggleSwitch: DefineComponent<{
    modelValue?: boolean
    inputId?: string
    disabled?: boolean
    'onUpdate:modelValue'?: (value: boolean) => void
  }>
  SkeletonCard: DefineComponent<{
    lines?: number
    showAvatar?: boolean
    showTitle?: boolean
    cover?: boolean
    decorative?: boolean
  }>
  Drawer: DefineComponent<{
    visible?: boolean
    position?: 'left' | 'right' | 'top' | 'bottom' | 'full'
    header?: string
    modal?: boolean
    'onUpdate:visible'?: (v: boolean) => void
  }>
  Dialog: DefineComponent<{
    visible?: boolean
    header?: string
    modal?: boolean
    maximizable?: boolean
    'onUpdate:visible'?: (v: boolean) => void
  }>
  InputText: DefineComponent<{
    id?: string
    type?: string
    invalid?: boolean
    modelValue?: string | null
    size?: 'small' | 'large'
    placeholder?: string
    disabled?: boolean
    'onUpdate:modelValue'?: (v: string | undefined) => void
  }>
  Textarea: DefineComponent<{
    id?: string
    invalid?: boolean
    placeholder?: string
    disabled?: boolean
    modelValue?: string | null
    rows?: number
    autoResize?: boolean
    'onUpdate:modelValue'?: (v: string | undefined) => void
  }>
  SearchInput: DefineComponent<
    {
      modelValue: string
      size?: 'xs' | 'sm' | 'lg'
      placeholder?: string
      ariaLabel?: string
      width?: string
      disabled?: boolean
      'onUpdate:modelValue'?: (value: string) => void
      onClear?: () => void
      onSubmit?: (value: string) => void
    },
    { focus(): void }
  >
  CopyButton: DefineComponent<{
    label: string
    text?: string | (() => string)
    showLabel?: boolean
    disabled?: boolean
  }>
  InfoTooltip: DefineComponent<{ label: string; text: string; descriptionId?: string }>
  ConfirmDialog: DefineComponent<{
    visible: boolean
    title?: string
    message: string
    confirmText?: string
    cancelText?: string
    countdown?: number
    loading?: boolean
    type?: 'info' | 'warning' | 'danger'
    'onUpdate:visible'?: (v: boolean) => void
    onConfirm?: () => void
    onCancel?: () => void
  }>
  SettingsSection: DefineComponent<{
    title: string
    icon?: string
    collapsible?: boolean
    collapsed?: boolean
    count?: number
    help?: string
  }>
  EmptyState: DefineComponent<{ icon: string; title: string; description?: string }>
  PageHeader: DefineComponent<{ title: string; level?: 1 | 2 | 3 | 4 | 5 | 6; help?: string }>
  KanoIcon: DefineComponent<{ name: string; size?: 'xs' | 'sm' | 'md' | 'lg'; label?: string }>
  SegmentedControl: DefineComponent<{
    modelValue: string
    options: readonly { value: string; label: string; disabled?: boolean; icon?: string }[]
    label: string
    size?: 'xs' | 'sm'
    variant?: 'segmented' | 'inline'
    disabled?: boolean
    'onUpdate:modelValue'?: (v: string) => void
  }>
}

const host = (globalThis as typeof globalThis & { __kanoPluginHost: PluginHostModule })
  .__kanoPluginHost
export const {
  PageShell,
  FilterBar,
  InspectorDrawer,
  FormField,
  KanoBadge,
  FilterChip,
  Disclosure,
  ActionMenu,
  ContextMenu,
  SplitButton,
  BreadcrumbBar,
  DataList,
  DataRow,
  CapacityMeter,
  VirtualModelGrid,
  VirtualGrid,
  LoadingSpinner,
  Skeleton,
  Checkbox,
  InputNumber,
  ProgressBar,
  Button,
  Select,
  ToggleSwitch,
  SkeletonCard,
  Drawer,
  Dialog,
  InputText,
  SearchInput,
  Textarea,
  CopyButton,
  InfoTooltip,
  ConfirmDialog,
  SettingsSection,
  EmptyState,
  PageHeader,
  KanoIcon,
  SegmentedControl,
  resolvePath,
  isWindowsPlatform,
  selectLaunchCapability,
  getRuntimePackageVersion,
  getPythonProbeDetails,
  createLaunchCheck,
  buildLocalWebviewUrl,
  parseShellArgs
} = host
