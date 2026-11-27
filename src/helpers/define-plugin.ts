import type { DefinedPlugin } from '../contracts/app-plugin'

export function definePlugin<T extends DefinedPlugin>(plugin: T): T {
  return plugin
}
