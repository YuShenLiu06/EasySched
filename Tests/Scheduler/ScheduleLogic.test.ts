// ScheduleLogic 单元测试
// 测试时间函数与冲突检测逻辑

import { describe, it, expect } from 'vitest'
import {
  time_to_minutes,
  minutes_to_time,
  time_overlap,
  date_weekday,
  in_date_range,
  in_rest_overlap,
  conflict_detect,
  overlap_detect,
  is_unavailable
} from '../../Shared/ScheduleLogic'
import type { ScheduleSlot, TeacherProfile, Student } from '../../Shared/Types'

describe('ScheduleLogic', () => {
  describe('time_to_minutes', () => {
    it('应将 "00:00" 转换为 0', () => {
      expect(time_to_minutes('00:00')).toBe(0)
    })

    it('应将 "14:30" 转换为 870', () => {
      expect(time_to_minutes('14:30')).toBe(870)
    })

    it('应将 "23:59" 转换为 1439', () => {
      expect(time_to_minutes('23:59')).toBe(1439)
    })

    it('应将 "08:00" 转换为 480', () => {
      expect(time_to_minutes('08:00')).toBe(480)
    })

    it('应将 "20:00" 转换为 1200', () => {
      expect(time_to_minutes('20:00')).toBe(1200)
    })
  })

  describe('minutes_to_time', () => {
    it('应将 0 转换为 "00:00"', () => {
      expect(minutes_to_time(0)).toBe('00:00')
    })

    it('应将 870 转换为 "14:30"', () => {
      expect(minutes_to_time(870)).toBe('14:30')
    })

    it('应将 1439 转换为 "23:59"', () => {
      expect(minutes_to_time(1439)).toBe('23:59')
    })

    it('应将 480 转换为 "08:00"', () => {
      expect(minutes_to_time(480)).toBe('08:00')
    })

    it('应将 1200 转换为 "20:00"', () => {
      expect(minutes_to_time(1200)).toBe('20:00')
    })
  })

  describe('time_overlap', () => {
    it('应检测完全重叠的时段', () => {
      // [10:00, 12:00) 与 [10:00, 12:00) 完全重叠
      expect(time_overlap('10:00', '12:00', '10:00', '12:00')).toBe(true)
    })

    it('应检测部分重叠的时段', () => {
      // [10:00, 12:00) 与 [11:00, 13:00) 部分重叠
      expect(time_overlap('10:00', '12:00', '11:00', '13:00')).toBe(true)
    })

    it('应检测包含关系的时段', () => {
      // [09:00, 15:00) 包含 [10:00, 12:00)
      expect(time_overlap('09:00', '15:00', '10:00', '12:00')).toBe(true)
    })

    it('应检测相邻但不重叠的时段（左闭右开）', () => {
      // [10:00, 12:00) 与 [12:00, 14:00) 相邻但不重叠
      expect(time_overlap('10:00', '12:00', '12:00', '14:00')).toBe(false)
    })

    it('应检测完全不重叠的时段', () => {
      // [08:00, 10:00) 与 [14:00, 16:00) 完全不重叠
      expect(time_overlap('08:00', '10:00', '14:00', '16:00')).toBe(false)
    })

    it('应处理边界情况：零时长时段', () => {
      // [10:00, 10:00) 零时段，不应与任何时段重叠
      expect(time_overlap('10:00', '10:00', '10:00', '12:00')).toBe(false)
    })
  })

  describe('date_weekday', () => {
    it('应将 2026-07-20（周一）转换为 1', () => {
      expect(date_weekday('2026-07-20')).toBe(1)
    })

    it('应将 2026-07-21（周二）转换为 2', () => {
      expect(date_weekday('2026-07-21')).toBe(2)
    })

    it('应将 2026-07-22（周三）转换为 3', () => {
      expect(date_weekday('2026-07-22')).toBe(3)
    })

    it('应将 2026-07-23（周四）转换为 4', () => {
      expect(date_weekday('2026-07-23')).toBe(4)
    })

    it('应将 2026-07-24（周五）转换为 5', () => {
      expect(date_weekday('2026-07-24')).toBe(5)
    })

    it('应将 2026-07-25（周六）转换为 6', () => {
      expect(date_weekday('2026-07-25')).toBe(6)
    })

    it('应将 2026-07-26（周日）转换为 7', () => {
      expect(date_weekday('2026-07-26')).toBe(7)
    })

    it('应正确处理 2024-02-12（周一）', () => {
      expect(date_weekday('2024-02-12')).toBe(1)
    })

    it('应正确处理 2024-02-13（周二）', () => {
      expect(date_weekday('2024-02-13')).toBe(2)
    })
  })

  describe('in_date_range', () => {
    it('应检测日期在范围内', () => {
      expect(in_date_range('2026-07-15', { start: '2026-07-01', end: '2026-07-31' })).toBe(
        true
      )
    })

    it('应检测日期等于起始边界', () => {
      expect(in_date_range('2026-07-01', { start: '2026-07-01', end: '2026-07-31' })).toBe(
        true
      )
    })

    it('应检测日期等于结束边界', () => {
      expect(in_date_range('2026-07-31', { start: '2026-07-01', end: '2026-07-31' })).toBe(
        true
      )
    })

    it('应检测日期在范围外（早于起始）', () => {
      expect(in_date_range('2026-06-30', { start: '2026-07-01', end: '2026-07-31' })).toBe(
        false
      )
    })

    it('应检测日期在范围外（晚于结束）', () => {
      expect(in_date_range('2026-08-01', { start: '2026-07-01', end: '2026-07-31' })).toBe(
        false
      )
    })
  })

  describe('in_rest_overlap', () => {
    it('应检测课程与休息时间相交', () => {
      // 课程 [11:30, 13:00) 与休息 [12:00, 13:30) 相交
      expect(in_rest_overlap('11:30', '13:00', ['12:00', '13:30'])).toBe(true)
    })

    it('应检测课程完全在休息时间内', () => {
      // 课程 [12:30, 13:00) 完全在休息 [12:00, 13:30) 内
      expect(in_rest_overlap('12:30', '13:00', ['12:00', '13:30'])).toBe(true)
    })

    it('应检测课程包含休息时间', () => {
      // 课程 [11:00, 14:00) 包含休息 [12:00, 13:00)
      expect(in_rest_overlap('11:00', '14:00', ['12:00', '13:00'])).toBe(true)
    })

    it('应检测课程与休息时间相邻（左闭右开）', () => {
      // 课程 [10:00, 12:00) 与休息 [12:00, 13:00) 相邻，不重叠
      expect(in_rest_overlap('10:00', '12:00', ['12:00', '13:00'])).toBe(false)
    })

    it('应检测课程与休息时间完全不重叠', () => {
      // 课程 [08:00, 10:00) 与休息 [12:00, 13:00) 不重叠
      expect(in_rest_overlap('08:00', '10:00', ['12:00', '13:00'])).toBe(false)
    })
  })

  describe('conflict_detect', () => {
    const mock_teacher: TeacherProfile = {
      workdays: [1, 2, 3, 4, 5],
      daily_start: '08:00',
      daily_end: '20:00',
      daily_rest: ['12:00', '13:30']
    }

    const mock_student: Student = {
      id: 'student_1',
      name: '张三',
      contacts: [],
      requirements: {
        date_range: { start: '2026-07-20', end: '2026-07-31' },
        daily_rest: ['18:00', '19:00'],
        total_hours: 10,
        lesson_duration: 1.5,
        preferred_start_hours: [],
        unavailable_periods: []
      },
      created_at: '2026-07-16T00:00:00.000Z'
    }

    const existing_slots: ScheduleSlot[] = []

    it('应检测教师非工作日冲突', () => {
      // 2026-07-26 是周日（day=7）
      const result = conflict_detect(
        { date: '2026-07-26', start: '10:00', end: '11:30', student_id: 'student_1' },
        existing_slots,
        mock_teacher,
        mock_student
      )
      expect(result).toBe('teacher_unavailable')
    })

    it('应检测教师非工作时间冲突（早于开始时间）', () => {
      const result = conflict_detect(
        { date: '2026-07-21', start: '07:00', end: '08:30', student_id: 'student_1' },
        existing_slots,
        mock_teacher,
        mock_student
      )
      expect(result).toBe('teacher_unavailable')
    })

    it('应检测教师非工作时间冲突（晚于结束时间）', () => {
      const result = conflict_detect(
        { date: '2026-07-21', start: '19:30', end: '21:00', student_id: 'student_1' },
        existing_slots,
        mock_teacher,
        mock_student
      )
      expect(result).toBe('teacher_unavailable')
    })

    it('应检测教师休息时间冲突', () => {
      const result = conflict_detect(
        { date: '2026-07-21', start: '11:30', end: '13:00', student_id: 'student_1' },
        existing_slots,
        mock_teacher,
        mock_student
      )
      expect(result).toBe('teacher_unavailable')
    })

    it('应检测学生日期范围外冲突（早于起始）', () => {
      // 2026-07-17 是周五（工作日），但在学生日期范围外
      const result = conflict_detect(
        { date: '2026-07-17', start: '10:00', end: '11:30', student_id: 'student_1' },
        existing_slots,
        mock_teacher,
        mock_student
      )
      expect(result).toBe('student_out_of_range')
    })

    it('应检测学生日期范围外冲突（晚于结束）', () => {
      // 2026-08-03 是周一（工作日），但在学生日期范围外
      const result = conflict_detect(
        { date: '2026-08-03', start: '10:00', end: '11:30', student_id: 'student_1' },
        existing_slots,
        mock_teacher,
        mock_student
      )
      expect(result).toBe('student_out_of_range')
    })

    it('应检测学生休息时间冲突', () => {
      const result = conflict_detect(
        { date: '2026-07-21', start: '17:30', end: '18:30', student_id: 'student_1' },
        existing_slots,
        mock_teacher,
        mock_student
      )
      expect(result).toBe('student_rest')
    })

    it('应检测同学生时间重叠冲突', () => {
      const occupied: ScheduleSlot[] = [
        {
          id: 'slot_1',
          course_id: 'course_1',
          student_id: 'student_1',
          date: '2026-07-21',
          start: '09:00',
          end: '10:30',
          status: 'scheduled'
        }
      ]

      const result = conflict_detect(
        // 10:00-11:30 与 09:00-10:30 有重叠（10:00-10:30），且不与教师休息时间重叠
        { date: '2026-07-21', start: '10:00', end: '11:30', student_id: 'student_1' },
        occupied,
        mock_teacher,
        mock_student
      )
      expect(result).toBe('student_overlap')
    })

    it('应检测教师全局时间重叠冲突（不同学生）', () => {
      const occupied: ScheduleSlot[] = [
        {
          id: 'slot_1',
          course_id: 'course_1',
          student_id: 'student_2',
          date: '2026-07-21',
          start: '09:00',
          end: '10:30',
          status: 'scheduled'
        }
      ]

      const result = conflict_detect(
        // 10:00-11:30 与 09:00-10:30 有重叠（10:00-10:30），且不与教师休息时间重叠
        { date: '2026-07-21', start: '10:00', end: '11:30', student_id: 'student_1' },
        occupied,
        mock_teacher,
        mock_student
      )
      expect(result).toBe('teacher_overlap')
    })

    it('应在无冲突时返回 null', () => {
      const result = conflict_detect(
        { date: '2026-07-21', start: '09:00', end: '10:30', student_id: 'student_1' },
        existing_slots,
        mock_teacher,
        mock_student
      )
      expect(result).toBe(null)
    })

    it('应允许不同学生同一天不同时段上课', () => {
      const occupied: ScheduleSlot[] = [
        {
          id: 'slot_1',
          course_id: 'course_1',
          student_id: 'student_2',
          date: '2026-07-21',
          start: '09:00',
          end: '10:30',
          status: 'scheduled'
        }
      ]

      const result = conflict_detect(
        { date: '2026-07-21', start: '10:30', end: '12:00', student_id: 'student_1' },
        occupied,
        mock_teacher,
        mock_student
      )
      expect(result).toBe(null)
    })

    it('应检测同学生同日不同时段（每天一次约束）', () => {
      const occupied: ScheduleSlot[] = [
        {
          id: 'slot_1',
          course_id: 'course_1',
          student_id: 'student_1',
          date: '2026-07-21',
          start: '09:00',
          end: '10:30',
          status: 'scheduled'
        }
      ]

      const result = conflict_detect(
        // 同一天，不同时段（14:00-15:30），不与 09:00-10:30 时间重叠
        { date: '2026-07-21', start: '14:00', end: '15:30', student_id: 'student_1' },
        occupied,
        mock_teacher,
        mock_student
      )
      expect(result).toBe('student_daily_limit')
    })

    it('应检测学生不可上课（整日不可用）', () => {
      const student: Student = {
        ...mock_student,
        requirements: {
          ...mock_student.requirements,
          unavailable_periods: [
            { date_range: { start: '2026-07-21', end: '2026-07-21' } } // 整日不可用
          ]
        }
      }

      const result = conflict_detect(
        { date: '2026-07-21', start: '09:00', end: '10:30', student_id: 'student_1' },
        existing_slots,
        mock_teacher,
        student
      )
      expect(result).toBe('student_unavailable')
    })

    it('应检测学生不可上课（指定时段不可用）', () => {
      const student: Student = {
        ...mock_student,
        requirements: {
          ...mock_student.requirements,
          unavailable_periods: [
            {
              date_range: { start: '2026-07-20', end: '2026-07-31' },
              time_range: ['14:00', '18:00'] as [string, string] // 每日 14:00-18:00 不可用
            }
          ]
        }
      }

      const result = conflict_detect(
        { date: '2026-07-21', start: '15:00', end: '16:30', student_id: 'student_1' },
        existing_slots,
        mock_teacher,
        student
      )
      expect(result).toBe('student_unavailable')
    })

    it('应允许学生在不可用时段之外上课', () => {
      const student: Student = {
        ...mock_student,
        requirements: {
          ...mock_student.requirements,
          unavailable_periods: [
            {
              date_range: { start: '2026-07-20', end: '2026-07-31' },
              time_range: ['14:00', '18:00'] as [string, string]
            }
          ]
        }
      }

      const result = conflict_detect(
        { date: '2026-07-21', start: '09:00', end: '10:30', student_id: 'student_1' },
        existing_slots,
        mock_teacher,
        student
      )
      expect(result).toBe(null)
    })
  })

  describe('overlap_detect', () => {
    // overlap_detect 仅判时间重叠（硬冲突），忽略软约束；不受 conflict_detect「首个命中」顺序影响。
    // 调用方已排除目标自身（见 MainSchedule.check_conflict 的 slot_list.filter）。
    const slot = (overrides: Partial<ScheduleSlot> = {}): ScheduleSlot => ({
      id: 'base',
      course_id: 'course_1',
      student_id: 'student_1',
      date: '2026-07-21',
      start: '10:00',
      end: '11:30',
      status: 'scheduled',
      ...overrides
    })
    const target = {
      date: '2026-07-21',
      start: '10:00',
      end: '11:30',
      student_id: 'student_1'
    }

    it('无重叠时返回 null（相邻不重叠）', () => {
      const existing: ScheduleSlot[] = [
        slot({ id: 'a', student_id: 'student_2', start: '09:00', end: '10:00' })
      ]
      expect(overlap_detect(target, existing)).toBe(null)
    })

    it('同学生同日时间重叠返回 student_overlap', () => {
      const existing: ScheduleSlot[] = [
        slot({ id: 'a', student_id: 'student_1', start: '09:00', end: '10:30' })
      ]
      expect(overlap_detect(target, existing)).toBe('student_overlap')
    })

    it('不同学生同日时间重叠返回 teacher_overlap', () => {
      const existing: ScheduleSlot[] = [
        slot({ id: 'a', student_id: 'student_2', start: '09:00', end: '10:30' })
      ]
      expect(overlap_detect(target, existing)).toBe('teacher_overlap')
    })

    it('不同日（即便时间相同）不视为重叠', () => {
      const existing: ScheduleSlot[] = [
        slot({ id: 'a', student_id: 'student_2', date: '2026-07-22', start: '10:00', end: '11:30' })
      ]
      expect(overlap_detect(target, existing)).toBe(null)
    })

    it('同日分离时段不重叠', () => {
      const existing: ScheduleSlot[] = [
        slot({ id: 'a', student_id: 'student_2', start: '14:00', end: '15:30' })
      ]
      expect(overlap_detect(target, existing)).toBe(null)
    })

    it('回归用例：同学生当天已有不重叠 slot + 与另一学生重叠 → 仍返回 teacher_overlap（不被 student_daily_limit 遮蔽）', () => {
      // 1de38fb 回归的核心场景：conflict_detect 会先命中 student_daily_limit（同学生当天已排）
      // 而漏掉真正的跨学生时间重叠。overlap_detect 必须命中 teacher_overlap。
      const existing: ScheduleSlot[] = [
        slot({ id: 'own', student_id: 'student_1', start: '09:00', end: '09:30' }),
        slot({ id: 'other', student_id: 'student_2', start: '10:30', end: '12:00' })
      ]
      expect(overlap_detect(target, existing)).toBe('teacher_overlap')
    })
  })

  describe('is_unavailable', () => {
    it('应检测整日不可用', () => {
      const periods = [
        { date_range: { start: '2026-07-21', end: '2026-07-21' } }
      ]
      expect(is_unavailable('2026-07-21', '09:00', '10:30', periods)).toBe(true)
    })

    it('应检测指定时段不可用', () => {
      const periods = [
        {
          date_range: { start: '2026-07-20', end: '2026-07-31' },
          time_range: ['14:00', '18:00'] as [string, string]
        }
      ]
      expect(is_unavailable('2026-07-21', '15:00', '16:30', periods)).toBe(true)
    })

    it('应允许时段与不可用时段不相交', () => {
      const periods = [
        {
          date_range: { start: '2026-07-20', end: '2026-07-31' },
          time_range: ['14:00', '18:00'] as [string, string]
        }
      ]
      expect(is_unavailable('2026-07-21', '09:00', '10:30', periods)).toBe(false)
    })

    it('应处理空不可用列表', () => {
      expect(is_unavailable('2026-07-21', '09:00', '10:30', [])).toBe(false)
    })

    it('应检测日期不在不可用范围内', () => {
      const periods = [
        {
          date_range: { start: '2026-07-25', end: '2026-07-26' },
          time_range: ['14:00', '18:00'] as [string, string]
        }
      ]
      expect(is_unavailable('2026-07-21', '15:00', '16:30', periods)).toBe(false)
    })

    it('应检测时段边界相交（左闭右开）', () => {
      const periods = [
        {
          date_range: { start: '2026-07-20', end: '2026-07-31' },
          time_range: ['14:00', '18:00'] as [string, string]
        }
      ]
      // 18:00 正好是结束时间，左闭右开不相交
      expect(is_unavailable('2026-07-21', '18:00', '19:30', periods)).toBe(false)
      // 13:59 相交
      expect(is_unavailable('2026-07-21', '13:00', '14:01', periods)).toBe(true)
    })
  })
})
