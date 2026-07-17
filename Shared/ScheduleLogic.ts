// 纯函数时间与冲突检测逻辑，主进程与渲染端共享
// 无任何 Node/fs 依赖

import type { ScheduleSlot, TeacherProfile, Student, ConflictReason } from './Types'

/**
 * 时间字符串转换为分钟数
 * @param t - 时间字符串，格式 "HH:MM"
 * @returns 从 00:00 开始的分钟数
 * @example
 * time_to_minutes("14:30") // 870
 * time_to_minutes("00:00") // 0
 * time_to_minutes("23:59") // 1439
 */
export function time_to_minutes(t: string): number {
  const [hours, minutes] = t.split(':').map(Number)
  return hours * 60 + minutes
}

/**
 * 分钟数转换为时间字符串
 * @param m - 分钟数（0-1439）
 * @returns 时间字符串，格式 "HH:MM"，小时部分取整
 * @example
 * minutes_to_time(870) // "14:30"
 * minutes_to_time(0) // "00:00"
 * minutes_to_time(1439) // "23:59"
 */
export function minutes_to_time(m: number): string {
  const hours = Math.floor(m / 60)
  const minutes = m % 60
  return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}`
}

/**
 * 检测两个时间段是否重叠
 * 时间段为 [start, end) 左闭右开区间
 * @param a_start - 第一个时段开始时间，格式 "HH:MM"
 * @param a_end - 第一个时段结束时间，格式 "HH:MM"
 * @param b_start - 第二个时段开始时间，格式 "HH:MM"
 * @param b_end - 第二个时段结束时间，格式 "HH:MM"
 * @returns 两个时段是否有交集
 */
export function time_overlap(
  a_start: string,
  a_end: string,
  b_start: string,
  b_end: string
): boolean {
  const a_start_min = time_to_minutes(a_start)
  const a_end_min = time_to_minutes(a_end)
  const b_start_min = time_to_minutes(b_start)
  const b_end_min = time_to_minutes(b_end)

  // 两个区间 [a_start, a_end) 和 [b_start, b_end) 相交的条件
  return a_start_min < b_end_min && b_start_min < a_end_min
}

/**
 * 获取日期对应的星期几
 * @param date - 日期字符串，格式 "YYYY-MM-DD"
 * @returns 星期几，1=周一，2=周二，...，7=周日
 * @example
 * date_weekday("2026-07-20") // 1 (周一)
 * date_weekday("2026-07-26") // 7 (周日)
 */
export function date_weekday(date: string): number {
  const d = new Date(date)
  const js_day = d.getDay() // JS Date.getDay() 返回 0=周日, 1=周一, ..., 6=周六
  // 转换为 1=周一, ..., 7=周日
  return js_day === 0 ? 7 : js_day
}

/**
 * 检测日期是否在指定范围内（含端点）
 * @param date - 日期字符串，格式 "YYYY-MM-DD"
 * @param range - 日期范围 {start: string, end: string}
 * @returns 是否在范围内
 */
export function in_date_range(
  date: string,
  range: { start: string; end: string }
): boolean {
  return date >= range.start && date <= range.end
}

/**
 * 检测课程时段与休息时段是否相交
 * @param start - 课程开始时间，格式 "HH:MM"
 * @param end - 课程结束时间，格式 "HH:MM"
 * @param rest - 休息时段 [开始时间, 结束时间]，格式 ["HH:MM", "HH:MM"]
 * @returns 是否与休息时段相交
 */
export function in_rest_overlap(
  start: string,
  end: string,
  rest: [string, string]
): boolean {
  return time_overlap(start, end, rest[0], rest[1])
}

/**
 * 检测学生某日期时段是否不可用
 * @param date - 日期字符串，格式 "YYYY-MM-DD"
 * @param start - 开始时间，格式 "HH:MM"
 * @param end - 结束时间，格式 "HH:MM"
 * @param periods - 不可上课时间段列表
 * @returns 是否在不可用时间段内
 */
export function is_unavailable(
  date: string,
  start: string,
  end: string,
  periods: { date_range: { start: string; end: string }; time_range?: [string, string] }[]
): boolean {
  for (const period of periods) {
    // 检查日期是否在范围内
    if (in_date_range(date, period.date_range)) {
      // 若未指定时段范围，则整日不可用
      if (!period.time_range) {
        return true
      }
      // 检查时段是否与不可用时段相交
      if (time_overlap(start, end, period.time_range[0], period.time_range[1])) {
        return true
      }
    }
  }
  return false
}

/**
 * 冲突检测
 * 依次检测各种冲突情况，返回首个命中的冲突原因
 * 无冲突返回 null
 *
 * @param slot - 待检测的课程时段
 * @param existing_slots - 已有的排课列表
 * @param teacher - 教师配置
 * @param student - 学生配置
 * @returns 冲突原因，无冲突时返回 null
 */
export function conflict_detect(
  slot: { date: string; start: string; end: string; student_id: string },
  existing_slots: ScheduleSlot[],
  teacher: TeacherProfile,
  student: Student
): ConflictReason | null {
  const { date, start, end, student_id } = slot

  // a. 教师非工作日
  const weekday = date_weekday(date)
  if (!teacher.workdays.includes(weekday)) {
    return 'teacher_unavailable'
  }

  // b. 教师非工作时间
  if (
    time_to_minutes(start) < time_to_minutes(teacher.daily_start) ||
    time_to_minutes(end) > time_to_minutes(teacher.daily_end)
  ) {
    return 'teacher_unavailable'
  }

  // c. 教师休息时间
  if (in_rest_overlap(start, end, teacher.daily_rest)) {
    return 'teacher_unavailable'
  }

  // d. 学生日期范围外
  if (!in_date_range(date, student.requirements.date_range)) {
    return 'student_out_of_range'
  }

  // e. 学生休息时间
  if (in_rest_overlap(start, end, student.requirements.daily_rest)) {
    return 'student_rest'
  }

  // f. 与同一学生的已有 slot 时间重叠
  for (const existing of existing_slots) {
    if (existing.student_id === student_id) {
      if (existing.date === date && time_overlap(start, end, existing.start, existing.end)) {
        return 'student_overlap'
      }
    }
  }

  // g. 同学生同一天已排课（每天最多一次，不同时段）
  for (const existing of existing_slots) {
    if (existing.student_id === student_id && existing.date === date) {
      return 'student_daily_limit'
    }
  }

  // h. 学生该时段不可上课
  if (is_unavailable(date, start, end, student.requirements.unavailable_periods ?? [])) {
    return 'student_unavailable'
  }

  // i. 与任意已有 slot 时间重叠（教师全局不可重叠）
  for (const existing of existing_slots) {
    if (existing.date === date && time_overlap(start, end, existing.start, existing.end)) {
      return 'teacher_overlap'
    }
  }

  return null
}

/**
 * 硬冲突检测：仅判断时间重叠（教师双占 / 同学生双占），忽略所有软约束。
 * 供人工拖拽落定判定用；排课算法仍用 conflict_detect（含软约束、首个命中）。
 *
 * 与 conflict_detect 的关键差别：不受「首个命中」顺序影响——
 * 只要存在同日时间重叠即返回，不会被 student_daily_limit 等先命中的软约束遮蔽
 * （见 MainSchedule.check_conflict：调用方已用 slot_list.filter 排除目标自身）。
 *
 * @param slot - 待检测的课程时段
 * @param existing_slots - 已有排课列表（调用方应已排除 slot 自身）
 * @returns 重叠冲突原因：同学生重叠返回 'student_overlap'，否则 'teacher_overlap'；无重叠返回 null
 */
export function overlap_detect(
  slot: { date: string; start: string; end: string; student_id: string },
  existing_slots: ScheduleSlot[]
): ConflictReason | null {
  const { date, start, end, student_id } = slot
  for (const existing of existing_slots) {
    if (existing.date === date && time_overlap(start, end, existing.start, existing.end)) {
      return existing.student_id === student_id ? 'student_overlap' : 'teacher_overlap'
    }
  }
  return null
}
