// 暂存卡堆叠分组纯函数（StagingTray 共用）
// 无 React / dom 依赖，仅依赖 @shared 类型，可在 Node 单测中直接调用。
import type { ScheduleSlot } from '@shared/Types'

export interface StagingGroup {
  student_id: string
  slots: ScheduleSlot[] // 保持输入顺序；slots[0] 为代表卡（拖拽/展示用）
}

/**
 * 按学生（student_id = 姓名+电话号的唯一身份）堆叠暂存卡，保留首次出现顺序。
 * 不修改输入数组；返回全新的组结构。
 */
export function group_slots_by_student(slots: ScheduleSlot[]): StagingGroup[] {
  const groups: StagingGroup[] = []
  for (const slot of slots) {
    const existing = groups.find(g => g.student_id === slot.student_id)
    if (existing) {
      existing.slots.push(slot)
    } else {
      groups.push({ student_id: slot.student_id, slots: [slot] })
    }
  }
  return groups
}
