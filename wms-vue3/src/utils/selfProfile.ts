/** 空白代号在后端代表不修改；已有代号被清空时明确阻止，避免展示与实际保存不一致。 */
export function selfExternalCodeChange(value: string, original: string): string | undefined {
  const next = value.trim()
  if (next === original.trim()) return undefined
  if (!next) throw new Error('员工代号不能为空')
  if ([...next].length > 64) throw new Error('员工代号不能超过64个字符')
  return next
}
