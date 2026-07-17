// Greedy 排课引擎单元测试
// 测试贪心排课算法的各种场景

import { describe, it, expect, beforeEach } from 'vitest'
import { course_schedule } from '../../Electron/Scheduler/Greedy'
import type { ScheduleRequest, Course, Student, TeacherProfile, ScheduleSlot } from '../../Shared/Types'

describe('Greedy', () => {
  let mock_teacher: TeacherProfile
  let mock_student: Student
  let mock_course: Course

  beforeEach(() => {
    // 每次测试前重置 mock 数据
    mock_teacher = {
      workdays: [1, 2, 3, 4, 5],
      daily_start: '08:00',
      daily_end: '20:00',
      daily_rest: ['12:00', '13:30']
    }

    mock_student = {
      id: 'student_1',
      name: '张三',
      contacts: [],
      requirements: {
        date_range: { start: '2026-07-20', end: '2026-07-31' },
        daily_rest: ['18:00', '19:00'],
        total_hours: 6,
        lesson_duration: 1.5,
        preferred_start_hours: [],
        unavailable_periods: []
      },
      created_at: '2026-07-16T00:00:00.000Z'
    }

    mock_course = {
      id: 'course_1',
      student_id: 'student_1',
      total_hours: 6,
      lesson_duration: 1.5,
      created_at: '2026-07-16T00:00:00.000Z'
    }
  })

  describe('course_schedule', () => {
    it('应计算正确的排课次数', () => {
      // 6 小时 / 1.5 小时 = 4 次课
      const request: ScheduleRequest = {
        course: mock_course,
        student: mock_student,
        teacher: mock_teacher,
        existing_slots: []
      }

      const result = course_schedule(request)
      expect(result.scheduled.length).toBe(4)
      expect(result.conflicts.length).toBe(0)
    })

    it('应排满即止，不多排', () => {
      // 3 小时 / 1.5 小时 = 2 次课
      const course: Course = {
        ...mock_course,
        total_hours: 3
      }

      const request: ScheduleRequest = {
        course,
        student: mock_student,
        teacher: mock_teacher,
        existing_slots: []
      }

      const result = course_schedule(request)
      expect(result.scheduled.length).toBe(2)
      expect(result.conflicts.length).toBe(0)
    })

    it('应处理小数向上取整', () => {
      // 5 小时 / 1.5 小时 = 3.33... 向上取整为 4 次课
      const course: Course = {
        ...mock_course,
        total_hours: 5
      }

      const request: ScheduleRequest = {
        course,
        student: mock_student,
        teacher: mock_teacher,
        existing_slots: []
      }

      const result = course_schedule(request)
      expect(result.scheduled.length).toBe(4)
    })

    it('应跳过教师非工作日', () => {
      // 2026-07-25-26 是周六周日，不在教师工作日
      // 限制日期范围只包含周末，应无法排课
      const student: Student = {
        ...mock_student,
        requirements: {
          ...mock_student.requirements,
          date_range: { start: '2026-07-25', end: '2026-07-26' }
        }
      }

      const request: ScheduleRequest = {
        course: mock_course,
        student,
        teacher: mock_teacher,
        existing_slots: []
      }

      const result = course_schedule(request)
      expect(result.scheduled.length).toBe(0)
      expect(result.conflicts.length).toBeGreaterThan(0)
    })

    it('应避开教师休息时间', () => {
      // 教师休息时间为 12:00-13:30
      // 手动验证已排课程不包含此时间段
      const request: ScheduleRequest = {
        course: mock_course,
        student: mock_student,
        teacher: mock_teacher,
        existing_slots: []
      }

      const result = course_schedule(request)

      // 验证所有已排课程都不与休息时间重叠
      for (const slot of result.scheduled) {
        const start_min = parseInt(slot.start.split(':')[0]) * 60 + parseInt(slot.start.split(':')[1])
        const end_min = parseInt(slot.end.split(':')[0]) * 60 + parseInt(slot.end.split(':')[1])
        const rest_start = 12 * 60 + 0 // 12:00
        const rest_end = 13 * 60 + 30 // 13:30

        // 不应重叠：[start, end) 与 [rest_start, rest_end)
        const overlaps = start_min < rest_end && rest_start < end_min
        expect(overlaps).toBe(false)
      }
    })

    it('应避开学生休息时间', () => {
      // 学生休息时间为 18:00-19:00
      const request: ScheduleRequest = {
        course: mock_course,
        student: mock_student,
        teacher: mock_teacher,
        existing_slots: []
      }

      const result = course_schedule(request)

      // 验证所有已排课程都不与学生休息时间重叠
      for (const slot of result.scheduled) {
        const start_min = parseInt(slot.start.split(':')[0]) * 60 + parseInt(slot.start.split(':')[1])
        const end_min = parseInt(slot.end.split(':')[0]) * 60 + parseInt(slot.end.split(':')[1])
        const rest_start = 18 * 60 + 0 // 18:00
        const rest_end = 19 * 60 + 0 // 19:00

        // 不应重叠
        const overlaps = start_min < rest_end && rest_start < end_min
        expect(overlaps).toBe(false)
      }
    })

    it('应避开学生日期范围外的时段', () => {
      // 设置一个很小的日期范围
      const student: Student = {
        ...mock_student,
        requirements: {
          ...mock_student.requirements,
          date_range: { start: '2026-07-20', end: '2026-07-20' } // 仅一天
        }
      }

      const request: ScheduleRequest = {
        course: mock_course,
        student,
        teacher: mock_teacher,
        existing_slots: []
      }

      const result = course_schedule(request)

      // 所有排课应在 2026-07-20
      for (const slot of result.scheduled) {
        expect(slot.date).toBe('2026-07-20')
      }
    })

    it('应检测同学生时间重叠冲突', () => {
      // 预先排一门课在 2026-07-20 09:00-10:30
      const occupied: ScheduleSlot[] = [
        {
          id: 'existing_1',
          course_id: 'course_existing',
          student_id: 'student_1',
          date: '2026-07-20',
          start: '09:00',
          end: '10:30',
          status: 'scheduled'
        }
      ]

      const request: ScheduleRequest = {
        course: mock_course,
        student: mock_student,
        teacher: mock_teacher,
        existing_slots: occupied
      }

      const result = course_schedule(request)

      // 新排课程不应与已有课程时间重叠
      for (const slot of result.scheduled) {
        if (slot.date === '2026-07-20') {
          // 检查是否与 09:00-10:30 重叠
          const start_min = parseInt(slot.start.split(':')[0]) * 60 + parseInt(slot.start.split(':')[1])
          const end_min = parseInt(slot.end.split(':')[0]) * 60 + parseInt(slot.end.split(':')[1])
          const occupied_start = 9 * 60 + 0
          const occupied_end = 10 * 60 + 30

          const overlaps = start_min < occupied_end && occupied_start < end_min
          expect(overlaps).toBe(false)
        }
      }
    })

    it('应检测教师全局时间重叠冲突', () => {
      // 预先排另一个学生的课在 2026-07-20 09:00-10:30
      const occupied: ScheduleSlot[] = [
        {
          id: 'existing_1',
          course_id: 'course_existing',
          student_id: 'student_other',
          date: '2026-07-20',
          start: '09:00',
          end: '10:30',
          status: 'scheduled'
        }
      ]

      const request: ScheduleRequest = {
        course: mock_course,
        student: mock_student,
        teacher: mock_teacher,
        existing_slots: occupied
      }

      const result = course_schedule(request)

      // 新排课程不应与已有课程时间重叠（教师全局唯一）
      for (const slot of result.scheduled) {
        if (slot.date === '2026-07-20') {
          const start_min = parseInt(slot.start.split(':')[0]) * 60 + parseInt(slot.start.split(':')[1])
          const end_min = parseInt(slot.end.split(':')[0]) * 60 + parseInt(slot.end.split(':')[1])
          const occupied_start = 9 * 60 + 0
          const occupied_end = 10 * 60 + 30

          const overlaps = start_min < occupied_end && occupied_start < end_min
          expect(overlaps).toBe(false)
        }
      }
    })

    it('指定偏好开始时间时只排偏好时段（硬要求，不挪到其他整点）', () => {
      // preferred_start_hours 非空时，候选只生成这些时段；排满即止
      const student: Student = {
        ...mock_student,
        requirements: {
          ...mock_student.requirements,
          preferred_start_hours: ['14:00']
        }
      }

      const result = course_schedule({
        course: mock_course,
        student,
        teacher: mock_teacher,
        existing_slots: []
      })

      // 6h / 1.5h = 4 次，全部落在 14:00（不会静默挪到 15:00/16:00 等）
      expect(result.scheduled.length).toBe(4)
      for (const slot of result.scheduled) {
        expect(slot.start).toBe('14:00')
      }
      expect(result.conflicts.length).toBe(0)
    })

    it('偏好时段被占用时应记为冲突，不静默挪到其他时段', () => {
      // 偏好 09:00，但当天 09:00 已被占 → 不应静默排到 10:00 等，而是记冲突
      const student: Student = {
        ...mock_student,
        requirements: {
          ...mock_student.requirements,
          date_range: { start: '2026-07-20', end: '2026-07-20' },
          preferred_start_hours: ['09:00'],
          total_hours: 1.5,
          lesson_duration: 1.5
        }
      }
      const course: Course = { ...mock_course, total_hours: 1.5 }
      const occupied: ScheduleSlot[] = [
        {
          id: 'existing_1',
          course_id: 'course_existing',
          student_id: 'student_other',
          date: '2026-07-20',
          start: '09:00',
          end: '10:30',
          status: 'scheduled'
        }
      ]

      const result = course_schedule({
        course,
        student,
        teacher: mock_teacher,
        existing_slots: occupied
      })

      expect(result.scheduled.length).toBe(0)
      expect(result.conflicts.length).toBe(1)
    })

    it('应处理完全无解情况（候选为空）', () => {
      // 设置一个不在教师工作日的日期范围（仅周末）
      const student: Student = {
        ...mock_student,
        requirements: {
          ...mock_student.requirements,
          date_range: { start: '2026-07-25', end: '2026-07-26' } // 周六周日
        }
      }

      const request: ScheduleRequest = {
        course: mock_course,
        student,
        teacher: mock_teacher,
        existing_slots: []
      }

      const result = course_schedule(request)

      // 应全部进入 conflicts
      expect(result.scheduled.length).toBe(0)
      expect(result.conflicts.length).toBeGreaterThan(0)
      expect(result.conflicts[0].reason).toBe('teacher_overlap') // 兜底原因
    })

    it('应生成正确格式的 ScheduleSlot', () => {
      const request: ScheduleRequest = {
        course: mock_course,
        student: mock_student,
        teacher: mock_teacher,
        existing_slots: []
      }

      const result = course_schedule(request)

      // 验证每个 slot 的格式
      for (const slot of result.scheduled) {
        expect(slot).toHaveProperty('id')
        expect(slot).toHaveProperty('course_id')
        expect(slot).toHaveProperty('student_id')
        expect(slot).toHaveProperty('date')
        expect(slot).toHaveProperty('start')
        expect(slot).toHaveProperty('end')
        expect(slot).toHaveProperty('status')

        expect(slot.course_id).toBe('course_1')
        expect(slot.student_id).toBe('student_1')
        expect(slot.status).toBe('scheduled')

        // 验证时间格式 HH:MM
        expect(slot.start).toMatch(/^\d{2}:\d{2}$/)
        expect(slot.end).toMatch(/^\d{2}:\d{2}$/)

        // 验证日期格式 YYYY-MM-DD
        expect(slot.date).toMatch(/^\d{4}-\d{2}-\d{2}$/)

        // 验证 id 是 UUID 格式
        expect(slot.id).toMatch(/^[a-f0-9-]{36}$/)
      }
    })

    it('应按日期时间升序排课', () => {
      const request: ScheduleRequest = {
        course: mock_course,
        student: mock_student,
        teacher: mock_teacher,
        existing_slots: []
      }

      const result = course_schedule(request)

      // 验证排课按日期时间升序
      for (let i = 1; i < result.scheduled.length; i++) {
        const prev = result.scheduled[i - 1]
        const curr = result.scheduled[i]

        const prev_date_time = prev.date + prev.start
        const curr_date_time = curr.date + curr.start

        expect(prev_date_time <= curr_date_time).toBe(true)
      }
    })

    it('应处理边界情况：课时数为 0', () => {
      const course: Course = {
        ...mock_course,
        total_hours: 0
      }

      const request: ScheduleRequest = {
        course,
        student: mock_student,
        teacher: mock_teacher,
        existing_slots: []
      }

      const result = course_schedule(request)
      expect(result.scheduled.length).toBe(0)
    })

    it('应处理边界情况：课时数刚好为整数倍', () => {
      // 4.5 小时 / 1.5 小时 = 3 次整
      const course: Course = {
        ...mock_course,
        total_hours: 4.5
      }

      const request: ScheduleRequest = {
        course,
        student: mock_student,
        teacher: mock_teacher,
        existing_slots: []
      }

      const result = course_schedule(request)
      expect(result.scheduled.length).toBe(3)
    })

    it('应保证同一学生每天最多排一次课', () => {
      // 设置一个较小的日期范围，使得需要排课次数 > 可用天数
      const student: Student = {
        ...mock_student,
        requirements: {
          ...mock_student.requirements,
          date_range: { start: '2026-07-20', end: '2026-07-22' }, // 仅 3 天
          total_hours: 9, // 9 / 1.5 = 6 次课 > 3 天
          lesson_duration: 1.5,
          daily_rest: ['22:00', '23:00'] // 休息时间在工作时间之外，避免优先命中 student_rest
        }
      }

      const course: Course = {
        ...mock_course,
        total_hours: 9
      }

      const request: ScheduleRequest = {
        course,
        student,
        teacher: mock_teacher,
        existing_slots: []
      }

      const result = course_schedule(request)

      // 验证：同一学生的任意两 slot 的 date 必不同
      const dates = result.scheduled.map(s => s.date)
      const unique_dates = new Set(dates)
      expect(unique_dates.size).toBe(dates.length)

      // 验证：排不下的课时进入 conflicts，reason 为 student_daily_limit
      expect(result.conflicts.length).toBeGreaterThan(0)
      expect(result.conflicts[0].reason).toBe('student_daily_limit')
    })

    it('应生成正确数量的冲突（N 节排不下 → N 个 conflict）', () => {
      // 设置一个极小的日期范围（仅 1 天），需要排多次课
      const student: Student = {
        ...mock_student,
        requirements: {
          ...mock_student.requirements,
          date_range: { start: '2026-07-20', end: '2026-07-20' }, // 仅 1 天
          total_hours: 6, // 6 / 1.5 = 4 次课，但只能排 1 次
          lesson_duration: 1.5,
          daily_rest: ['22:00', '23:00'] // 休息时间在工作时间之外
        }
      }

      const course: Course = {
        ...mock_course,
        total_hours: 6
      }

      const request: ScheduleRequest = {
        course,
        student,
        teacher: mock_teacher,
        existing_slots: []
      }

      const result = course_schedule(request)

      // 应排 4 次，只能排 1 次，产生 3 个冲突
      expect(result.scheduled.length).toBe(1)
      expect(result.conflicts.length).toBe(3)

      // 所有冲突的 reason 应为 student_daily_limit
      for (const conflict of result.conflicts) {
        expect(conflict.reason).toBe('student_daily_limit')
        expect(conflict.attempted_date).toBeDefined()
        expect(conflict.attempted_start).toBeDefined()
      }
    })

    it('应正确记录冲突的实际尝试位置', () => {
      // 预先排一门课，使得后续排课受限
      const occupied: ScheduleSlot[] = [
        {
          id: 'existing_1',
          course_id: 'course_existing',
          student_id: 'student_1',
          date: '2026-07-20',
          start: '09:00',
          end: '10:30',
          status: 'scheduled'
        }
      ]

      // 设置需要排多次课
      const student: Student = {
        ...mock_student,
        requirements: {
          ...mock_student.requirements,
          date_range: { start: '2026-07-20', end: '2026-07-20' }, // 仅 1 天
          total_hours: 6, // 4 次课
          lesson_duration: 1.5,
          daily_rest: ['22:00', '23:00'] // 休息时间在工作时间之外
        }
      }

      const course: Course = {
        ...mock_course,
        total_hours: 6
      }

      const request: ScheduleRequest = {
        course,
        student,
        teacher: mock_teacher,
        existing_slots: occupied
      }

      const result = course_schedule(request)

      // 由于已有排课和每天一次约束，应产生冲突
      expect(result.conflicts.length).toBeGreaterThan(0)

      // 验证冲突记录了正确的尝试位置
      const first_conflict = result.conflicts[0]
      expect(first_conflict.attempted_date).toBe('2026-07-20')
      expect(first_conflict.reason).toBe('student_daily_limit')
    })

    it('多节偏好时段全被占时，冲突尝试位应分布在多个日期（不塌缩到同一天）', () => {
      // 偏好 08:00（硬要求），范围 2026-07-20(周一)~07-24(周五) 共 5 个工作日；
      // 另一学生已占满每天 08:00–09:00 → 5 节全排不下。
      // 回归：旧实现每轮都记 last_candidate（最后一天 07-24），5 个冲突全同日；
      //       新实现按轮次轮转，尝试位应分布在 07-20..07-24 五个不同日期。
      const student: Student = {
        ...mock_student,
        requirements: {
          ...mock_student.requirements,
          date_range: { start: '2026-07-20', end: '2026-07-24' },
          preferred_start_hours: ['08:00'],
          total_hours: 5,
          lesson_duration: 1
        }
      }
      const course: Course = { ...mock_course, total_hours: 5, lesson_duration: 1 }
      const occupied: ScheduleSlot[] = []
      for (let d = 20; d <= 24; d++) {
        occupied.push({
          id: `occ-${d}`,
          course_id: 'course_other',
          student_id: 'student_other',
          date: `2026-07-${String(d).padStart(2, '0')}`,
          start: '08:00',
          end: '09:00',
          status: 'scheduled'
        })
      }

      const result = course_schedule({
        course,
        student,
        teacher: mock_teacher,
        existing_slots: occupied
      })

      expect(result.scheduled.length).toBe(0)
      expect(result.conflicts.length).toBe(5)
      const dates = result.conflicts.map(c => c.attempted_date)
      expect(new Set(dates).size).toBe(5) // 五个不同日期，非全部塌缩到同一天
      expect(dates).toEqual([
        '2026-07-20', '2026-07-21', '2026-07-22', '2026-07-23', '2026-07-24'
      ])
    })
  })
})
