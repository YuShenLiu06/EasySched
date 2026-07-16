// 贪心排课引擎
// 无 electron 或 fs 依赖，保持可被测试

import type { ScheduleRequest, ScheduleResult, ScheduleSlot, Conflict } from '../../Shared/Types'
import { conflict_detect, time_to_minutes, minutes_to_time, date_weekday, time_overlap } from '../../Shared/ScheduleLogic'

/**
 * 课程排课入口函数
 * 使用贪心算法为课程安排上课时间
 *
 * @param request - 排课请求，包含课程、学生、教师和已有排课
 * @returns 排课结果，包含已排课程和冲突列表
 */
export function course_schedule(request: ScheduleRequest): ScheduleResult {
  const { course, student, teacher, existing_slots } = request

  // 计算需要排课的次数（向上取整）
  const required_slots = Math.ceil(course.total_hours / course.lesson_duration)

  // 已排课程和冲突列表
  const scheduled: ScheduleSlot[] = []
  const conflicts: Conflict[] = []

  // 用于记录已占用的时段（包含传入的已有排课和新排的课程）
  const occupied_slots = [...existing_slots]

  // 生成候选时间段
  const candidates = generate_candidates(
    course.lesson_duration,
    student,
    teacher,
    course.student_id
  )

  // 排序候选：优先时段优先，然后按日期+时间升序
  sort_candidates(candidates, student.requirements.preferred_slots)

  // 逐个安排 required_slots 个课程
  for (let i = 0; i < required_slots; i++) {
    let scheduled_this_round = false

    // 在候选中找首个无冲突的时段
    for (const candidate of candidates) {
      const conflict_reason = conflict_detect(
        candidate,
        occupied_slots,
        teacher,
        student
      )

      if (conflict_reason === null) {
        // 无冲突，占用此时段
        const new_slot: ScheduleSlot = {
          id: crypto.randomUUID(),
          course_id: course.id,
          student_id: student.id,
          date: candidate.date,
          start: candidate.start,
          end: candidate.end,
          status: 'scheduled'
        }

        scheduled.push(new_slot)
        occupied_slots.push(new_slot)
        scheduled_this_round = true

        // 从候选中移除已占用的时段（避免重复使用）
        const index = candidates.indexOf(candidate)
        if (index > -1) {
          candidates.splice(index, 1)
        }

        break
      }
    }

    if (!scheduled_this_round) {
      // 找不到无冲突时段，记录冲突
      conflicts.push({
        course_id: course.id,
        student_id: student.id,
        reason: 'teacher_overlap', // 兜底原因
        attempted_date: candidates[0]?.date,
        attempted_start: candidates[0]?.start
      })
      break
    }
  }

  return { scheduled, conflicts }
}

/**
 * 候选时段类型（内部使用）
 */
interface CandidateSlot {
  date: string
  start: string
  end: string
  student_id: string
}

/**
 * 生成候选时间段
 * 遍历学生日期范围内的每一天，生成符合教师和学生约束的时段
 */
function generate_candidates(
  lesson_duration: number,
  student: { requirements: { date_range: { start: string; end: string } } },
  teacher: { workdays: number[]; daily_start: string; daily_end: string; daily_rest: [string, string] },
  student_id: string
): CandidateSlot[] {
  const candidates: CandidateSlot[] = []
  const { date_range } = student.requirements
  const lesson_duration_minutes = lesson_duration * 60

  // 遍历日期范围内的每一天
  let current_date = new Date(date_range.start)
  const end_date = new Date(date_range.end)

  while (current_date <= end_date) {
    const date_str = current_date.toISOString().split('T')[0]
    const weekday = date_weekday(date_str)

    // 仅保留教师工作日
    if (teacher.workdays.includes(weekday)) {
      // 在教师工作时间范围内生成时段
      const daily_start_min = time_to_minutes(teacher.daily_start)
      const daily_end_min = time_to_minutes(teacher.daily_end)

      // 以 1 小时为步进生成起点
      for (let start_min = daily_start_min; start_min < daily_end_min; start_min += 60) {
        const end_min = start_min + lesson_duration_minutes

        // 超出教师工作时间则跳过
        if (end_min > daily_end_min) {
          continue
        }

        const start_time = minutes_to_time(start_min)
        const end_time = minutes_to_time(end_min)

        // 排除与教师休息时间相交的候选
        if (time_overlap(start_time, end_time, teacher.daily_rest[0], teacher.daily_rest[1])) {
          continue
        }

        // 排除与学生休息时间相交的候选
        // 注意：这里需要获取学生的 daily_rest，但函数参数中未传入
        // 为保持函数纯粹性，这里暂时跳过此检查，将在 conflict_detect 中处理

        candidates.push({
          date: date_str,
          start: start_time,
          end: end_time,
          student_id
        })
      }
    }

    // 下一天
    current_date.setDate(current_date.getDate() + 1)
  }

  return candidates
}

/**
 * 对候选时段排序
 * 命中学生优先时段的优先，然后按日期+时间升序
 */
function sort_candidates(
  candidates: CandidateSlot[],
  preferred_slots: { day: number; start: string; end: string }[]
): void {
  candidates.sort((a, b) => {
    // 检查是否命中优先时段
    const a_preferred = is_preferred_slot(a, preferred_slots)
    const b_preferred = is_preferred_slot(b, preferred_slots)

    if (a_preferred && !b_preferred) {
      return -1 // a 优先
    }
    if (!a_preferred && b_preferred) {
      return 1 // b 优先
    }

    // 都命中或都未命中，按日期+时间升序
    if (a.date !== b.date) {
      return a.date.localeCompare(b.date)
    }
    return a.start.localeCompare(b.start)
  })
}

/**
 * 检测时段是否命中学生优先时段
 */
function is_preferred_slot(
  slot: { date: string; start: string; end: string },
  preferred_slots: { day: number; start: string; end: string }[]
): boolean {
  const weekday = date_weekday(slot.date)

  for (const preferred of preferred_slots) {
    if (preferred.day === weekday) {
      // 检测时段与优先时段相交
      if (time_overlap(slot.start, slot.end, preferred.start, preferred.end)) {
        return true
      }
    }
  }

  return false
}
