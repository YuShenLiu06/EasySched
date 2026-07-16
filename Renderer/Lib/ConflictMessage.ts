import type { ConflictReason, Student } from '@shared/Types'

const CONFLICT_REASON_TEXT: Record<ConflictReason, string> = {
  teacher_overlap: '与其他课程时段重叠',
  student_overlap: '该学生此时段已有课',
  teacher_unavailable: '不在教师工作日/工作时段',
  student_out_of_range: '不在学生排课日期范围内',
  student_rest: '与学生休息时段冲突',
  student_daily_limit: '学生当日已排课',
  student_unavailable: '与学生不可上课时段冲突'
}

/**
 * 生成冲突提示消息
 * @param reason - 冲突原因
 * @param target - 冲突目标信息（学生ID、日期、时段）
 * @param students - 学生列表
 * @returns 冲突消息字符串
 */
export function conflict_message(
  reason: ConflictReason,
  target: { student_id: string; date: string; start: string; end: string },
  students: Student[]
): string {
  const name = students.find((s) => s.id === target.student_id)?.name ?? target.student_id
  return `${name} ${target.date} ${target.start}-${target.end} ${CONFLICT_REASON_TEXT[reason]}，请调整`
}
