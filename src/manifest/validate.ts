/**
 * 插件清单验证器
 */

import type { PluginManifest as PluginPackageManifest } from './plugin-manifest'
import pluginManifestSchema from '../schemas/plugin-manifest.schema.json'
import { validateParamValue } from '../helpers/params'

type JsonSchemaType = 'object' | 'string' | 'integer' | 'number' | 'boolean' | 'array'

interface JsonSchemaNode {
  $ref?: string
  $defs?: Record<string, JsonSchemaNode>
  anyOf?: JsonSchemaNode[]
  type?: JsonSchemaType
  const?: unknown
  enum?: unknown[]
  pattern?: string
  minLength?: number
  minProperties?: number
  maxProperties?: number
  required?: string[]
  additionalProperties?: boolean
  properties?: Record<string, JsonSchemaNode>
  items?: JsonSchemaNode
}

const RUNTIME_PLUGIN_MANIFEST_SCHEMA = pluginManifestSchema as unknown as JsonSchemaNode
const TYPE_LABELS: Record<JsonSchemaType, string> = {
  object: '对象',
  string: '字符串',
  integer: '整数',
  number: '数值',
  boolean: '布尔值',
  array: '数组'
}

/** 验证结果 */
export interface ValidationResult {
  valid: boolean
  errors: string[]
}

function isPlainRecord(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === 'object' && !Array.isArray(value)
}

function quotePath(path: string): string {
  return path ? `"${path}"` : '清单'
}

function joinPath(path: string, key: string): string {
  return path ? `${path}.${key}` : key
}

function getSchemaType(value: unknown): JsonSchemaType | null {
  if (Array.isArray(value)) {
    return 'array'
  }
  if (isPlainRecord(value)) {
    return 'object'
  }
  if (typeof value === 'string') {
    return 'string'
  }
  if (typeof value === 'boolean') {
    return 'boolean'
  }
  if (Number.isInteger(value)) {
    return 'integer'
  }
  return null
}

function validateType(value: unknown, expectedType: JsonSchemaType, path: string): string | null {
  const actualType = getSchemaType(value)
  if (
    actualType === expectedType ||
    (expectedType === 'number' && typeof value === 'number' && Number.isFinite(value))
  ) {
    return null
  }

  if (!path && expectedType === 'object') {
    return '清单必须是一个 JSON 对象'
  }

  return `${quotePath(path)} 必须是${TYPE_LABELS[expectedType]}`
}

function validateSchemaNode(
  value: unknown,
  schema: JsonSchemaNode,
  errors: string[],
  path = ''
): void {
  if (schema.$ref) {
    const target = RUNTIME_PLUGIN_MANIFEST_SCHEMA.$defs?.[schema.$ref.split('/').at(-1)!]
    if (!target) throw new Error('未知清单 schema 引用 ' + schema.$ref)
    validateSchemaNode(value, target, errors, path)
    return
  }
  if (
    schema.anyOf &&
    !schema.anyOf.some((option) => {
      const failures: string[] = []
      validateSchemaNode(value, option, failures, path)
      return !failures.length
    })
  ) {
    errors.push(quotePath(path) + ' 格式不符合要求')
    return
  }
  if (schema.const !== undefined && value !== schema.const) {
    errors.push(`${quotePath(path)} 必须等于 ${String(schema.const)}`)
    return
  }

  if (schema.type) {
    const typeError = validateType(value, schema.type, path)
    if (typeError) {
      errors.push(typeError)
      return
    }
  }

  if (schema.enum && !schema.enum.some((item) => Object.is(item, value))) {
    errors.push(`${quotePath(path)} 只允许: ${schema.enum.map(String).join(', ')}`)
  }

  if (schema.type === 'string' && typeof value === 'string') {
    if (schema.minLength !== undefined && value.length < schema.minLength) {
      errors.push(`${quotePath(path)} 不能为空`)
    }

    if (schema.pattern && !new RegExp(schema.pattern).test(value)) {
      errors.push(`${quotePath(path)} 格式不符合要求`)
    }
  }

  if (schema.type === 'array' && Array.isArray(value) && schema.items) {
    value.forEach((item, index) => {
      validateSchemaNode(item, schema.items!, errors, `${path}[${index}]`)
    })
  }

  if (schema.type === 'object' && isPlainRecord(value)) {
    const properties = schema.properties ?? {}
    const size = Object.keys(value).length
    if (size < (schema.minProperties ?? 0) || size > (schema.maxProperties ?? Infinity))
      errors.push(quotePath(path) + ' 字段数量不正确')

    for (const requiredField of schema.required ?? []) {
      if (!Object.prototype.hasOwnProperty.call(value, requiredField)) {
        errors.push(`缺少必填字段 "${joinPath(path, requiredField)}"`)
      }
    }

    if (schema.additionalProperties === false) {
      for (const key of Object.keys(value)) {
        if (!Object.prototype.hasOwnProperty.call(properties, key)) {
          errors.push(`存在不支持的字段 "${joinPath(path, key)}"`)
        }
      }
    }

    for (const [key, childSchema] of Object.entries(properties)) {
      if (!Object.prototype.hasOwnProperty.call(value, key)) {
        continue
      }

      validateSchemaNode(value[key], childSchema, errors, joinPath(path, key))
    }
  }
}

/** 验证标准第三方插件包 manifest（plugin.json + dist/） */
export function validateRuntimePluginManifest(manifest: unknown): ValidationResult {
  const errors: string[] = []

  validateSchemaNode(manifest, RUNTIME_PLUGIN_MANIFEST_SCHEMA, errors)

  if (!errors.length) {
    const ids = new Set<string>()
    for (const field of (manifest as PluginPackageManifest).settings ?? []) {
      if (ids.has(field.id)) errors.push('插件设置 ID 重复: ' + field.id)
      ids.add(field.id)
      if (field.type === 'select' && !field.options?.length) errors.push(field.label + ' 缺少选项')
      if (field.default !== undefined) {
        const message = validateParamValue(field, field.default)
        if (message) errors.push(field.label + ' 默认值无效: ' + message)
      }
    }
  }
  return { valid: errors.length === 0, errors }
}

export function asRuntimePluginManifest(data: unknown): PluginPackageManifest {
  return data as PluginPackageManifest
}
