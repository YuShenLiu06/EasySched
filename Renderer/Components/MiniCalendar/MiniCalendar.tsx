import { use_store } from '@renderer/Store/Store'
import './MiniCalendar.css'

export function MiniCalendar() {
  const { slot_list, current_week_start } = use_store()

  // 获取当前月份的日历数据
  const { year, month, weeks } = get_month_calendar(current_week_start)

  // 统计每日课程数量（仅统计已排课）
  const daily_count_map = new Map<string, number>()
  for (const slot of slot_list) {
    if (slot.status === 'scheduled') {
      const count = daily_count_map.get(slot.date) || 0
      daily_count_map.set(slot.date, count + 1)
    }
  }

  // 获取密度等级（1-5，数字越大颜色越深）
  const get_density = (date: string): number => {
    const count = daily_count_map.get(date) || 0
    if (count === 0) return 0
    if (count <= 1) return 1
    if (count <= 2) return 2
    if (count <= 3) return 3
    if (count <= 4) return 4
    return 5
  }

  return (
    <div className="mini-calendar">
      <div className="mini-calendar-header">
        {year}年{month}月
      </div>
      <div className="mini-calendar-weekdays">
        <span>一</span>
        <span>二</span>
        <span>三</span>
        <span>四</span>
        <span>五</span>
        <span>六</span>
        <span>日</span>
      </div>
      <div className="mini-calendar-days">
        {weeks.map((week, week_index) => (
          <div key={week_index} className="mini-calendar-week">
            {week.map((day) => {
              if (day === null) {
                return <div key={`empty-${week_index}`} className="mini-calendar-day empty" />
              }
              const density = get_density(day)
              const date_obj = new Date(day)
              const day_num = date_obj.getDate()
              const is_today = is_same_day(day, new Date())

              return (
                <div
                  key={day}
                  className={`mini-calendar-day density-${density} ${is_today ? 'today' : ''}`}
                  title={`${day}: ${daily_count_map.get(day) || 0}节课`}
                >
                  {day_num}
                </div>
              )
            })}
          </div>
        ))}
      </div>
      <div className="mini-calendar-legend">
        <span>少</span>
        <div className="legend-gradient"></div>
        <span>多</span>
      </div>
    </div>
  )
}

// 工具函数

function get_month_calendar(ref_date: string): {
  year: number
  month: number
  weeks: Array<(string | null)[]>
} {
  const ref = new Date(ref_date)
  const year = ref.getFullYear()
  const month = ref.getMonth() + 1

  // 获取当月第一天和最后一天
  const first_day = new Date(year, month - 1, 1)
  const last_day = new Date(year, month, 0)

  // 获取第一天是周几（0=周日，1=周一...）
  let first_weekday = first_day.getDay()
  if (first_weekday === 0) first_weekday = 7 // 转换为周一为1

  // 填充日历网格（6周 x 7天）
  const weeks: Array<(string | null)[]> = []
  let current_week: (string | null)[] = []

  // 填充第一周前面的空位
  for (let i = 1; i < first_weekday; i++) {
    current_week.push(null)
  }

  // 填充日期
  for (let day = 1; day <= last_day.getDate(); day++) {
    const date = new Date(year, month - 1, day)
    const date_str = format_date(date)

    current_week.push(date_str)

    if (current_week.length === 7) {
      weeks.push(current_week)
      current_week = []
    }
  }

  // 填充最后一周后面的空位
  if (current_week.length > 0) {
    while (current_week.length < 7) {
      current_week.push(null)
    }
    weeks.push(current_week)
  }

  // 确保至少有6周（保持日历高度一致）
  while (weeks.length < 6) {
    weeks.push([null, null, null, null, null, null, null])
  }

  return { year, month, weeks }
}

function format_date(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function is_same_day(date1_str: string | Date, date2: Date): boolean {
  const date1 = typeof date1_str === 'string' ? new Date(date1_str) : date1_str
  return (
    date1.getFullYear() === date2.getFullYear() &&
    date1.getMonth() === date2.getMonth() &&
    date1.getDate() === date2.getDate()
  )
}
