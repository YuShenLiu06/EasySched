import { useRef } from 'react'
import { use_store } from '@renderer/Store/Store'
import { WeekGrid } from '@renderer/Components/WeekGrid/WeekGrid'
import { MiniCalendar } from '@renderer/Components/MiniCalendar/MiniCalendar'
import { NewCourse } from '@renderer/Views/NewCourse/NewCourse'
import { csv_export, image_export } from '@renderer/Lib/Export'
import './MainSchedule.css'

export function MainSchedule() {
  const {
    slot_list,
    student_list,
    current_week_start,
    new_course_open,
    set_new_course_open
  } = use_store()

  const week_grid_ref = useRef<HTMLDivElement>(null)

  // 获取当前周的 slots
  const current_week_slots = get_current_week_slots(current_week_start, slot_list)

  // 导出 CSV
  const handle_csv_export = () => {
    csv_export(current_week_slots, student_list)
  }

  // 导出图片
  const handle_image_export = () => {
    if (week_grid_ref.current) {
      image_export(week_grid_ref.current)
    }
  }

  // 打开新建课程
  const handle_new_course = () => {
    set_new_course_open(true)
  }

  return (
    <div className="main-schedule">
      {/* 顶部工具栏 */}
      <header className="schedule-header">
        <h1>课程表</h1>
        <div className="header-actions">
          <button onClick={handle_csv_export}>导出 CSV</button>
          <button onClick={handle_image_export}>导出图片</button>
          <button onClick={handle_new_course}>新建课程</button>
        </div>
      </header>

      {/* 主体内容 */}
      <div className="schedule-content">
        {/* 左侧：周视图 */}
        <div className="schedule-main" ref={week_grid_ref}>
          <WeekGrid />
        </div>

        {/* 右侧：小日历 */}
        <aside className="schedule-sidebar">
          <MiniCalendar />
        </aside>
      </div>

      {/* 新建课程弹窗 */}
      <NewCourse
        open={new_course_open}
        on_close={() => set_new_course_open(false)}
      />
    </div>
  )
}

// 工具函数

function get_current_week_slots(week_start: string, all_slots: any[]): any[] {
  // 获取一周的日期
  const week_dates = get_week_dates(week_start)

  // 筛选落在当前周的 slots
  return all_slots.filter(slot =>
    week_dates.includes(slot.date) && slot.status === 'scheduled'
  )
}

function get_week_dates(monday: string): string[] {
  const dates: string[] = []
  const base = new Date(monday)
  for (let i = 0; i < 7; i++) {
    const date = new Date(base)
    date.setDate(base.getDate() + i)
    dates.push(format_date(date))
  }
  return dates
}

function format_date(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
