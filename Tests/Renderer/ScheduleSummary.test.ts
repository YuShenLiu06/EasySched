// ScheduleSummary 单元测试：已排课程合并展示
//  - 同日相邻时段合并
//  - 跨日相同时段：周规律 → 每周X、Y；否则 → 具体日期压缩列表

import { describe, it, expect } from 'vitest'
import type { ScheduleSlot } from '@shared/Types'
import {
  summarize_schedule,
  format_recurring,
  format_date_list,
  type ScheduleSummaryRow,
} from '../../Renderer/Lib/ScheduleSummary'

type DayRow = Extract<ScheduleSummaryRow, { kind: 'day' }>

// 构造一个已排(scheduled)课时
function slot(date: string, start: string, end: string, id?: string): ScheduleSlot {
  return {
    id: id ?? `${date}-${start}`,
    course_id: 'c1',
    student_id: 's1',
    date,
    start,
    end,
    status: 'scheduled',
  }
}

// 2026 年 weekday 参考（UTC）：08-01=周六(6) 08-02=周日(7) 08-03=周一(1)
//  08-05=周三(3) 08-08=周六 08-09=周日 08-10=周一 08-15=周六 08-16=周日 08-17=周一

describe('summarize_schedule', () => {
  it('空数组返回空', () => {
    expect(summarize_schedule([])).toEqual([])
  })

  it('单节课 → 单日单段', () => {
    const rows = summarize_schedule([slot('2026-08-01', '08:00', '09:00')])
    expect(rows).toEqual([
      { kind: 'day', date: '2026-08-01', spans: [{ start: '08:00', end: '09:00' }] },
    ])
  })

  it('同日连续多节 → 合并为一段', () => {
    const rows = summarize_schedule([
      slot('2026-08-01', '08:00', '10:00'),
      slot('2026-08-01', '10:00', '12:00'),
      slot('2026-08-01', '12:00', '14:00'),
    ])
    expect((rows[0] as DayRow).spans).toEqual([{ start: '08:00', end: '14:00' }])
  })

  it('同日有间隔 → 保留两段', () => {
    const rows = summarize_schedule([
      slot('2026-08-01', '08:00', '10:00'),
      slot('2026-08-01', '13:00', '15:00'),
    ])
    expect((rows[0] as DayRow).spans).toEqual([
      { start: '08:00', end: '10:00' },
      { start: '13:00', end: '15:00' },
    ])
  })

  it('周末型(周六+周日, 多周) → weekly 每周六、周日', () => {
    const rows = summarize_schedule([
      slot('2026-08-01', '08:00', '09:00'),
      slot('2026-08-02', '08:00', '09:00'),
      slot('2026-08-08', '08:00', '09:00'),
      slot('2026-08-09', '08:00', '09:00'),
      slot('2026-08-15', '08:00', '09:00'),
      slot('2026-08-16', '08:00', '09:00'),
    ])
    expect(rows).toEqual([
      { kind: 'weekly', weekdays: [6, 7], span: { start: '08:00', end: '09:00' }, first: '2026-08-01' },
    ])
    const weekly = rows[0] as Extract<ScheduleSummaryRow, { kind: 'weekly' }>
    expect(format_recurring(weekly.weekdays)).toBe('每周六、周日')
  })

  it('单 weekday 每周(周一 ×3) → weekly 每周一', () => {
    const rows = summarize_schedule([
      slot('2026-08-03', '08:00', '09:00'),
      slot('2026-08-10', '08:00', '09:00'),
      slot('2026-08-17', '08:00', '09:00'),
    ])
    expect(rows).toEqual([
      { kind: 'weekly', weekdays: [1], span: { start: '08:00', end: '09:00' }, first: '2026-08-03' },
    ])
  })

  it('两周同一 weekday(相隔 7 天 ×2) → weekly', () => {
    const rows = summarize_schedule([
      slot('2026-08-01', '08:00', '09:00'), // 周六
      slot('2026-08-08', '08:00', '09:00'), // 周六
    ])
    expect(rows[0]).toMatchObject({ kind: 'weekly', weekdays: [6] })
  })

  it('两个连续日(跨度 <7) → 不算每周，走 dates 列表', () => {
    const rows = summarize_schedule([
      slot('2026-08-01', '08:00', '09:00'),
      slot('2026-08-02', '08:00', '09:00'),
    ])
    expect(rows[0]).toMatchObject({ kind: 'dates' })
  })

  it('一次性聚集(16-19、21、23) → dates，带月份压缩为 8月 16-19、21、23', () => {
    const dates = ['2026-08-16', '2026-08-17', '2026-08-18', '2026-08-19', '2026-08-21', '2026-08-23']
    const rows = summarize_schedule(dates.map(d => slot(d, '08:00', '09:00')))
    expect(rows).toHaveLength(1)
    const dates_row = rows[0] as Extract<ScheduleSummaryRow, { kind: 'dates' }>
    expect(dates_row.kind).toBe('dates')
    expect(format_date_list(dates_row.dates)).toBe('8月 16-19、21、23')
  })

  it('跨月 dates → 按月分组，每月一行带月份', () => {
    const dates = ['2026-08-30', '2026-09-02', '2026-09-05']
    const rows = summarize_schedule(dates.map(d => slot(d, '08:00', '09:00')))
    const dates_row = rows[0] as Extract<ScheduleSummaryRow, { kind: 'dates' }>
    expect(format_date_list(dates_row.dates)).toBe('8月 30\n9月 2、5')
  })

  it('缺一周的周末 → 不成 weekly，走 dates', () => {
    const rows = summarize_schedule([
      slot('2026-08-02', '08:00', '09:00'), // 周日
      slot('2026-08-09', '08:00', '09:00'), // 周日
      slot('2026-08-23', '08:00', '09:00'), // 周日（缺 08-16）
    ])
    expect(rows[0].kind).toBe('dates')
  })

  it('weekly 行与单日行混合，按起始日期排序', () => {
    const rows = summarize_schedule([
      slot('2026-08-01', '08:00', '09:00'),
      slot('2026-08-02', '08:00', '09:00'),
      slot('2026-08-08', '08:00', '09:00'),
      slot('2026-08-09', '08:00', '09:00'), // 周末 → weekly 08-01 起
      slot('2026-07-17', '14:00', '16:00'), // 独立单日（更早）
    ])
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ kind: 'day', date: '2026-07-17' })
    expect(rows[1]).toMatchObject({ kind: 'weekly', first: '2026-08-01' })
  })

  it('不修改入参数组', () => {
    const input = [slot('2026-08-01', '08:00', '10:00'), slot('2026-08-01', '10:00', '12:00')]
    const snapshot = JSON.parse(JSON.stringify(input))
    summarize_schedule(input)
    expect(input).toEqual(snapshot)
  })
})

describe('format_recurring', () => {
  it('单 weekday', () => {
    expect(format_recurring([6])).toBe('每周六')
  })
  it('多 weekday 按序', () => {
    expect(format_recurring([1, 3, 5])).toBe('每周一、周三、周五')
  })
  it('全周 → 每天', () => {
    expect(format_recurring([1, 2, 3, 4, 5, 6, 7])).toBe('每天')
  })
})

describe('format_date_list', () => {
  it('单日', () => {
    expect(format_date_list(['2026-08-05'])).toBe('8月 5')
  })
  it('连续段 + 单日混排', () => {
    expect(format_date_list(['2026-08-16', '2026-08-17', '2026-08-18', '2026-08-21'])).toBe('8月 16-18、21')
  })
  it('跨月 → 每月一行，换行分隔', () => {
    expect(format_date_list(['2026-07-30', '2026-07-31', '2026-08-02'])).toBe('7月 30-31\n8月 2')
  })
})
