// mini-calendar(温暖教务手账月历):密度热力 + 今日/选中周高亮 + 点选联动日历切周。
// 视觉规范见 Docs/设计语言.md §5.6。自包含,不跨工程依赖主项目。
import { useState } from 'react'
import type { ScheduleSlot } from '@shared/Types'
import { date_to_slot_parts } from '@renderer/Lib/Time'

interface MiniCalendarProps {
  current_date: string // 'YYYY-MM-DD' 日历当前定位日期(决定选中周高亮)
  slot_list: ScheduleSlot[] // 算每日密度(仅 scheduled,staged 不计)
  on_select_date: (date: string) => void
}

const WEEKDAY_LABELS = ['一', '二', '三', '四', '五', '六', '日']

// 每日密度 → data-density 档位(供 CSS 热力分档,见 styles.css .mini-cal-cell[data-density])
function density_level(count: number): string | undefined {
  if (count <= 0) return undefined
  if (count >= 5) return 'max'
  return String(count)
}

// 'YYYY-MM-DD' → { year, month }(month 0..11)
function month_of(date_str: string): { year: number; month: number } {
  const d = new Date(date_str + 'T00:00:00')
  return { year: d.getFullYear(), month: d.getMonth() }
}

export function MiniCalendar({ current_date, slot_list, on_select_date }: MiniCalendarProps) {
  // 视图月份:独立于 current_date —— 切月按钮只移动视图,点选某天才驱动日历切周
  const initial = month_of(current_date)
  const [view, set_view] = useState({ year: initial.year, month: initial.month })
  const { year, month } = view

  const shift_month = (delta: number) => {
    const d = new Date(year, month + delta, 1)
    set_view({ year: d.getFullYear(), month: d.getMonth() })
  }

  // 月网格:周一首日对齐(周一=0),首行前置空白 + 当月天数
  const first_of_month = new Date(year, month, 1)
  const lead_blanks = (first_of_month.getDay() + 6) % 7
  const days_in_month = new Date(year, month + 1, 0).getDate()

  const today_str = date_to_slot_parts(new Date()).date

  // 选中周(current_date 所在周一~周日),YYYY-MM-DD 定长格式可字典序比较
  const focus_date = new Date(current_date + 'T00:00:00')
  const focus_weekday = (focus_date.getDay() + 6) % 7
  const monday = new Date(focus_date)
  monday.setDate(focus_date.getDate() - focus_weekday)
  const sunday = new Date(monday)
  sunday.setDate(monday.getDate() + 6)
  const monday_str = date_to_slot_parts(monday).date
  const sunday_str = date_to_slot_parts(sunday).date

  const density_of = (date_str: string): string | undefined =>
    density_level(slot_list.filter((s) => s.status !== 'staged' && s.date === date_str).length)

  return (
    <div className="mini-cal">
      <div className="mini-cal-head">
        <span className="mini-cal-month">{month + 1} 月</span>
        <span className="mini-cal-year">{year}</span>
        <div className="mini-cal-nav-group">
          <button type="button" className="mini-cal-nav" aria-label="上一月" onClick={() => shift_month(-1)}>
            ‹
          </button>
          <button type="button" className="mini-cal-nav" aria-label="下一月" onClick={() => shift_month(1)}>
            ›
          </button>
        </div>
      </div>
      <div className="mini-cal-weekdays">
        {WEEKDAY_LABELS.map((w) => (
          <span key={w} className="mini-cal-weekday">
            {w}
          </span>
        ))}
      </div>
      <div className="mini-cal-grid">
        {Array.from({ length: lead_blanks }, (_, i) => (
          <span key={`b${i}`} className="mini-cal-cell" aria-hidden="true" />
        ))}
        {Array.from({ length: days_in_month }, (_, i) => {
          const day = i + 1
          const date_str = date_to_slot_parts(new Date(year, month, day)).date
          const cls =
            'mini-cal-cell' +
            (date_str === today_str ? ' is-today' : '') +
            (date_str >= monday_str && date_str <= sunday_str ? ' is-in-week' : '')
          return (
            <button
              key={day}
              type="button"
              className={cls}
              data-density={density_of(date_str)}
              onClick={() => on_select_date(date_str)}
            >
              {day}
            </button>
          )
        })}
      </div>
    </div>
  )
}
