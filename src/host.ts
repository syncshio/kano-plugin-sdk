import { defineComponent, h, ref, type DefineComponent, type VNode } from 'vue'
import type { LaunchHelpers } from './api/launch-tools'
import { pureLaunchHelpers } from './helpers/launch-pure'
import { HOST_COMPONENT_NAMES } from './host-names'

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

export interface VirtualGridLayoutMetrics {
  columns: number
  rowHeight: number
  cardWidth: number
  gap: number
  scrollMargin: number
  totalHeight: number
  hostWidth: number
  rowCount: number
  itemCount: number
}

export interface VirtualGridContentRect {
  left: number
  top: number
  right: number
  bottom: number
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
    scrollToIndex(index: number, align?: 'auto' | 'center' | 'start' | 'end'): void
    getLayoutMetrics(): VirtualGridLayoutMetrics
    getIndicesInRect(rect: VirtualGridContentRect): number[]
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

function readGlobalHost(): Partial<PluginHostModule> | undefined {
  return (globalThis as typeof globalThis & { __kanoPluginHost?: Partial<PluginHostModule> })
    .__kanoPluginHost
}

function lazyHostComponent<K extends (typeof HOST_COMPONENT_NAMES)[number]>(
  name: K
): PluginHostModule[K] {
  return defineComponent({
    name: `KanoHost${name}`,
    inheritAttrs: false,
    setup(_props, { attrs, slots, expose }) {
      const innerRef = ref<{ focus?: () => void } | null>(null)
      expose({
        focus() {
          innerRef.value?.focus?.()
        }
      })
      return () => {
        const target = readGlobalHost()?.[name]
        if (!target) {
          throw new Error(
            `Kano 宿主组件 "${name}" 尚未初始化：在单元测试中请从 "@syncshio/kano-plugin-sdk/testing" 调用 setupPluginTestHost()，在构建时请保持 "@syncshio/kano-plugin-sdk/host" 为 external（推荐使用 kanoPlugin() Vite 插件）。`
          )
        }
        return h(target as unknown as DefineComponent, { ...attrs, ref: innerRef }, slots)
      }
    }
  }) as unknown as PluginHostModule[K]
}

function resolveHostComponent<K extends (typeof HOST_COMPONENT_NAMES)[number]>(
  name: K
): PluginHostModule[K] {
  return (readGlobalHost()?.[name] ?? lazyHostComponent(name)) as PluginHostModule[K]
}

function resolveHostHelper<K extends keyof LaunchHelpers>(name: K): LaunchHelpers[K] {
  const existing = readGlobalHost()?.[name]
  if (existing) return existing as LaunchHelpers[K]
  return ((...args: Parameters<LaunchHelpers[K]>) => {
    const fn = (readGlobalHost()?.[name] ?? pureLaunchHelpers[name]) as (
      ...a: Parameters<LaunchHelpers[K]>
    ) => ReturnType<LaunchHelpers[K]>
    return fn(...args)
  }) as LaunchHelpers[K]
}

export const PageShell = resolveHostComponent('PageShell')
export const FilterBar = resolveHostComponent('FilterBar')
export const InspectorDrawer = resolveHostComponent('InspectorDrawer')
export const FormField = resolveHostComponent('FormField')
export const KanoBadge = resolveHostComponent('KanoBadge')
export const FilterChip = resolveHostComponent('FilterChip')
export const Disclosure = resolveHostComponent('Disclosure')
export const ActionMenu = resolveHostComponent('ActionMenu')
export const ContextMenu = resolveHostComponent('ContextMenu')
export const SplitButton = resolveHostComponent('SplitButton')
export const BreadcrumbBar = resolveHostComponent('BreadcrumbBar')
export const DataList = resolveHostComponent('DataList')
export const DataRow = resolveHostComponent('DataRow')
export const CapacityMeter = resolveHostComponent('CapacityMeter')
export const VirtualModelGrid = resolveHostComponent('VirtualModelGrid')
export const VirtualGrid = resolveHostComponent('VirtualGrid')
export const LoadingSpinner = resolveHostComponent('LoadingSpinner')
export const Skeleton = resolveHostComponent('Skeleton')
export const Checkbox = resolveHostComponent('Checkbox')
export const InputNumber = resolveHostComponent('InputNumber')
export const ProgressBar = resolveHostComponent('ProgressBar')
export const Button = resolveHostComponent('Button')
export const Select = resolveHostComponent('Select')
export const ToggleSwitch = resolveHostComponent('ToggleSwitch')
export const SkeletonCard = resolveHostComponent('SkeletonCard')
export const Drawer = resolveHostComponent('Drawer')
export const Dialog = resolveHostComponent('Dialog')
export const InputText = resolveHostComponent('InputText')
export const SearchInput = resolveHostComponent('SearchInput')
export const Textarea = resolveHostComponent('Textarea')
export const CopyButton = resolveHostComponent('CopyButton')
export const InfoTooltip = resolveHostComponent('InfoTooltip')
export const ConfirmDialog = resolveHostComponent('ConfirmDialog')
export const SettingsSection = resolveHostComponent('SettingsSection')
export const EmptyState = resolveHostComponent('EmptyState')
export const PageHeader = resolveHostComponent('PageHeader')
export const KanoIcon = resolveHostComponent('KanoIcon')
export const SegmentedControl = resolveHostComponent('SegmentedControl')

export const resolvePath = resolveHostHelper('resolvePath')
export const isWindowsPlatform = resolveHostHelper('isWindowsPlatform')
export const selectLaunchCapability = resolveHostHelper('selectLaunchCapability')
export const getRuntimePackageVersion = resolveHostHelper('getRuntimePackageVersion')
export const getPythonProbeDetails = resolveHostHelper('getPythonProbeDetails')
export const createLaunchCheck = resolveHostHelper('createLaunchCheck')
export const buildLocalWebviewUrl = resolveHostHelper('buildLocalWebviewUrl')
export const parseShellArgs = resolveHostHelper('parseShellArgs')
