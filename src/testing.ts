import {
  computed,
  createRenderer,
  defineComponent,
  h,
  nextTick,
  ref,
  type Component,
  type VNode
} from 'vue'
import type {
  AppInstance,
  AppPluginApi,
  GalleryFacetCount,
  LaunchSessionEvent,
  LaunchSessionState,
  PluginApi,
  PluginBoundApp,
  PluginDownload,
  PluginHardwareSnapshot,
  PluginSubscriptionToken,
  defineService
} from './index'

type ServiceToken<T extends object> = ReturnType<typeof defineService<T>>
import { PluginErrorCode } from './helpers/errors'
import { pureLaunchHelpers } from './helpers/launch-pure'
import { HOST_COMPONENT_NAMES } from './host-names'
import type { HostBreadcrumb, HostMenuItem, PluginHostModule } from './host'

export class HostNode extends EventTarget {
  children: HostNode[] = []
  parent: HostNode | null = null
  text = ''
  props: Record<string, unknown> = {}
  style: Record<string, string> = {}

  constructor(readonly tag: string) {
    super()
  }

  get parentElement(): HostNode | null {
    return this.parent
  }

  setAttribute(name: string, value: unknown): void {
    this.props[name] = String(value)
  }

  getAttribute(name: string): string | null {
    return this.props[name] == null ? null : String(this.props[name])
  }

  removeAttribute(name: string): void {
    delete this.props[name]
  }

  override dispatchEvent(event: Event): boolean {
    const ok = super.dispatchEvent(event)
    if (event.type) {
      const propKey = 'on' + event.type[0].toUpperCase() + event.type.slice(1)
      const handler = this.props[propKey]
      if (typeof handler === 'function') {
        ;(handler as (ev: Event) => unknown)(event)
      }
    }
    return ok
  }

  get content(): string {
    return this.text + this.children.map((child) => child.content).join('')
  }

  find(predicate: (node: HostNode) => boolean): HostNode | undefined {
    if (predicate(this)) return this
    for (const child of this.children) {
      const match = child.find(predicate)
      if (match) return match
    }
    return undefined
  }

  findAll(predicate: (node: HostNode) => boolean): HostNode[] {
    const matches: HostNode[] = []
    if (predicate(this)) matches.push(this)
    for (const child of this.children) {
      matches.push(...child.findAll(predicate))
    }
    return matches
  }
}

class HostDocument {
  activeElement: HostNode | null = null
}

export function mockTextInput(node: HostNode): HostNode & {
  getRootNode: () => HostDocument
  focus: () => void
} {
  ;(globalThis as Record<string, unknown>).Document ??= HostDocument
  const owner = new HostDocument()
  return Object.assign(node, {
    getRootNode: () => owner,
    focus: () => {
      owner.activeElement = node
    }
  })
}

function removeHostNode(node: HostNode): void {
  if (node.parent) {
    const idx = node.parent.children.indexOf(node)
    if (idx >= 0) node.parent.children.splice(idx, 1)
  }
  node.parent = null
}

export const renderer = createRenderer<HostNode, HostNode>({
  createElement: (tag) => new HostNode(tag.toLowerCase()),
  createText: (text) => Object.assign(new HostNode('#text'), { text }),
  createComment: () => new HostNode('#comment'),
  setText: (n, text) => {
    n.text = text
  },
  setElementText: (n, text) => {
    n.text = text
  },
  insert(n, parent, anchor) {
    removeHostNode(n)
    const index = anchor ? parent.children.indexOf(anchor) : parent.children.length
    parent.children.splice(index >= 0 ? index : parent.children.length, 0, n)
    n.parent = parent
  },
  remove: removeHostNode,
  parentNode: (n) => n.parent,
  nextSibling: (n) =>
    n.parent ? (n.parent.children[n.parent.children.indexOf(n) + 1] ?? null) : null,
  patchProp: (n, key, _prev, value) => {
    n.props[key] = value
  }
})

const activeUnmounts: Array<() => void> = []

/**
 * Unmount all components mounted through mount() / mountPluginComponent().
 * Call in afterEach() if you want deterministic cleanup between tests.
 */
export function cleanupMountedPluginComponents(): void {
  while (activeUnmounts.length > 0) {
    const fn = activeUnmounts.pop()
    fn?.()
  }
}

export interface MountedPluginComponent {
  root: HostNode
  unmount(): void
}

export function mountPluginComponent(
  component: Component,
  props: Record<string, unknown> = {}
): MountedPluginComponent {
  setupPluginTestHost()
  const root = new HostNode('root')
  const app = renderer.createApp({ render: () => h(component, props) })
  app.mount(root)
  let unmounted = false
  const unmount = () => {
    if (unmounted) return
    unmounted = true
    app.unmount()
  }
  activeUnmounts.push(unmount)
  return { root, unmount }
}

/** Convenience mount helper matching Kano's lightweight host test signature. */
export function mount(component: Component, props: Record<string, unknown> = {}): HostNode {
  return mountPluginComponent(component, props).root
}

export function button(root: HostNode, label: string): HostNode {
  const found = root.find(
    (node) =>
      node.tag === 'button' &&
      (node.content.trim().startsWith(label) || node.props['aria-label'] === label)
  )
  if (!found) throw new Error(`Missing button: ${label}`)
  return found
}

export async function click(node: HostNode): Promise<void> {
  const handle = node.props.onClick as
    ((event: { stopPropagation(): void; preventDefault(): void }) => unknown) | undefined
  if (!handle) throw new Error(`Target <${node.tag}> has no onClick handler`)
  await handle({ stopPropagation() {}, preventDefault() {} })
  await nextTick()
}

