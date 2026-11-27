import type { LaunchRuleContext } from '../contracts/launch'
import type { CliArgument, ParamCondition, ParamDefinition } from '../contracts/params'
import type { LaunchProvider } from '../contracts/providers'

export function isParamSet(value: unknown): boolean {
  return value !== undefined && value !== null && (typeof value !== 'string' || value.trim() !== '')
}

export function evaluateParamCondition(
  condition: ParamCondition | undefined,
  params: Record<string, unknown>
): boolean {
  if (!condition) return true
  if ('and' in condition) return condition.and.every((item) => evaluateParamCondition(item, params))
  if ('or' in condition) return condition.or.some((item) => evaluateParamCondition(item, params))
  if ('not' in condition) return !evaluateParamCondition(condition.not, params)
  const value = params[condition.param]
  if ('equals' in condition) return value === condition.equals
  if ('notEquals' in condition) return value !== condition.notEquals
  if ('in' in condition) return condition.in.includes(value)
  if ('set' in condition) return isParamSet(value) === condition.set
  return Boolean(value) === condition.truthy
}

export function getManagedCliFlags(
  provider: Pick<LaunchProvider, 'params' | 'ownedArgs'>
): string[] {
  const flags = new Set(provider.ownedArgs)
  const add = (mapping: string | CliArgument | CliArgument[] | undefined) => {
    for (const item of Array.isArray(mapping) ? mapping : mapping ? [mapping] : []) {
      if (typeof item === 'string') flags.add(item)
      else {
        flags.add(item.arg)
        if (item.falseArg) flags.add(item.falseArg)
      }
    }
  }
  for (const param of provider.params ?? []) {
    for (const flag of param.ownedArgs ?? []) flags.add(flag)
    if (typeof param.cli !== 'function') add(param.cli)
    for (const option of param.options ?? []) add(option.cli)
  }
  return [...flags]
}

export function validateParamValue(
  param: ParamDefinition,
  value: unknown,
  ctx?: LaunchRuleContext
): string | null {
  if (!isParamSet(value)) {
    if (param.required) return '请填写此项'
    if (param.optional || !['number', 'port', 'select', 'boolean'].includes(param.type)) return null
    return '请填写有效值'
  }
  if (param.type === 'boolean' && typeof value !== 'boolean') return '请使用开关设置此选项'
  if (param.type === 'select' && !param.options?.some((option) => option.value === value))
    return '请选择有效选项'
  if (param.type === 'number' || param.type === 'port') {
    if (typeof value !== 'number' && typeof value !== 'string') return '请输入数值'
    const number = Number(value)
    if (!Number.isFinite(number)) return '请输入有限数值'
    if ((param.integer || param.type === 'port') && !Number.isInteger(number)) return '请输入整数'
    const min = param.min ?? (param.type === 'port' ? 1 : undefined)
    const max = param.max ?? (param.type === 'port' ? 65535 : undefined)
    if (min !== undefined && number < min) return `不能小于 ${min}`
    if (max !== undefined && number > max) return `不能大于 ${max}`
  } else if (['string', 'text', 'path'].includes(param.type) && typeof value !== 'string')
    return '请输入文本'
  return ctx ? param.validate?.(value, ctx) ?? null : null
}

export interface ParamIssue {
  id: string
  params: string[]
  severity: 'error' | 'warning'
  message: string
}

export function validateParamRules(
  provider: Pick<LaunchProvider, 'rules'>,
  params: Record<string, unknown>
): ParamIssue[] {
  return (provider.rules ?? [])
    .filter((rule) => evaluateParamCondition(rule.when, params))
    .map((rule) => ({
      id: rule.id,
      params: rule.params,
      severity: rule.severity ?? 'error',
      message: rule.message
    }))
}
