// StagingGroup 单元测试：暂存卡按学生堆叠分组

import { describe, it, expect } from 'vitest'
import { group_slots_by_student } from '../../Renderer/Lib/StagingGroup'
import type { ScheduleSlot } from '../../Shared/Types'

function slot(id: string, student_id: string): ScheduleSlot {
  return {
    id,
    course_id: 'c1',
    student_id,
    date: '2026-07-17',
    start: '08:00',
    end: '09:00',
    status: 'staged'
  }
}

describe('group_slots_by_student', () => {
  it('空数组返回空', () => {
    expect(group_slots_by_student([])).toEqual([])
  })

  it('同一学生的多张卡合并为一组', () => {
    const groups = group_slots_by_student([slot('1', 'a'), slot('2', 'a'), slot('3', 'a')])
    expect(groups).toHaveLength(1)
    expect(groups[0].student_id).toBe('a')
    expect(groups[0].slots.map(s => s.id)).toEqual(['1', '2', '3'])
  })

  it('不同学生各自成组', () => {
    const groups = group_slots_by_student([slot('1', 'a'), slot('2', 'b'), slot('3', 'a')])
    expect(groups).toHaveLength(2)
    expect(groups.map(g => g.student_id)).toEqual(['a', 'b'])
    expect(groups[0].slots).toHaveLength(2)
    expect(groups[1].slots).toHaveLength(1)
  })

  it('保留首次出现顺序', () => {
    const groups = group_slots_by_student([slot('1', 'b'), slot('2', 'a'), slot('3', 'b')])
    expect(groups.map(g => g.student_id)).toEqual(['b', 'a'])
  })

  it('代表卡为组内首张', () => {
    const groups = group_slots_by_student([slot('2', 'a'), slot('5', 'a')])
    expect(groups[0].slots[0].id).toBe('2')
  })

  it('不修改输入数组', () => {
    const input = [slot('1', 'a'), slot('2', 'b')]
    group_slots_by_student(input)
    expect(input).toHaveLength(2)
    expect(input[0].id).toBe('1')
  })
})