function createDefaultStubs(): Omit<PluginHostModule, keyof typeof pureLaunchHelpers> {
  const genericContainer = (tag: string, name: string) =>
    defineComponent({
      name: `Stub${name}`,
      inheritAttrs: false,
      setup(_props, { attrs, slots }) {
        return () => h(tag, { 'data-kano-stub': name, ...attrs }, slots.default?.())
      }
    })

  const stubs: Record<string, unknown> = {}
  for (const name of HOST_COMPONENT_NAMES) {
    stubs[name] = genericContainer('div', name)
  }

  stubs.PageShell = defineComponent({
    name: 'StubPageShell',
    inheritAttrs: false,
    props: {
      title: String,
      subtitle: String,
      help: String,
      maxWidth: String,
      padding: String,
      padded: { type: Boolean, default: true }
    },
    setup(props, { attrs, slots }) {
      return () =>
        h('section', { 'data-kano-stub': 'PageShell', ...attrs }, [
          slots.header?.() ?? (props.title ? h('h1', props.title) : null),
          props.subtitle ? h('p', props.subtitle) : null,
          slots.actions?.(),
          slots.toolbar?.(),
          slots.default?.(),
          slots.footer?.()
        ])
    }
  })

  stubs.DataList = defineComponent({
    name: 'StubDataList',
    inheritAttrs: false,
    setup(_props, { attrs, slots }) {
      return () =>
        h('ul', { role: 'list', 'data-kano-stub': 'DataList', ...attrs }, slots.default?.())
    }
  })

  stubs.DataRow = defineComponent({
    name: 'StubDataRow',
    inheritAttrs: false,
    props: {
      interactive: Boolean,
      selected: Boolean,
      alwaysShowActions: Boolean
    },
    setup(_props, { attrs, slots }) {
      return () =>
        h('li', { 'data-kano-stub': 'DataRow', ...attrs }, [
          slots.leading?.(),
          h('div', slots.default?.()),
          slots.meta?.(),
          slots.actions?.()
        ])
    }
  })

  const barStub = (name: string) =>
    defineComponent({
      name: `Stub${name}`,
      inheritAttrs: false,
      setup(_props, { attrs, slots }) {
        return () =>
          h('div', { 'data-kano-stub': name, ...attrs }, [
            slots.leading?.(),
            slots.start?.(),
            slots.default?.(),
            slots.actions?.(),
            slots.trailing?.(),
            slots.end?.()
          ])
      }
    })
  stubs.Toolbar = barStub('Toolbar')
  stubs.FilterBar = barStub('FilterBar')

  stubs.Button = defineComponent({
    name: 'StubButton',
    inheritAttrs: false,
    props: {
      label: String,
      icon: String,
      disabled: Boolean,
      loading: Boolean,
      severity: String,
      size: String,
      text: Boolean,
      rounded: Boolean,
      outlined: Boolean,
      unstyled: Boolean,
      title: String,
      type: { type: String, default: 'button' }
    },
    setup(props, { attrs, slots }) {
      return () =>
        h(
          'button',
          {
            type: props.type,
            disabled: props.disabled || props.loading,
            title: props.title,
            ...attrs
          },
          slots.default?.() ?? props.label ?? ''
        )
    }
  })

  stubs.CapacityMeter = defineComponent({
    name: 'StubCapacityMeter',
    props: {
      label: { type: String, required: true },
      percent: { type: Number, required: true },
      description: { type: String, default: '' }
    },
    setup(props) {
      return () =>
        h('meter', { 'aria-label': props.label, value: props.percent }, props.description)
    }
  })

  stubs.Checkbox = defineComponent({
    name: 'StubCheckbox',
    inheritAttrs: false,
    props: {
      modelValue: null,
      value: null,
      binary: Boolean,
      indeterminate: Boolean,
      inputId: String,
      disabled: Boolean
    },
    setup(props, { attrs }) {
      return () =>
        h('input', {
          type: 'checkbox',
          id: props.inputId,
          disabled: props.disabled,
          checked: Boolean(props.modelValue),
          ...attrs
        })
    }
  })

  stubs.ToggleSwitch = defineComponent({
    name: 'StubToggleSwitch',
    inheritAttrs: false,
    props: {
      modelValue: Boolean,
      inputId: String,
      disabled: Boolean
    },
    setup(props, { attrs }) {
      return () =>
        h('button', {
          type: 'button',
          role: 'switch',
          id: props.inputId,
          disabled: props.disabled,
          'aria-checked': Boolean(props.modelValue),
          ...attrs,
          onClick: () => {
            if (props.disabled) return
            const update = attrs['onUpdate:modelValue'] as ((val: boolean) => void) | undefined
            update?.(!props.modelValue)
          }
        })
    }
  })

  stubs.InputText = defineComponent({
    name: 'StubInputText',
    inheritAttrs: false,
    props: {
      id: String,
      type: { type: String, default: 'text' },
      modelValue: String,
      placeholder: String,
      disabled: Boolean,
      invalid: Boolean
    },
    setup(props, { attrs }) {
      return () =>
        h('input', {
          id: props.id,
          type: props.type,
          value: props.modelValue ?? '',
          placeholder: props.placeholder,
          disabled: props.disabled,
          'aria-invalid': props.invalid || undefined,
          ...attrs
        })
    }
  })

  stubs.Textarea = defineComponent({
    name: 'StubTextarea',
    inheritAttrs: false,
    props: {
      id: String,
      modelValue: String,
      placeholder: String,
      disabled: Boolean,
      rows: Number,
      invalid: Boolean
    },
    setup(props, { attrs }) {
      return () =>
        h('textarea', {
          id: props.id,
          value: props.modelValue ?? '',
          placeholder: props.placeholder,
          disabled: props.disabled,
          rows: props.rows,
          ...attrs
        })
    }
  })

  stubs.InputNumber = defineComponent({
    name: 'StubInputNumber',
    inheritAttrs: false,
    props: {
      inputId: String,
      modelValue: Number,
      min: Number,
      max: Number,
      step: Number,
      placeholder: String,
      disabled: Boolean
    },
    setup(props, { attrs }) {
      return () =>
        h('input', {
          type: 'number',
          id: props.inputId,
          value: props.modelValue ?? '',
          min: props.min,
          max: props.max,
          step: props.step,
          placeholder: props.placeholder,
          disabled: props.disabled,
          ...attrs
        })
    }
  })

  stubs.SearchInput = defineComponent({
    name: 'StubSearchInput',
    inheritAttrs: false,
    props: {
      modelValue: { type: String, default: '' },
      placeholder: { type: String, default: '搜索...' },
      ariaLabel: String,
      disabled: Boolean,
      size: String,
      width: String
    },
    emits: ['update:modelValue', 'clear', 'submit'],
    setup(props, { attrs, emit, expose }) {
      const inputEl = ref<HostNode | null>(null)
      function focus() {
        ;(inputEl.value as unknown as { focus?: () => void } | null)?.focus?.()
      }
      expose({ focus })
      return () =>
        h('div', { 'data-kano-stub': 'SearchInput' }, [
          h('input', {
            ref: inputEl,
            type: 'text',
            value: props.modelValue,
            placeholder: props.placeholder,
            'aria-label': props.ariaLabel || props.placeholder,
            disabled: props.disabled,
            ...attrs,
            onInput: (ev: Event) => {
              const target = (ev.target ?? inputEl.value) as { value?: string } | null
              emit('update:modelValue', String(target?.value ?? ''))
            }
          }),
          props.modelValue
            ? h(
                'button',
                {
                  type: 'button',
                  title: '清空搜索',
                  'aria-label': '清空搜索',
                  disabled: props.disabled,
                  onClick: () => {
                    emit('update:modelValue', '')
                    emit('clear')
                    focus()
                  }
                },
                ''
              )
            : null
        ])
    }
  })

  stubs.Select = defineComponent({
    name: 'StubSelect',
    inheritAttrs: false,
    props: {
      inputId: String,
      modelValue: null,
      options: Array,
      optionLabel: String,
      optionValue: String,
      placeholder: String,
      disabled: Boolean
    },
    setup(props, { attrs, slots }) {
      return () =>
        h(
          'select',
          {
            id: props.inputId,
            value: props.modelValue,
            disabled: props.disabled,
            ...attrs
          },
          slots.default?.()
        )
    }
  })

  stubs.FormField = defineComponent({
    name: 'StubFormField',
    props: {
      label: { type: String, required: true },
      fieldId: String,
      help: String,
      hint: String,
      error: String,
      layout: String
    },
    setup(props, { slots }) {
      return () => {
        const id = props.fieldId || `field-${props.label}`
        return h('div', { 'data-kano-stub': 'FormField' }, [
          h('label', { for: id }, props.label),
          ...(slots.default?.({
            id,
            describedBy: props.hint || props.error ? `${id}-desc` : undefined,
            invalid: Boolean(props.error)
          }) ?? []),
          props.hint ? h('p', props.hint) : null,
          props.error ? h('p', { role: 'alert' }, props.error) : null
        ])
      }
    }
  })

  const overlayComponent = (name: string, titleProp: 'title' | 'header') =>
    defineComponent({
      name: `Stub${name}`,
      inheritAttrs: false,
      props: {
        visible: { type: Boolean, default: true },
        title: String,
        header: String,
        subtitle: String
      },
      setup(props, { attrs, slots }) {
        return () =>
          props.visible
            ? h(
                'section',
                {
                  role: 'dialog',
                  'aria-label': props[titleProp] || props.title || props.header,
                  ...attrs
                },
                [
                  props[titleProp] ? h('h2', props[titleProp]) : null,
                  slots.header?.(),
                  slots.default?.(),
                  slots.actions?.(),
                  slots.footer?.()
                ]
              )
            : null
      }
    })

  stubs.Dialog = overlayComponent('Dialog', 'header')
  stubs.Drawer = overlayComponent('Drawer', 'header')
  stubs.InspectorDrawer = overlayComponent('InspectorDrawer', 'title')

  stubs.ConfirmDialog = defineComponent({
    name: 'StubConfirmDialog',
    inheritAttrs: false,
    props: {
      visible: Boolean,
      title: String,
      message: { type: String, default: '' },
      confirmText: { type: String, default: '确认' },
      cancelText: { type: String, default: '取消' },
      loading: Boolean,
      type: String
    },
    setup(props, { attrs, slots }) {
      return () =>
        props.visible
          ? h('section', { role: 'dialog', 'aria-label': props.title, ...attrs }, [
              props.title ? h('h2', props.title) : null,
              h('p', props.message),
              slots.default?.(),
              h(
                'button',
                {
                  type: 'button',
                  onClick: () => {
                    ;(attrs.onCancel as (() => void) | undefined)?.()
                    ;(attrs['onUpdate:visible'] as ((v: boolean) => void) | undefined)?.(false)
                  }
                },
                props.cancelText
              ),
              h(
                'button',
                {
                  type: 'button',
                  disabled: props.loading,
                  onClick: () => (attrs.onConfirm as (() => void) | undefined)?.()
                },
                props.confirmText
              )
            ])
          : null
    }
  })

  stubs.Disclosure = defineComponent({
    name: 'StubDisclosure',
    props: {
      title: { type: String, required: true },
      badge: [String, Number],
      defaultOpen: { type: Boolean, default: false },
      open: { type: Boolean, default: undefined },
      variant: String
    },
    emits: ['update:open'],
    setup(props, { emit, slots }) {
      const localOpen = ref(props.defaultOpen)
      const expanded = computed(() => props.open ?? localOpen.value)
      return () =>
        h('div', { 'data-kano-stub': 'Disclosure' }, [
          h(
            'button',
            {
              type: 'button',
              'aria-expanded': expanded.value,
              onClick: () => {
                localOpen.value = !expanded.value
                emit('update:open', localOpen.value)
              }
            },
            [props.title, props.badge !== undefined ? h('span', String(props.badge)) : null]
          ),
          h('div', { inert: !expanded.value }, slots.default?.())
        ])
    }
  })

  stubs.PageHeader = defineComponent({
    name: 'StubPageHeader',
    props: {
      title: { type: String, required: true },
      level: { type: Number, default: 1 },
      help: String
    },
    setup(props, { slots }) {
      return () =>
        h('header', [h(`h${props.level}`, props.title), slots.actions?.(), slots.default?.()])
    }
  })

  stubs.EmptyState = defineComponent({
    name: 'StubEmptyState',
    props: {
      icon: String,
      title: { type: String, required: true },
      description: String
    },
    setup(props, { slots }) {
      return () =>
        h('div', { 'data-kano-stub': 'EmptyState' }, [
          h('div', { role: 'status' }, [
            h('p', props.title),
            props.description ? h('p', props.description) : null
          ]),
          slots.default?.()
        ])
    }
  })

  stubs.KanoBadge = defineComponent({
    name: 'StubKanoBadge',
    props: { label: { type: String, required: true }, tone: String, icon: String },
    setup(props) {
      return () => h('span', { 'data-tone': props.tone }, props.label)
    }
  })

  stubs.FilterChip = defineComponent({
    name: 'StubFilterChip',
    inheritAttrs: false,
    props: {
      active: Boolean,
      label: { type: String, required: true },
      count: Number,
      disabled: Boolean
    },
    setup(props, { attrs }) {
      return () =>
        h(
          'button',
          {
            type: 'button',
            'aria-pressed': Boolean(props.active),
            disabled: props.disabled,
            ...attrs
          },
          props.count == null ? props.label : `${props.label} (${props.count})`
        )
    }
  })

  stubs.SegmentedControl = defineComponent({
    name: 'StubSegmentedControl',
    inheritAttrs: false,
    props: {
      modelValue: { type: String, required: true },
      options: { type: Array, required: true },
      label: { type: String, required: true },
      size: { type: String, default: 'sm' },
      variant: { type: String, default: 'segmented' },
      disabled: Boolean
    },
    setup(props, { attrs }) {
      return () =>
        h(
          'div',
          {
            role: 'group',
            'aria-label': props.label,
            'data-size': props.size,
            'data-variant': props.variant,
            ...attrs
          },
          (props.options as Array<{ value: string; label: string; disabled?: boolean }>).map(
            (opt) =>
              h(
                'button',
                {
                  type: 'button',
                  role: 'radio',
                  'aria-checked': props.modelValue === opt.value,
                  disabled: props.disabled || opt.disabled,
                  onClick: () =>
                    (attrs['onUpdate:modelValue'] as ((v: string) => void) | undefined)?.(opt.value)
                },
                opt.label
              )
          )
        )
    }
  })

  stubs.CopyButton = defineComponent({
    name: 'StubCopyButton',
    inheritAttrs: false,
    props: {
      label: { type: String, required: true },
      text: [String, Function],
      showLabel: Boolean,
      disabled: Boolean
    },
    setup(props, { attrs }) {
      return () =>
        h(
          'button',
          {
            type: 'button',
            'aria-label': props.label,
            disabled: props.disabled,
            ...attrs,
            onClick: async (event: unknown) => {
              if (props.disabled) return
              const content =
                typeof props.text === 'function' ? props.text() : String(props.text ?? '')
              await (
                globalThis as { navigator?: { clipboard?: { writeText?: (t: string) => unknown } } }
              ).navigator?.clipboard?.writeText?.(content)
              await (attrs.onClick as ((ev: unknown) => unknown) | undefined)?.(event)
            }
          },
          props.showLabel ? props.label : ''
        )
    }
  })

  stubs.ActionMenu = defineComponent({
    name: 'StubActionMenu',
    inheritAttrs: false,
    props: { items: { type: Array, default: () => [] }, label: String, disabled: Boolean },
    setup(props, { attrs }) {
      return () =>
        h(
          'div',
          { 'data-kano-stub': 'ActionMenu', 'aria-label': props.label },
          (props.items as HostMenuItem[]).map((item) =>
            h(
              'button',
              {
                type: 'button',
                disabled: props.disabled || item.disabled,
                onClick: () => (attrs.onSelect as ((i: HostMenuItem) => void) | undefined)?.(item)
              },
              item.label
            )
          )
        )
    }
  })

  stubs.SplitButton = defineComponent({
    name: 'StubSplitButton',
    inheritAttrs: false,
    props: {
      label: { type: String, required: true },
      items: { type: Array, default: () => [] },
      disabled: Boolean,
      primaryDisabled: Boolean
    },
    setup(props, { attrs }) {
      return () =>
        h('div', { 'data-kano-stub': 'SplitButton' }, [
          h(
            'button',
            {
              type: 'button',
              disabled: props.disabled || props.primaryDisabled,
              onClick: attrs.onClick
            },
            props.label
          ),
          ...(props.items as HostMenuItem[]).map((item) =>
            h(
              'button',
              {
                type: 'button',
                disabled: props.disabled || item.disabled,
                onClick: () => (attrs.onSelect as ((i: HostMenuItem) => void) | undefined)?.(item)
              },
              item.label
            )
          )
        ])
    }
  })

  stubs.BreadcrumbBar = defineComponent({
    name: 'StubBreadcrumbBar',
    inheritAttrs: false,
    props: { items: { type: Array, default: () => [] }, label: String, disabled: Boolean },
    setup(props, { attrs }) {
      return () =>
        h(
          'nav',
          { 'aria-label': props.label || '路径导航' },
          (props.items as HostBreadcrumb[]).map((item) =>
            h(
              'button',
              {
                type: 'button',
                disabled: props.disabled,
                onClick: () =>
                  (attrs.onNavigate as ((i: HostBreadcrumb) => void) | undefined)?.(item)
              },
              item.label
            )
          )
        )
    }
  })

  const virtualGridStub = defineComponent({
    name: 'StubVirtualGrid',
    inheritAttrs: false,
    props: {
      items: { type: Array, default: () => [] },
      minCardWidth: { type: Number, default: 220 },
      aspectRatio: { type: Number, default: 5 / 4 },
      label: { type: String, default: '列表' },
      active: { type: Boolean, default: true },
      compact: Boolean,
      loadingMore: Boolean,
      hasMore: Boolean,
      pageError: String
    },
    setup(props, { attrs, expose, slots }) {
      const getLayoutMetrics = () => {
        const list = props.items as Array<{ id: string }>
        const cols = props.compact ? 1 : 4
        const gap = props.compact ? 8 : 12
        const cardWidth = props.minCardWidth || 220
        const rowHeight = props.compact ? 112 : (cardWidth - 2) * (props.aspectRatio || 1.25) + 2
        const rowCount = Math.ceil(list.length / cols)
        return {
          columns: cols,
          rowHeight,
          cardWidth,
          gap,
          scrollMargin: 0,
          totalHeight: Math.max(0, rowCount * (rowHeight + gap) - gap),
          hostWidth: cols * cardWidth + Math.max(0, cols - 1) * gap,
          rowCount,
          itemCount: list.length
        }
      }
      const getIndicesInRect = (rect: {
        left: number
        top: number
        right: number
        bottom: number
      }) => {
        const m = getLayoutMetrics()
        if (!m.itemCount) return []
        const x0 = Math.min(rect.left, rect.right)
        const x1 = Math.max(rect.left, rect.right)
        const y0 = Math.min(rect.top, rect.bottom)
        const y1 = Math.max(rect.top, rect.bottom)
        const rowPitch = m.rowHeight + m.gap
        const colPitch = m.cardWidth + m.gap
        const startRow = Math.max(0, Math.floor(y0 / rowPitch))
        const endRow = Math.min(m.rowCount - 1, Math.floor(y1 / rowPitch))
        const startCol = Math.max(0, Math.floor(x0 / colPitch))
        const endCol = Math.min(m.columns - 1, Math.floor(x1 / colPitch))
        const out: number[] = []
        for (let r = startRow; r <= endRow; r++) {
          const top = r * rowPitch
          if (top + m.rowHeight < y0 || top > y1) continue
          for (let c = startCol; c <= endCol; c++) {
            const idx = r * m.columns + c
            if (idx >= m.itemCount) break
            const left = c * colPitch
            if (left + m.cardWidth < x0 || left > x1) continue
            out.push(idx)
          }
        }
        return out
      }
      expose({ scrollToIndex() {}, getLayoutMetrics, getIndicesInRect })
      return () => {
        const list = props.items as Array<{ id: string }>
        const rendered = list.slice(0, Math.min(list.length, 40))
        return h(
          'div',
          {
            role: 'list',
            'data-kano-stub': 'VirtualGrid',
            'aria-label': (attrs['aria-label'] as string | undefined) || props.label,
            ...attrs
          },
          [
            ...rendered.map((item, idx) =>
              h(
                'div',
                {
                  key: item.id ?? idx,
                  role: 'listitem',
                  'data-virtual-index': idx,
                  'aria-posinset': idx + 1,
                  'aria-setsize': props.hasMore ? -1 : list.length
                },
                (slots.default?.({ item }) as VNode[] | undefined) ?? []
              )
            ),
            props.pageError ? h('p', { role: 'alert' }, props.pageError) : null,
            props.hasMore
              ? h('button', { type: 'button', onClick: attrs.onLoadMore }, '加载更多')
              : null
          ]
        )
      }
    }
  })
  stubs.VirtualModelGrid = virtualGridStub
  stubs.VirtualGrid = virtualGridStub

  stubs.KanoIcon = defineComponent({
    name: 'StubKanoIcon',
    props: { name: String, size: String, label: String },
    setup(props) {
      return () =>
        props.label
          ? h('span', { role: 'img', 'aria-label': props.label, 'data-icon': props.name })
          : null
    }
  })

  stubs.SettingsSection = defineComponent({
    name: 'StubSettingsSection',
    props: {
      title: { type: String, required: true },
      collapsible: Boolean,
      collapsed: Boolean,
      count: Number,
      help: String
    },
    setup(props, { slots }) {
      return () =>
        h('section', { 'aria-label': props.title }, [
          h('h2', props.title),
          slots.actions?.(),
          props.collapsed ? null : slots.default?.()
        ])
    }
  })

  stubs.InfoTooltip = defineComponent({
    name: 'StubInfoTooltip',
    props: {
      label: { type: String, required: true },
      text: { type: String, required: true },
      descriptionId: String
    },
    setup(props) {
      return () => h('span', { id: props.descriptionId, 'aria-label': props.label }, props.text)
    }
  })

  return stubs as unknown as Omit<PluginHostModule, keyof typeof pureLaunchHelpers>
}

