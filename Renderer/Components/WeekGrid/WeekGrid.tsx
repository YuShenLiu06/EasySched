import { useState } from 'react'
import { useDraggable, useDroppable, DndContext } from '@dnd-kit/core'
import type { ScheduleSlot } from '@shared/Types'
import { conflict_detect, time_to_minutes, minutes_to_time } from '@shared/ScheduleLogic'
import { use_store } from '@renderer/Store/Store'
import { CourseCard } from '../CourseCard/CourseCard'
import './WeekGrid.css'

// 拖拽手柄组件
function DraggableCard({ slot, student_name }: { slot: ScheduleSlot; student_name?: string }) {
  const { attributes, listeners, setNodeRef, transform } = useDraggable({
    id: slot.id,
    data: { slot }
  })

  const style = transform ? {
    transform: `translate3d(${transform.x}px, ${transform.y}px, 0)`,
  } : undefined

  return (
    <div ref={setNodeRef} style={style} {...listeners} {...attributes}>
      <CourseCard slot={slot} student_name={student_name} />
    </div>
  )
}

// 放置目标组件（时间格）
interface DroppableCellProps {
  date: string
  time: string
  is_conflict: boolean
}

function DroppableCell({ date, time, is_conflict }: DroppableCellProps) {
  const { setNodeRef } = useDroppable({
    id: `cell-${date}-${time}`,
    data: { date, time }
  })

  return (
    <div
      ref={setNodeRef}
      className={`week-grid-cell ${is_conflict ? 'conflict' : ''}`}
      data-date={date}
      data-time={time}
    />
  )
}

