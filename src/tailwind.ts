/**
 * Official Tailwind CSS preset for Kano plugins.
 * Maps Kano CSS variables (--kano-*) to Tailwind utilities and disables preflight
 * so plugin stylesheets never reset Kano's host document styles.
 */

const color =
  (name: string) =>
  ({ opacityValue }: { opacityValue?: string }) =>
    opacityValue === undefined
      ? `var(--kano-${name})`
      : `color-mix(in srgb, var(--kano-${name}) calc(${opacityValue} * 100%), transparent)`

export const kanoThemeColorNames = {
  primary: 'primary',
  'primary-hover': 'primary-hover',
  'primary-active': 'primary-active',
  accent: 'accent',
  'accent-foreground': 'accent-foreground',
  'bg-base': 'bg-base',
  'bg-secondary': 'bg-secondary',
  'bg-tertiary': 'bg-tertiary',
  'bg-sidebar': 'bg-sidebar',
  'bg-hover': 'bg-hover',
  'bg-active': 'bg-active',
  'bg-selected': 'bg-selected',
  'bg-selected-hover': 'bg-selected-hover',
  'bg-pressed': 'bg-pressed',
  'surface-shell': 'surface-shell',
  'surface-nav': 'surface-nav',
  'surface-workspace': 'surface-workspace',
  'surface-group': 'surface-group',
  'surface-subtle': 'surface-subtle',
  'surface-inset': 'surface-inset',
  'surface-overlay': 'surface-overlay',
  'text-base': 'text-base',
  'text-secondary': 'text-secondary',
  'text-muted': 'text-muted',
  'text-description': 'text-description',
  'text-link': 'text-link',
  'text-disabled': 'text-muted',
  border: 'border',
  'border-base': 'border',
  'border-light': 'border-light',
  'border-control': 'border-control',
  'border-control-hover': 'border-control-hover',
  'action-bg': 'action-bg',
  'action-fg': 'action-fg',
  'action-hover': 'action-hover',
  success: 'success',
  warning: 'warning',
  danger: 'danger',
  info: 'info',
  'success-dot': 'success-dot',
  'warning-dot': 'warning-dot',
  'danger-dot': 'danger-dot',
  'running-dot': 'running-dot',
  'danger-solid': 'danger-solid',
  'danger-solid-hover': 'danger-solid-hover',
  'danger-solid-fg': 'danger-solid-fg',
  'sidebar-bg': 'sidebar-bg',
  'sidebar-item-bg': 'sidebar-item-bg',
  'sidebar-item-hover': 'sidebar-item-hover',
  'sidebar-item-active': 'sidebar-item-active',
  'sidebar-divider': 'sidebar-divider',
  secondary: 'bg-secondary'
} as const

export const kanoTailwindPreset = {
  darkMode: ['class'],
  corePlugins: {
    preflight: false
  },
  theme: {
    extend: {
      colors: Object.fromEntries(
        Object.entries(kanoThemeColorNames).map(([key, value]) => [key, color(value)])
      ),
      fontWeight: {
        heading: 'var(--kano-font-weight-heading)'
      },
      fontSize: {
        content: ['var(--kano-font-content)', '1.5rem']
      },
      boxShadow: {
        sm: 'var(--kano-shadow-sm)',
        md: 'var(--kano-shadow-md)',
        lg: 'var(--kano-shadow-lg)',
        xl: 'var(--kano-shadow-lg)',
        '2xl': 'var(--kano-shadow-lg)'
      },
      borderRadius: {
        sm: 'var(--kano-radius-sm)',
        md: 'var(--kano-radius-md)',
        lg: 'var(--kano-radius-menu)',
        xl: 'var(--kano-radius-menu)',
        '2xl': 'var(--kano-radius-lg)',
        dialog: 'var(--kano-radius-dialog)',
        full: 'var(--kano-radius-pill)'
      },
      transitionDuration: {
        fast: '140ms',
        normal: '200ms',
        smooth: '260ms'
      },
      width: {
        sidebar: 'var(--kano-sidebar-width)'
      }
    }
  }
}

export default kanoTailwindPreset