export function createTestHostModule(overrides?: Partial<PluginHostModule>): PluginHostModule {
  return {
    ...createDefaultStubs(),
    ...pureLaunchHelpers,
    ...overrides
  }
}

/**
 * Populate globalThis.__kanoPluginHost with clean semantic Vue stubs and pure launch helpers.
 * Safe to call multiple times or in beforeEach().
 */
export function setupPluginTestHost(overrides?: Partial<PluginHostModule>): PluginHostModule {
  const hostModule = createTestHostModule(overrides)
  const runtimeModules = { vue: {}, host: hostModule }
  Object.assign(globalThis, {
    __kanoPluginHost: hostModule,
    __kanoPluginRuntimeModules: runtimeModules
  })
  return hostModule
}

let nextTokenSeq = 1
function makeToken(onDispose?: () => void): PluginSubscriptionToken {
  const id = `mock-sub-${nextTokenSeq++}`
  let disposed = false
  return {
    id,
    dispose() {
      if (disposed) return
      disposed = true
      onDispose?.()
    }
  }
}

export interface MockPluginApiOptions {
  pluginId?: string
  pluginVersion?: string
  kanoVersion?: string
  isRemote?: boolean
  initialSettings?: Record<string, unknown>
  initialStorage?: Record<string, unknown>
  hardwareSnapshot?: PluginHardwareSnapshot | null
  downloads?: PluginDownload[]
  apps?: AppInstance[]
  overrides?: Partial<PluginApi>
}

