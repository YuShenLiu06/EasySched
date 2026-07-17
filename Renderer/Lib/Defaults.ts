// 教师档案默认值 · 单一来源
// 消除 Onboarding(首启引导) / Preferences(偏好设置) / MainSchedule(排课兜底) / Ipc(mock) 四处对
// 「08:00 / 20:00 / 12:00-13:30 / 周一至周五」的重复硬编码，避免漂移。
import type { TeacherProfile } from '@shared/Types'

// 常量(全大写蛇形)
export const DEFAULT_WORKDAYS: readonly number[] = [1, 2, 3, 4, 5] // 周一~周五
export const DEFAULT_DAILY_START = '08:00'
export const DEFAULT_DAILY_END = '20:00'
export const DEFAULT_REST_START = '12:00'
export const DEFAULT_REST_END = '13:30'
export const DEFAULT_LESSON_DURATION = 1.5 // 单节课程默认时长（小时）

// 组合一个完整默认教师档案(返回新对象，调用方可安全修改)
export function default_teacher_profile(): TeacherProfile {
  return {
    workdays: [...DEFAULT_WORKDAYS],
    daily_start: DEFAULT_DAILY_START,
    daily_end: DEFAULT_DAILY_END,
    daily_rest: [DEFAULT_REST_START, DEFAULT_REST_END]
  }
}

// 排课界面工作时段兜底：teacher 缺失或字段为空时回落默认。
// 替代 MainSchedule 里 `teacher?.daily_start ?? DEFAULT_*` 的散落写法。
export function work_start_end(teacher: TeacherProfile | null | undefined): {
  work_start: string
  work_end: string
} {
  return {
    work_start: teacher?.daily_start || DEFAULT_DAILY_START,
    work_end: teacher?.daily_end || DEFAULT_DAILY_END
  }
}
