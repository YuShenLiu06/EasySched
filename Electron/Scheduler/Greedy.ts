// 贪心排课引擎
// 无 electron 或 fs 依赖，保持可被测试

import type { ScheduleRequest, ScheduleResult, ScheduleSlot, Conflict, ConflictReason } from '../../Shared/Types'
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

  // 排序候选：偏好开始时间优先，然后按日期+时间升序
  sort_candidates(candidates, student.requirements.preferred_start_hours ?? [])

  // 逐个安排 required_slots 个课程
  for (let i = 0; i < required_slots; i++) {
    let scheduled_this_round = false
    let last_reason: ConflictReason | null = null
    // 命中"每天一次"约束的候选（排不下时最贴切的结构性归因）
    let daily_limit_candidate: CandidateSlot | undefined
    // 本轮所有冲突候选（已按日期+时间升序）：排不下时按轮次 i 轮转取一个作"尝试位"，
    // 避免 N 节都排不下时全部归到同一个 last_candidate 日期（如偏好时段整段被占）。
    const conflicting_candidates: CandidateSlot[] = []

    // 在候选中找首个无冲突的时段
    for (const candidate of candidates) {
      const conflict_reason = conflict_detect(
        candidate,
        occupied_slots,
        teacher,
        student
      )

      if (conflict_reason !== null) {
        last_reason = conflict_reason
        conflicting_candidates.push(candidate)
        // 记录首个命中"每天一次"约束的候选，用于排不下时的优先归因
        if (conflict_reason === 'student_daily_limit' && !daily_limit_candidate) {
          daily_limit_candidate = candidate
        }
      }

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
      // 归因：优先"每天一次"（最能解释"为何排不下"），否则用最后一个候选的实际原因，兜底 teacher_overlap
      const reason: ConflictReason = daily_limit_candidate
        ? 'student_daily_limit'
        : (last_reason ?? 'teacher_overlap')
      // 尝试位：优先 daily_limit 命中位；否则按轮次 i 轮转取一个冲突候选，
      // 使多节排不下时尝试位分布在多个日期，而非全部塌缩到最后一个候选。
      const fallback = conflicting_candidates[i % Math.max(conflicting_candidates.length, 1)]
      const attempted = daily_limit_candidate ?? fallback
      conflicts.push({
        course_id: course.id,
        student_id: student.id,
        reason,
        attempted_date: attempted?.date,
        attempted_start: attempted?.start
      })
      // 不 break，让循环继续，使 N 节排不下 → N 个 conflict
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
  student: { requirements: { date_range: { start: string; end: string }; preferred_start_hours?: string[] } },
  teacher: { workdays: number[]; daily_start: string; daily_end: string; daily_rest: [string, string] },
  student_id: string
): CandidateSlot[] {
  const candidates: CandidateSlot[] = []
  const { date_range } = student.requirements
  const lesson_duration_minutes = lesson_duration * 60
  // 偏好开始时间为硬要求：指定后只生成这些时段的候选（排不下即冲突，不静默挪到其他整点）；
  // 未指定则沿用每小时一个候选。
  const preferred_min = (student.requirements.preferred_start_hours ?? [])
    .map(h => time_to_minutes(h))
    .sort((a, b) => a - b)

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

      // 当日候选起点：指定偏好则只用偏好时段（硬要求），否则每小时一个
      const start_points: number[] = []
      if (preferred_min.length > 0) {
        start_points.push(...preferred_min)
      } else {
        for (let m = daily_start_min; m < daily_end_min; m += 60) start_points.push(m)
      }

      for (const start_min of start_points) {
        if (start_min < daily_start_min) continue // 偏好早于上班时间，跳过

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

        // 学生休息时间由 conflict_detect 兜底检测（保持本函数纯粹、不依赖学生 daily_rest）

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
 * 命中学生偏好开始时间的优先，然后按日期+时间升序
 */
function sort_candidates(
  candidates: CandidateSlot[],
  preferred_start_hours: string[]
): void {
  candidates.sort((a, b) => {
    // 检查是否命中偏好开始时间
    const a_preferred = is_preferred_slot(a, preferred_start_hours)
    const b_preferred = is_preferred_slot(b, preferred_start_hours)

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
 * 检测时段是否命中学生偏好开始时间
 * @param slot - 时段
 * @param preferred_start_hours - 偏好开始时间列表，如 ["14:00", "19:00"]
 * @returns 是否命中偏好时间
 */
function is_preferred_slot(
  slot: { date: string; start: string; end: string },
  preferred_start_hours: string[]
): boolean {
  return preferred_start_hours.includes(slot.start)
}