export interface MockPluginApiHandle {
  api: PluginApi
  disposables: Array<() => void | Promise<void>>
  logs: Array<{ level: 'debug' | 'info' | 'warn' | 'error'; message: string; args: unknown[] }>
  toasts: Array<{ level: string; title: string; message?: string }>
  settingsData: Record<string, unknown>
  storageData: Map<string, unknown>
  emitHardware(snapshot: PluginHardwareSnapshot | null): void
  emitSettings(values: Record<string, unknown>): void
  disposeAll(): Promise<void>
}

export function createMockPluginApi(options: MockPluginApiOptions = {}): MockPluginApiHandle {
  const pluginId = options.pluginId ?? 'test-plugin'
  const pluginVersion = options.pluginVersion ?? '1.0.0'
  const kanoVersion = options.kanoVersion ?? '1.0.4'
  const settingsData: Record<string, unknown> = { ...(options.initialSettings ?? {}) }
  const storageData = new Map<string, unknown>(Object.entries(options.initialStorage ?? {}))
  const settingsListeners = new Set<(snapshot: Record<string, unknown>) => void>()
  const hardwareListeners = new Set<(snapshot: PluginHardwareSnapshot | null) => void>()
  const downloadListeners = new Set<(items: readonly PluginDownload[]) => void>()
  const eventBus = new Map<string, Set<(payload: unknown) => void>>()
  const servicesMap = new Map<string, unknown[]>()
  const serviceWatchers = new Map<string, Set<(list: unknown[]) => void>>()
  const disposables: Array<() => void | Promise<void>> = []
  const logs: MockPluginApiHandle['logs'] = []
  const toasts: MockPluginApiHandle['toasts'] = []
  let currentHardware = options.hardwareSnapshot ?? null
  const currentDownloads = [...(options.downloads ?? [])]
  const ownedApps = [...(options.apps ?? [])]

  function createStorageScope(prefix: string): PluginApi['storage'] {
    const keyOf = (k: string) => (prefix ? `${prefix}:${k}` : k)
    return {
      async get<T = unknown>(key: string): Promise<T | null> {
        return storageData.has(keyOf(key)) ? (storageData.get(keyOf(key)) as T) : null
      },
      async set<T = unknown>(key: string, value: T): Promise<void> {
        storageData.set(keyOf(key), value)
      },
      async delete(key: string): Promise<void> {
        storageData.delete(keyOf(key))
      },
      namespace(scopeId: string) {
        return createStorageScope(prefix ? `${prefix}:${scopeId}` : scopeId)
      }
    }
  }

  const defaultSessionState: LaunchSessionState = {
    phase: 'idle',
    status: 'stopped',
    runId: '0',
    submitted: false,
    needsRestart: false,
    logs: []
  }

  const notConfigured = (name: string) => async (): Promise<never> => {
    const err = Object.assign(new Error(`Mock API 方法未配置: ${name}`), {
      code: PluginErrorCode.METHOD_NOT_FOUND
    })
    throw err
  }

  const emptyFacets: GalleryFacetCount[] = []

  const api: PluginApi = {
    meta: {
      isRemoteServer: () => Boolean(options.isRemote),
      getPluginId: () => pluginId,
      getPluginVersion: () => pluginVersion,
      getKanoVersion: () => kanoVersion
    },
    logger: {
      debug: (message, ...args) => logs.push({ level: 'debug', message, args }),
      info: (message, ...args) => logs.push({ level: 'info', message, args }),
      warn: (message, ...args) => logs.push({ level: 'warn', message, args }),
      error: (message, ...args) => logs.push({ level: 'error', message, args })
    },
    onDispose(dispose) {
      disposables.push(dispose)
      return makeToken(() => {
        const idx = disposables.indexOf(dispose)
        if (idx >= 0) disposables.splice(idx, 1)
      })
    },
    contribute: {
      tab: () => makeToken(),
      page: () => makeToken(),
      slot: () => makeToken(),
      command: () => makeToken(),
      action: () => makeToken(),
      launchParticipant: () => makeToken(),
      drop: () => makeToken(),
      recipe: () => makeToken()
    },
    apps: {
      list: (() => ownedApps) as PluginApi['apps']['list'],
      getParams: (appId) => ownedApps.find((a) => a.id === appId)?.params ?? {},
      async setParam(appId, key, value) {
        const app = ownedApps.find((a) => a.id === appId)
        if (app) app.params[key] = value
      },
      getRuntime: () => ({ ...defaultSessionState }),
      start: async () => undefined,
      stop: async () => undefined,
      restart: async () => undefined,
      openTab: async () => undefined,
      executeWebviewScript: async () => undefined as never
    },
    launch: {
      ...pureLaunchHelpers,
      compileLaunchProvider: notConfigured('launch.compileLaunchProvider'),
      runRuntimeProbe: async () => undefined,
      checkDuplicateExtensions: async () => [],
      checkVCRuntime: async () => [],
      checkHttpPort: async () => [],
      checkPaths: async () => []
    },
    settings: {
      async get<T = unknown>(key: string): Promise<T> {
        return settingsData[key] as T
      },
      async getAll(): Promise<Record<string, unknown>> {
        return { ...settingsData }
      },
      async set(key: string, value: unknown): Promise<void> {
        settingsData[key] = value
        const snapshot = { ...settingsData }
        settingsListeners.forEach((fn) => fn(snapshot))
      },
      onChange(handler) {
        settingsListeners.add(handler)
        return makeToken(() => settingsListeners.delete(handler))
      }
    },
    storage: createStorageScope(''),
    system: {
      getSnapshot: () => currentHardware,
      observeHardware(listener) {
        hardwareListeners.add(listener)
        listener(currentHardware)
        return makeToken(() => hardwareListeners.delete(listener))
      },
      refresh: async () => undefined
    },
    fs: {
      mediaFileUrl: (path) => `kano-media://${path}`,
      readPngMetadata: async () => ({}),
      downloadToLocal: async () => null,
      trash: async () => undefined,
      createFile: async () => undefined,
      readTextFile: async () => ({ content: '', version: '1' }),
      saveTextFile: async (_p, content) => ({ content, version: '2' }),
      listDir: async () => [],
      exists: async () => false,
      isDir: async () => false,
      stat: async () => ({ size: 0, is_dir: false, mod_time: new Date(0).toISOString() }),
      removeOldBinary: async () => undefined,
      removeDir: async () => undefined,
      removeFile: async () => undefined,
      rename: async () => undefined,
      mkdir: async () => undefined,
      readFile: async () => '',
      writeFile: async () => undefined,
      fileContains: async () => false
    },
    git: {
      clone: async (_url, path) => ({ path, commit: { hash: '0000000' } }),
      checkout: async () => ({ hash: '0000000' }),
      getRepoInfo: async () => ({ current_branch: 'main', current_commit: null, remote_url: '' }),
      batchGetRepoBasicInfo: async () => [],
      fetch: async () => ({ success: true }),
      pull: async () => ({ hash: '0000000' }),
      checkUpdates: async () => ({
        has_updates: false,
        local_commit: '0000000',
        remote_commit: '0000000',
        behind: 0
      })
    },
    python: {
      probe: async (_py, probe) => ({ probe, success: true, duration_ms: 1 }),
      freeze: async () => '',
      syncFrozen: async () => undefined,
      listPackages: async () => [],
      getAppEnvironment: async () => null,
      getExecutionPlatform: async () => ({ os: 'linux', arch: 'amd64', uvPath: 'uv' }),
      getRuntimeFacts: async (pythonPath) => ({
        environment: {
          path: pythonPath,
          version: '3.13.5',
          major: 3,
          minor: 13,
          patch: 5,
          is_64bit: true,
          is_venv: true
        },
        packages: []
      }),
      installWithArgs: async () => undefined,
      uninstallPackage: async () => undefined
    },
    http: {
      get: async () => ({ status_code: 200, headers: {}, body: '' }),
      postJson: async () => ({ status_code: 200, headers: {}, body: '{}' }),
      postForm: async () => ({ status_code: 200, headers: {}, body: '{}' }),
      getJson: async <T = unknown>() => ({}) as T,
      stream: async () => undefined,
      websocket: async () => undefined
    },
    gallery: {
      scan: async () => ({
        total: 0,
        added: 0,
        updated: 0,
        removed: 0,
        duration_ms: 0,
        indexed_at: new Date(0).toISOString()
      }),
      query: async () => ({ items: [], total: 0, has_more: false, folders: [] }),
      tree: async () => [],
      facets: async () => ({
        total: 0,
        favorite_count: 0,
        workflow_count: 0,
        sources: emptyFacets,
        models: emptyFacets,
        loras: emptyFacets,
        samplers: emptyFacets,
        tags: []
      }),
      getDetail: notConfigured('gallery.getDetail'),
      setFavorite: async () => ({ ok: true }),
      setNote: async () => ({ ok: true }),
      listTags: async () => [],
      createTag: async (name, color = 'neutral') => ({ id: 1, name, color, count: 0 }),
      updateTag: async (id, name, color = 'neutral') => ({ id, name, color, count: 0 }),
      deleteTag: async () => ({ ok: true }),
      tagFiles: async () => ({ ok: true }),
      renameFile: async (path) => ({ path }),
      moveFiles: async () => ({ moved: [], failed: [] }),
      trashFiles: async (paths) => ({ succeeded: [...paths], failed: [] })
    },
    extensions: {
      toggle: async () => undefined,
      defaultScan: async () => [],
      defaultToggle: async (_ctx, _cfg, extensionId, enabled) => ({
        success: true,
        extensionId,
        enabled
      }),
      installBatch: async () => ({ installed: [], failures: [] })
    },
    models: {
      list: async () => [],
      openMarket: async () => undefined
    },
    downloads: {
      enqueue: async () => `dl-${nextTokenSeq++}`,
      list: () => currentDownloads,
      observe(onChange) {
        downloadListeners.add(onChange)
        onChange(currentDownloads)
        return makeToken(() => downloadListeners.delete(onChange))
      }
    },
    ui: {
      openDirectory: async () => null,
      openFile: async () => null,
      openPage: async () => undefined,
      openServerManager: async () => undefined,
      confirm: async () => true,
      notifyDesktop: () => undefined,
      downloadTextFile: () => undefined,
      previewRecipe: async () => undefined,
      toast: {
        info(title, message) {
          toasts.push({ level: 'info', title, message })
          return `toast-${toasts.length}`
        },
        success(title, message) {
          toasts.push({ level: 'success', title, message })
          return `toast-${toasts.length}`
        },
        warning(title, message) {
          toasts.push({ level: 'warning', title, message })
          return `toast-${toasts.length}`
        },
        error(title, message) {
          toasts.push({ level: 'error', title, message })
          return `toast-${toasts.length}`
        },
        exception(title, cause, fallback) {
          const message = cause instanceof Error ? cause.message : fallback
          toasts.push({ level: 'error', title, message })
          return `toast-${toasts.length}`
        },
        remove: () => undefined
      }
    },
    shell: {
      openExternal: async () => undefined,
      openFolder: async () => undefined,
      showItemInFolder: () => undefined
    },
    services: {
      provide<T extends object>(service: ServiceToken<T>, impl: T) {
        const list = servicesMap.get(service.id) ?? []
        list.push(impl)
        servicesMap.set(service.id, list)
        serviceWatchers.get(service.id)?.forEach((w) => w([...list]))
        return makeToken(() => {
          const idx = list.indexOf(impl)
          if (idx >= 0) list.splice(idx, 1)
          serviceWatchers.get(service.id)?.forEach((w) => w([...list]))
        })
      },
      consume<T extends object>(service: ServiceToken<T>): T | undefined {
        return servicesMap.get(service.id)?.[0] as T | undefined
      },
      list<T extends object>(service: ServiceToken<T>): readonly T[] {
        return [...((servicesMap.get(service.id) as T[] | undefined) ?? [])]
      },
      watch<T extends object>(
        service: ServiceToken<T>,
        listener: (providers: readonly T[]) => void
      ) {
        const watchers = serviceWatchers.get(service.id) ?? new Set()
        serviceWatchers.set(service.id, watchers)
        const wrapped = (list: unknown[]) => listener(list as readonly T[])
        watchers.add(wrapped)
        wrapped(servicesMap.get(service.id) ?? [])
        return makeToken(() => watchers.delete(wrapped))
      }
    },
    tasks: {
      async run(_opts, runner) {
        const controller = new AbortController()
        return runner({ update() {} }, controller.signal)
      }
    },
    events: {
      emit(event, payload) {
        if (!event.startsWith(`${pluginId}:`) || event.length <= pluginId.length + 1) {
          throw new Error(`事件名称必须以 "${pluginId}:" 为前缀`)
        }
        eventBus.get(event)?.forEach((fn) => fn(payload))
      },
      on(event, handler) {
        const set = eventBus.get(event) ?? new Set()
        eventBus.set(event, set)
        const wrapped = (payload: unknown) => (handler as (p: unknown) => void)(payload)
        set.add(wrapped)
        return makeToken(() => set.delete(wrapped))
      }
    },
    appLifecycle: {
      on: () => makeToken()
    },
    sessions: {
      launch: {
        get: (id) => ({
          id,
          getState: () => ({ ...defaultSessionState }),
          events: {
            on: () => makeToken(),
            snapshot: () => [] as readonly LaunchSessionEvent[]
          }
        })
      }
    },
    rpc: {
      request: notConfigured('rpc.request'),
      subscribe: () => makeToken()
    },
    ...options.overrides
  }

  return {
    api,
    disposables,
    logs,
    toasts,
    settingsData,
    storageData,
    emitHardware(snapshot) {
      currentHardware = snapshot
      hardwareListeners.forEach((fn) => fn(snapshot))
    },
    emitSettings(values) {
      Object.assign(settingsData, values)
      const snap = { ...settingsData }
      settingsListeners.forEach((fn) => fn(snap))
    },
    async disposeAll() {
      for (const fn of disposables.splice(0)) {
        await fn()
      }
    }
  }
}

