import type { ScheduleSlot, Student } from '@shared/Types'
import { time_to_minutes } from '@shared/ScheduleLogic'

// event-calendar 的 Event 输入对象（对齐官方 README Event object 解析字段）
export interface EcEvent {
  id: string
  start: string // '2026-07-20 14:00:00'（库支持空格分隔 ISO，本地时间）
  end: string
  title?: string
  backgroundColor?: string
  display?: 'background' | 'auto' // 'background' = 网格背景标红（不渲染成卡片、不堆叠）
  classNames?: string | string[] // 附加到事件元素的类（焦点冲突背景事件挂 --active）
  extendedProps?: { slot: ScheduleSlot }
}

// 不同学生用不同"墨水"色，便于肉眼区分（温暖教务手账色系，迁移自 ScheduleLab Docs/设计语言.md）
// 原 ScheduleLab 只硬编码 3 个学生（STUDENT_COLORS）；真实学生数不固定，
// 改成按 student_id 哈希取模的调色板。前三色沿用原配色（靛蓝/赭琥珀/苔绿），保证视觉延续。
const STUDENT_PALETTE = [
  '#2C5F8D', // 靛蓝
  '#B8763E', // 赭琥珀
  '#6B8E5A', // 苔绿
  '#8D4A6B', // 莓紫
  '#4A7A8D', // 雾青
  '#A67B3E', // 麦褐
  '#5A8E7A', // 松石
  '#8D5A4A' // 陶土
]

/** 按 student_id 稳定取一个手账色（同一学生始终同色） */
export function student_color(student_id: string): string {
  let hash = 0
  for (let i = 0; i < student_id.length; i++) {
    hash = (hash * 31 + student_id.charCodeAt(i)) >>> 0
  }
  return STUDENT_PALETTE[hash % STUDENT_PALETTE.length]
}

export function format_duration(slot: ScheduleSlot): string {
  const minutes = time_to_minutes(slot.end) - time_to_minutes(slot.start)
  const hours = minutes / 60
  return Number.isInteger(hours) ? `${hours}h` : `${hours.toFixed(1)}h`
}

export function slot_to_event(slot: ScheduleSlot, students: Student[]): EcEvent {
  const student = students.find((s) => s.id === slot.student_id)
  const name = student?.name ?? '未知学生'
  return {
    id: slot.id,
    start: `${slot.date} ${slot.start}:00`,
    end: `${slot.date} ${slot.end}:00`,
    title: `${name} · ${format_duration(slot)}`,
    backgroundColor: student_color(slot.student_id),
    extendedProps: { slot }
  }
}

export function slots_to_events(slots: ScheduleSlot[], students: Student[]): EcEvent[] {
  return slots.map((s) => slot_to_event(s, students))
}
