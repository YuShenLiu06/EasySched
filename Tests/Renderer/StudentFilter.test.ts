// StudentFilter 单元测试：学生姓名联想过滤纯函数（StudentPicker 共用）

import { describe, it, expect } from 'vitest'
import { filter_students_by_name } from '../../Renderer/Lib/StudentFilter'
import type { Student } from '../../Shared/Types'

function make_student(id: string, name: string): Student {
  return {
    id,
    name,
    contacts: [],
    requirements: {
      date_range: { start: '2026-01-01', end: '2026-12-31' },
      daily_rest: ['12:00', '13:30'],
      total_hours: 10,
      lesson_duration: 1,
      preferred_start_hours: [],
      unavailable_periods: []
    },
    created_at: '2026-01-01T00:00:00.000Z'
  }
}

const students = [
  make_student('1', '张三'),
  make_student('2', '张伟'),
  make_student('3', '李四'),
  make_student('4', '王小明')
]

describe('filter_students_by_name', () => {
  it('空查询返回全部学生', () => {
    expect(filter_students_by_name(students, '')).toHaveLength(4)
  })

  it('按姓名子串匹配', () => {
    const result = filter_students_by_name(students, '张')
    expect(result.map(s => s.name)).toEqual(['张三', '张伟'])
  })

  it('大小写不敏感', () => {
    const list = [make_student('a', 'Alice'), make_student('b', 'Bob')]
    expect(filter_students_by_name(list, 'ali')).toHaveLength(1)
    expect(filter_students_by_name(list, 'ALICE')[0].name).toBe('Alice')
  })

  it('忽略查询首尾空格', () => {
    expect(filter_students_by_name(students, '  李四  ')).toHaveLength(1)
  })

  it('无匹配返回空数组', () => {
    expect(filter_students_by_name(students, '不存在')).toEqual([])
  })

  it('返回新数组，不修改原列表', () => {
    const result = filter_students_by_name(students, '张')
    expect(result).not.toBe(students)
    expect(students).toHaveLength(4)
  })
})