export function createMockAppPluginApi(
  appInput?: Partial<AppInstance>,
  options: MockPluginApiOptions = {}
): MockPluginApiHandle & { api: AppPluginApi; app: AppInstance } {
  const pluginId = appInput?.pluginId ?? options.pluginId ?? 'test-plugin'
  const app: AppInstance = {
    id: appInput?.id ?? 'app-1',
    name: appInput?.name ?? '测试应用',
    pluginId,
    path: appInput?.path ?? '/mock/app',
    status: appInput?.status ?? 'stopped',
    params: { ...(appInput?.params ?? {}) },
    ...appInput
  } as AppInstance
  const handle = createMockPluginApi({
    ...options,
    pluginId,
    apps: options.apps ?? [app]
  })
  const boundApp: PluginBoundApp = {
    id: app.id,
    pluginId: app.pluginId,
    getInstance: () => app,
    switchTab: () => undefined,
    executeWebviewScript: (script, scriptOptions) =>
      handle.api.apps.executeWebviewScript(app.id, script, scriptOptions),
    getParams: () => app.params,
    async setParam(key, value) {
      app.params[key] = value
    },
    getRuntime: () => handle.api.apps.getRuntime(app.id),
    start: () => handle.api.apps.start(app.id),
    stop: () => handle.api.apps.stop(app.id),
    restart: () => handle.api.apps.restart(app.id)
  }
  const appApi: AppPluginApi = { ...handle.api, app: boundApp }
  return {
    ...handle,
    api: appApi,
    app
  }
}

if (!(globalThis as Record<string, unknown>).__kanoPluginHost) {
  setupPluginTestHost()
}
