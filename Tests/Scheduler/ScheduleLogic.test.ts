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
  conflict_detect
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
        preferred_slots: []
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
  })
})
