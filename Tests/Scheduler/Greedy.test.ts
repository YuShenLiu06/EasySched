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
        preferred_slots: []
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

    it('应优先使用学生优先时段', () => {
      // 设置优先时段为周二 14:00-18:00
      const student: Student = {
        ...mock_student,
        requirements: {
          ...mock_student.requirements,
          preferred_slots: [
            { day: 2, start: '14:00', end: '18:00' }
          ]
        }
      }

      const request: ScheduleRequest = {
        course: mock_course,
        student,
        teacher: mock_teacher,
        existing_slots: []
      }

      const result = course_schedule(request)

      // 验证周二（2026-07-21）的课程尽可能在 14:00-18:00
      const tuesday_slots = result.scheduled.filter(s => s.date === '2026-07-21')

      // 如果周二有排课，应在优先时段内
      for (const slot of tuesday_slots) {
        const start_min = parseInt(slot.start.split(':')[0]) * 60 + parseInt(slot.start.split(':')[1])
        const pref_start = 14 * 60
        const pref_end = 18 * 60

        // 时段应与优先时段相交
        const in_preferred = start_min >= pref_start && start_min < pref_end
        if (tuesday_slots.length > 0) {
          // 至少部分在优先时段内
          expect(in_preferred || slot.end <= '18:00').toBe(true)
        }
      }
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
  })
})
