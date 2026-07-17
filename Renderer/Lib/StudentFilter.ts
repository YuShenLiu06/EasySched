// 学生姓名联想过滤纯函数（StudentPicker 共用）
// 无 React / dom 依赖，仅依赖 @shared 类型，可在 Node 单测中直接调用。
import type { Student } from '@shared/Types'

/**
 * 按姓名做「大小写不敏感 + 去首尾空格」的子串匹配。
 * - 空查询返回全部学生的新数组（保持不可变，不返回原引用）。
 * - 无匹配返回空数组。
 */
export function filter_students_by_name(students: Student[], query: string): Student[] {
  const q = query.trim().toLowerCase()
  if (q === '') return [...students]
  return students.filter(s => s.name.toLowerCase().includes(q))
}