export function WeekGrid() {
  const { teacher, slot_list, student_list, current_week_start, current_week_shift, slot_save } = use_store()
  const [conflict_cells, set_conflict_cells] = useState<Set<string>>(new Set())
  const [dragged_slot, set_dragged_slot] = useState<ScheduleSlot | null>(null)

  // 获取当前周的所有日期
  const week_dates = get_week_dates(current_week_start)

  // 生成时间行（按教师工作时段）
  const time_rows = generate_time_rows(teacher?.daily_start || '08:00', teacher?.daily_end || '20:00')

  // 获取学生名称映射
  const student_name_map = new Map(student_list.map(s => [s.id, s.name]))

  // 获取落在当前周的已排课程
  const week_slots = slot_list.filter(slot => {
    return week_dates.includes(slot.date) && slot.status === 'scheduled'
  })

  // 拖拽开始
  const handle_drag_start = (event: any) => {
    set_dragged_slot(event.active.data.slot)
  }

  // 拖拽移动（实时冲突检测）
  const handle_drag_move = () => {
    if (!dragged_slot || !teacher) return

    const student = student_list.find(s => s.id === dragged_slot.student_id)
    if (!student) return

    // 清除之前的高亮
    set_conflict_cells(new Set())

    // 检测每个格子的冲突状态
    const conflicts = new Set<string>()
    for (const date of week_dates) {
      for (const { time } of time_rows) {
        const test_slot = {
          date,
          start: time,
          end: add_hours(time, 1),
          student_id: dragged_slot.student_id
        }
        const conflict = conflict_detect(test_slot, slot_list, teacher, student)
        if (conflict) {
          conflicts.add(`cell-${date}-${time}`)
        }
      }
    }
    set_conflict_cells(conflicts)
  }

  // 拖拽结束
  const handle_drag_end = async (event: any) => {
    const { active, over } = event
    set_dragged_slot(null)
    set_conflict_cells(new Set())

    if (!over || !teacher) return

    const student = student_list.find(s => s.id === active.data.slot.student_id)
    if (!student) return

    // 解析目标日期和时间
    const droppable_id = over.id
    const match = droppable_id.match(/^cell-(\d{4}-\d{2}-\d{2})-(\d{2}:\d{2})$/)
    if (!match) return

    const [, date, time] = match

    // 计算新的结束时间（保持原时长）
    const start_minutes = time_to_minutes(active.data.slot.start)
    const end_minutes = time_to_minutes(active.data.slot.end)
    const duration = end_minutes - start_minutes

    const new_start = time
    const new_end = add_minutes(time, duration)

    // 检测冲突
    const test_slot = {
      date,
      start: new_start,
      end: new_end,
      student_id: active.data.slot.student_id
    }
    const conflict = conflict_detect(test_slot, slot_list.filter(s => s.id !== active.id), teacher, student)

    if (conflict) {
      // 有冲突，不保存
      return
    }

    // 无冲突，保存新位置
    await slot_save({
      ...active.data.slot,
      date,
      start: new_start,
      end: new_end
    })
  }

  return (
    <DndContext
      onDragStart={handle_drag_start}
      onDragMove={handle_drag_move}
      onDragEnd={handle_drag_end}
    >
      <div className="week-grid-container">
        {/* 头部：周导航 */}
        <div className="week-grid-header">
          <button onClick={() => current_week_shift(-1)}>上一周</button>
          <span className="week-title">{format_week_range(current_week_start)}</span>
          <button onClick={() => current_week_shift(1)}>下一周</button>
        </div>

        {/* 网格主体 */}
        <div className="week-grid">
          {/* 列标题：周一到周日 */}
          <div className="week-grid-corner"></div>
          {week_dates.map((date, index) => {
            const date_obj = new Date(date)
            const day_name = ['周一', '周二', '周三', '周四', '周五', '周六', '周日'][index]
            const date_str = `${date_obj.getMonth() + 1}/${date_obj.getDate()}`
            return (
              <div key={date} className="week-grid-header-cell">
                <div>{day_name}</div>
                <div className="date-label">{date_str}</div>
              </div>
            )
          })}

          {/* 时间行 */}
          {time_rows.map(({ time, label }) => (
            <div key={time} className="week-grid-row">
              {/* 时间标签 */}
              <div className="week-grid-time-label">{label}</div>

              {/* 每列的格子 */}
              {week_dates.map(date => {
                const cell_conflict = conflict_cells.has(`cell-${date}-${time}`)
                return (
                  <DroppableCell
                    key={`${date}-${time}`}
                    date={date}
                    time={time}
                    is_conflict={cell_conflict}
                  />
                )
              })}
            </div>
          ))}

          {/* 课程卡片（绝对定位覆盖在网格上） */}
          <div className="week-grid-cards">
            {week_slots.map(slot => {
              // 计算卡片位置
              const day_index = week_dates.indexOf(slot.date)
              const start_minutes = time_to_minutes(slot.start)
              const base_minutes = time_to_minutes(teacher?.daily_start || '08:00')
              const offset_minutes = start_minutes - base_minutes
              const row_height = 60 // 每小时60px
              const col_width = 12.5 // 每列12.5%
              const left = 12.5 + day_index * col_width // 第一列是时间标签

              return (
                <div
                  key={slot.id}
                  style={{
                    position: 'absolute',
                    left: `${left}%`,
                    top: `${offset_minutes / 60 * row_height}px`,
                    width: `${col_width - 0.5}%`,
                  }}
                >
                  <DraggableCard
                    slot={slot}
                    student_name={student_name_map.get(slot.student_id)}
                  />
                </div>
              )
            })}
          </div>
        </div>
      </div>
    </DndContext>
  )
}

// 工具函数（time_to_minutes / minutes_to_time 已从 @shared/ScheduleLogic 导入）

// 获取一周的日期（周一到周日）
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

// 生成时间行（按1小时步进）
function generate_time_rows(start: string, end: string): Array<{ time: string; label: string }> {
  const rows: Array<{ time: string; label: string }> = []
  let [current_hour] = start.split(':').map(Number)
  const [end_hour] = end.split(':').map(Number)

  while (current_hour < end_hour) {
    const time = `${String(current_hour).padStart(2, '0')}:00`
    rows.push({ time, label: time })
    current_hour++
  }

  return rows
}

// 加小时数
function add_hours(time: string, hours: number): string {
  const minutes = time_to_minutes(time) + hours * 60
  return minutes_to_time(minutes)
}

// 加分钟数
function add_minutes(time: string, minutes: number): string {
  const total = time_to_minutes(time) + minutes
  return minutes_to_time(total)
}

// 格式化日期
function format_date(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// 格式化周范围显示
function format_week_range(monday: string): string {
  const start = new Date(monday)
  const end = new Date(start)
  end.setDate(start.getDate() + 6)

  const format = (d: Date) => `${d.getMonth() + 1}月${d.getDate()}日`
  return `${format(start)} - ${format(end)}`
}
