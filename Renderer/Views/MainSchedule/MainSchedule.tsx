// 主排课界面：基于 @event-calendar 的周课表 + 暂存区 + 删除区
// 数据来自 zustand Store，回写经 Store action（先 IPC 再 set），冲突检测复用 Shared/ScheduleLogic
import { useEffect, useMemo, useRef, useState } from 'react'
import type { DragEvent as ReactDragEvent } from 'react'
import { use_store } from '@renderer/Store/Store'
import { EventCalendarView, type EcHandle, type EcDropInfo, type EcResizeInfo } from '@renderer/Components/EventCalendarView/EventCalendarView'
import { slots_to_events } from '@renderer/Lib/SlotToEvent'
import { date_to_slot_parts } from '@renderer/Lib/Time'
import { conflict_message } from '@renderer/Lib/ConflictMessage'
import { overlap_detect, time_to_minutes, minutes_to_time } from '@shared/ScheduleLogic'
import type { ScheduleSlot } from '@shared/Types'
import { MiniCalendar } from '@renderer/Components/MiniCalendar/MiniCalendar'
import { StagingTray } from '@renderer/Components/StagingTray/StagingTray'
import { ConflictBadge } from '@renderer/Components/ConflictBadge/ConflictBadge'
import { DeleteZone } from '@renderer/Components/DeleteZone/DeleteZone'
import { DragConflictDialog } from '@renderer/Components/DragConflictDialog/DragConflictDialog'
import { StudentDetail } from '@renderer/Components/StudentDetail/StudentDetail'
import { NewCourse } from '@renderer/Views/NewCourse/NewCourse'
import { AddSingleLesson } from '@renderer/Views/AddSingleLesson/AddSingleLesson'
import { StagedDeleteDialog } from '@renderer/Components/StagedDeleteDialog/StagedDeleteDialog'
import { csv_export, image_export } from '@renderer/Lib/Export'
import { work_start_end } from '@renderer/Lib/Defaults'
import { Preferences } from '@renderer/Components/Preferences/Preferences'
import './MainSchedule.css'

const UNDO_TIMEOUT_MS = 5000

export function MainSchedule() {
  const {
    teacher,
    student_list,
    slot_list,
    staged_list,
    new_course_open,
    set_new_course_open,
    set_selected_student_id,
    set_selected_slot_id,
    slot_save,
    slot_delete,
    slot_to_staged,
    staged_to_slot,
    staged_delete
  } = use_store()

  const { work_start, work_end } = work_start_end(teacher)

  // 未解决冲突：暂存区中 status==='conflict' 的卡（排课算法无法安排、待人工合并）。
  // 卡片本身在暂存区（红框）；其在网格的尝试时段以「背景事件」标红（不渲染成堆叠卡片）。
  const conflict_slots = useMemo(
    () => staged_list.filter(s => s.status === 'conflict'),
    [staged_list]
  )

  // 焦点冲突（徽标 ‹ › 当前定位）：在 events memo 之前算出，供 memo 给对应背景事件
  // 挂 --active 类（加粗+脉冲）。index 越界时 clamp（冲突被解决后计数下降）。
  const [active_conflict_index, set_active_conflict_index] = useState(0)
  const clamped_active_index = conflict_slots.length === 0
    ? 0
    : Math.min(Math.max(active_conflict_index, 0), conflict_slots.length - 1)
  const active_conflict = conflict_slots[clamped_active_index]
  const active_cell_key = active_conflict?.date && active_conflict?.start
    ? `${active_conflict.date}|${active_conflict.start}`
    : null
  const active_conflict_id = active_conflict?.id ?? null

  const events = useMemo(() => {
    const normal = slots_to_events(slot_list, student_list)
    // 冲突网格红标：暂存区冲突卡的尝试时段 → 背景事件（display:'background'），
    // 整格铺红、不折叠成卡片。多张冲突卡可能指向同一格（贪心每轮记同一 last_candidate），
    // 按 date|start|end 去重，每格只渲染一个标记。焦点格的背景事件挂 --active 类。
    const active_dedup_key = active_conflict?.date && active_conflict?.start && active_conflict?.end
      ? `${active_conflict.date}|${active_conflict.start}|${active_conflict.end}`
      : null
    const seen_cell = new Set<string>()
    const conflict_bg = conflict_slots
      .filter(c => {
        if (!c.date || !c.start || !c.end) return false
        const key = `${c.date}|${c.start}|${c.end}`
        if (seen_cell.has(key)) return false
        seen_cell.add(key)
        return true
      })
      .map(c => {
        const key = `${c.date}|${c.start}|${c.end}`
        const is_active = key === active_dedup_key
        return {
          id: `bg-${c.id}`,
          start: `${c.date} ${c.start}:00`,
          end: `${c.date} ${c.end}:00`,
          display: 'background' as const,
          backgroundColor: 'transparent',
          ...(is_active ? { classNames: 'ec-bg-event--active' } : {})
        }
      })
    return [...normal, ...conflict_bg]
  }, [slot_list, student_list, conflict_slots, active_conflict])

  const shift_conflict = (delta: number): void => {
    if (conflict_slots.length === 0) return
    const next = (active_conflict_index + delta + conflict_slots.length) % conflict_slots.length
    set_active_conflict_index(next)
    // 自动定位：切到冲突所在周（背景红标 + 工作时段整屏可见即定位到冲突格）
    const target = conflict_slots[next]
    if (target?.date) set_current_date(target.date)
  }

  // 放弃当前焦点冲突卡：从暂存区删除 → 其网格红标随 conflict_slots 重算自动消失。
  // index 不变，clamp 后自然指向"下一个"冲突（被删项之后前移）。
  const abandon_active = async (): Promise<void> => {
    if (!active_conflict_id) return
    await staged_delete(active_conflict_id)
  }

  // 放弃全部冲突卡：逐个 staged_delete（保持 ipc→state 顺序一致）。
  const abandon_all = async (): Promise<void> => {
    for (const slot of conflict_slots) {
      await staged_delete(slot.id)
    }
  }

  // 冲突存在时自动定位到首个冲突所在周（仅一次）：日历默认停在"今天"，
  // 而冲突尝试位常在未来某周，用户看不到红标。NewCourse 存入暂存后 window.location.reload()
  // 重挂载，guard 随之重置 → 新一批冲突也会自动定位。
  const did_auto_locate_ref = useRef(false)
  useEffect(() => {
    if (did_auto_locate_ref.current) return
    const first = conflict_slots[0]
    if (first?.date) {
      did_auto_locate_ref.current = true
      set_active_conflict_index(0)
      set_current_date(first.date)
    }
  }, [conflict_slots])


  // 本地视图状态
  const [current_date, set_current_date] = useState<string>(
    () => use_store.getState().current_week_start
  )
  const [conflict_msg, set_conflict_msg] = useState<string | null>(null)
  const [deleted_slot, set_deleted_slot] = useState<ScheduleSlot | null>(null)
  const [is_dragging, set_is_dragging] = useState(false)
  const [hover_staging, set_hover_staging] = useState(false)
  const [hover_delete, set_hover_delete] = useState(false)
  const [preferences_open, set_preferences_open] = useState(false)
  const [single_lesson_open, set_single_lesson_open] = useState(false)
  const [staged_delete_target, set_staged_delete_target] = useState<{
    student_id: string
    name: string
    total: number
  } | null>(null)
  const [aside_open, set_aside_open] = useState(false)

  const undo_timer_ref = useRef<ReturnType<typeof setTimeout> | null>(null)
  const ec_ref = useRef<EcHandle>(null)
  const calendar_ref = useRef<HTMLDivElement>(null)
  const aside_ref = useRef<HTMLElement>(null)

  // 冲突检测：仅判时间重叠（硬冲突），返回中文提示，无冲突返回 null。
  // 软约束（休息/工作日/每日一次等）不在此拦截——人工可覆盖、不报警（排课算法仍用 conflict_detect 规避）。
  const check_conflict = (target: {
    id: string
    date: string
    start: string
    end: string
    student_id: string
  }): string | null => {
    const reason = overlap_detect(
      { date: target.date, start: target.start, end: target.end, student_id: target.student_id },
      slot_list.filter(s => s.id !== target.id)
    )
    if (!reason) return null
    return conflict_message(
      reason,
      { student_id: target.student_id, date: target.date, start: target.start, end: target.end },
      student_list
    )
  }

  // 落定：更新已有卡片的日期/时段
  const apply_change = async (id: string, start_date: Date, end_date: Date): Promise<void> => {
    const slot = slot_list.find(s => s.id === id)
    if (!slot) return
    const start_parts = date_to_slot_parts(start_date)
    const end_parts = date_to_slot_parts(end_date)
    await slot_save({
      ...slot,
      date: start_parts.date,
      start: start_parts.time,
      end: end_parts.time,
      status: 'scheduled'
    })
  }

  // 已排 → 暂存区
  const move_slot_to_staged = (id: string): void => {
    void slot_to_staged(id)
  }

  // 删除（带 5s 撤销）
  const delete_slot = (id: string): void => {
    const slot = slot_list.find(s => s.id === id)
    if (!slot) return
    if (undo_timer_ref.current) {
      clearTimeout(undo_timer_ref.current)
      undo_timer_ref.current = null
    }
    set_deleted_slot(slot)
    void slot_delete(id)
    undo_timer_ref.current = setTimeout(() => {
      set_deleted_slot(null)
      undo_timer_ref.current = null
    }, UNDO_TIMEOUT_MS)
  }

  const undo_delete = (): void => {
    if (!deleted_slot) return
    if (undo_timer_ref.current) {
      clearTimeout(undo_timer_ref.current)
      undo_timer_ref.current = null
    }
    const to_restore = deleted_slot
    set_deleted_slot(null)
    void slot_save(to_restore)
  }

  // 暂存卡拖入删除区：冲突卡直接单卡删；普通卡单卡直接删，堆叠（同学生 >1）弹窗问数量。
  // 计数与批量删均排除冲突卡——冲突卡的解决路径是「拖回网格合并」或徽标「放弃」，不混入批量删。
  const handle_drop_staged = (slot_id: string): void => {
    const slot = staged_list.find(s => s.id === slot_id)
    if (!slot) return
    if (slot.status === 'conflict') {
      void staged_delete(slot_id)
      return
    }
    const total = staged_list.filter(s => s.student_id === slot.student_id && s.status !== 'conflict').length
    if (total <= 1) {
      void staged_delete(slot_id)
      return
    }
    const name = student_list.find(s => s.id === slot.student_id)?.name ?? '未知'
    set_staged_delete_target({ student_id: slot.student_id, name, total })
  }

  const confirm_staged_delete = async (count: number): Promise<void> => {
    const target = staged_delete_target
    if (!target) return
    const ids = staged_list
      .filter(s => s.student_id === target.student_id && s.status !== 'conflict')
      .slice(0, count)
      .map(s => s.id)
    set_staged_delete_target(null)
    for (const id of ids) {
      await staged_delete(id)
    }
  }

  // 拖拽开始：开启命中高亮
  const on_event_drag_start = (): void => set_is_dragging(true)

  // 网格内拖拽落定
  const on_event_drop = (info: EcDropInfo): void => {
    const el = document.elementFromPoint(info.jsEvent.clientX, info.jsEvent.clientY)
    const id = info.event.id

    if (el?.closest('[data-delete-zone]')) {
      info.revert()
      delete_slot(id)
      return
    }
    if (el?.closest('[data-staging-tray]')) {
      info.revert()
      move_slot_to_staged(id)
      return
    }

    const slot = slot_list.find(s => s.id === id)
    if (!slot) {
      info.revert()
      return
    }
    const start_parts = date_to_slot_parts(info.event.start)
    const end_parts = date_to_slot_parts(info.event.end)
    const msg = check_conflict({
      id,
      date: start_parts.date,
      start: start_parts.time,
      end: end_parts.time,
      student_id: slot.student_id
    })
    if (msg) {
      info.revert()
      set_conflict_msg(msg)
      return
    }
    void apply_change(id, info.event.start, info.event.end)
  }

  // resize 落定（resize info 无 extendedProps，student_id 从 slot_list 取）
  const on_event_resize = (info: EcResizeInfo): void => {
    const id = info.event.id
    const slot = slot_list.find(s => s.id === id)
    if (!slot) {
      info.revert()
      return
    }
    const start_parts = date_to_slot_parts(info.event.start)
    const end_parts = date_to_slot_parts(info.event.end)
    const msg = check_conflict({
      id,
      date: start_parts.date,
      start: start_parts.time,
      end: end_parts.time,
      student_id: slot.student_id
    })
    if (msg) {
      info.revert()
      set_conflict_msg(msg)
      return
    }
    void apply_change(id, info.event.start, info.event.end)
  }

  // 暂存 → 网格（HTML5 拖放）
  const on_calendar_drag_over = (e: ReactDragEvent): void => {
    e.preventDefault()
    e.dataTransfer.dropEffect = 'move'
  }

  const on_calendar_drop = (e: ReactDragEvent): void => {
    e.preventDefault()
    const slot_id = e.dataTransfer.getData('text/plain')
    const info = ec_ref.current?.date_from_point(e.clientX, e.clientY)
    if (!info || info.disabled) {
      set_conflict_msg('放回失败：请拖到工作时段内的空格')
      return
    }
    const staged = staged_list.find(s => s.id === slot_id)
    if (!staged) return
    const start_parts = date_to_slot_parts(info.date)
    const duration = time_to_minutes(staged.end) - time_to_minutes(staged.start)
    const end = minutes_to_time(time_to_minutes(start_parts.time) + duration)
    const msg = check_conflict({
      id: slot_id,
      date: start_parts.date,
      start: start_parts.time,
      end,
      student_id: staged.student_id
    })
    if (msg) {
      set_conflict_msg(msg)
      return
    }
    void staged_to_slot(slot_id, { date: start_parts.date, start: start_parts.time, end })
  }

  // 拖拽中：实时高亮删除区/暂存区
  useEffect(() => {
    if (!is_dragging) return
    const on_move = (e: PointerEvent): void => {
      const el = document.elementFromPoint(e.clientX, e.clientY)
      set_hover_staging(!!el?.closest('[data-staging-tray]'))
      set_hover_delete(!!el?.closest('[data-delete-zone]'))
    }
    const on_up = (): void => {
      set_is_dragging(false)
      set_hover_staging(false)
      set_hover_delete(false)
    }
    window.addEventListener('pointermove', on_move)
    window.addEventListener('pointerup', on_up)
    return () => {
      window.removeEventListener('pointermove', on_move)
      window.removeEventListener('pointerup', on_up)
    }
  }, [is_dragging])

  // 卸载时清掉撤销计时器
  useEffect(() => () => {
    if (undo_timer_ref.current) clearTimeout(undo_timer_ref.current)
  }, [])

  // 侧栏折叠时置 inert：不可聚焦/不可点击/移出 a11y 树（Electron/Chromium 支持 DOM inert）
  useEffect(() => {
    const el = aside_ref.current
    if (el) (el as HTMLElement & { inert: boolean }).inert = !aside_open
  }, [aside_open])

  // 顶栏按钮
  const handle_new_course = (): void => set_new_course_open(true)
  const handle_csv_export = (): void => {
    csv_export(week_slots_from(current_date, slot_list), student_list)
  }
  const handle_image_export = (): void => {
    if (calendar_ref.current) void image_export(calendar_ref.current)
  }

  const week_slot_count = week_slots_from(current_date, slot_list).length

  return (
    <div className="app">
      <ConflictBadge
        count={conflict_slots.length}
        active_index={active_conflict_index}
        on_prev={() => shift_conflict(-1)}
        on_next={() => shift_conflict(1)}
        on_abandon={() => void abandon_active()}
        on_abandon_all={() => void abandon_all()}
      />
      <header className="app-header">
        <button
          type="button"
          className={`app-aside-toggle${aside_open ? ' is-active' : ''}`}
          aria-label="工具栏"
          aria-expanded={aside_open}
          aria-controls="app-aside"
          onClick={() => set_aside_open(v => !v)}
        >
          <span aria-hidden="true">☰</span>
          <span>工具</span>
        </button>
        <div className="app-brand">
          <span aria-hidden="true">✦</span>
          <h1>排课台</h1>
        </div>
        <span className="app-sub">@event-calendar · EasySched</span>
        <span className="app-stat">{week_slot_count} 节 · 本周</span>
      </header>

      <main className="app-main">
        <aside
          id="app-aside"
          ref={aside_ref}
          className={`app-aside${aside_open ? ' is-open' : ''}`}
          aria-hidden={!aside_open}
        >
          <div className="app-aside-panel">
            <div className="app-aside-head">
              <span className="app-aside-title">工具</span>
              <button
                type="button"
                className="app-aside-close"
                aria-label="收起工具栏"
                onClick={() => set_aside_open(false)}
              >
                ◂
              </button>
            </div>
            <button type="button" className="btn-primary app-aside-primary" onClick={handle_new_course}>
              <span aria-hidden="true">＋</span>
              <span>新建课程</span>
            </button>
            <button
              type="button"
              className="app-aside-secondary"
              onClick={() => set_single_lesson_open(true)}
            >
              <span aria-hidden="true">＋</span>
              <span>新增单节</span>
            </button>
            <div className="app-aside-divider" />
            <div className="app-aside-section">
              <span className="app-aside-label">导出</span>
              <button type="button" className="app-aside-action" onClick={handle_csv_export}>
                <span className="app-aside-action-text">导出 CSV</span>
                <span className="app-aside-action-hint" aria-hidden="true">↓</span>
              </button>
              <button type="button" className="app-aside-action" onClick={handle_image_export}>
                <span className="app-aside-action-text">导出图片</span>
                <span className="app-aside-action-hint" aria-hidden="true">↓</span>
              </button>
            </div>
            <div className="app-aside-divider" />
            <button
              type="button"
              className="app-aside-action"
              onClick={() => set_preferences_open(true)}
            >
              <span className="app-aside-action-glyph" aria-hidden="true">⚙</span>
              <span className="app-aside-action-text">偏好设置</span>
              <span className="app-aside-action-hint" aria-hidden="true">→</span>
            </button>
          </div>
        </aside>

        <section className="app-calendar" ref={calendar_ref}>
          <EventCalendarView
            ref={ec_ref}
            events={events}
            initial_date={current_date}
            callbacks={{
              on_event_drop,
              on_event_resize,
              on_event_drag_start,
              on_event_click: (slot) => {
                set_selected_slot_id(slot.id)
                set_selected_student_id(slot.student_id)
              }
            }}
            work_start={work_start}
            work_end={work_end}
            on_calendar_drag_over={on_calendar_drag_over}
            on_calendar_drop={on_calendar_drop}
            bg_active_cell_key={active_cell_key}
          />
          <DeleteZone
            is_over={hover_delete}
            deleted_slot={deleted_slot}
            students={student_list}
            on_undo={undo_delete}
            on_drop_staged={handle_drop_staged}
          />
        </section>

        <aside className="app-sidebar">
          <MiniCalendar
            current_date={current_date}
            slot_list={slot_list}
            on_select_date={set_current_date}
          />
          <StagingTray
            staged_slots={staged_list}
            students={student_list}
            is_over={hover_staging}
            active_conflict_id={active_conflict_id}
          />
        </aside>
      </main>

      <NewCourse open={new_course_open} on_close={() => set_new_course_open(false)} />
      <AddSingleLesson open={single_lesson_open} on_close={() => set_single_lesson_open(false)} />
      <Preferences open={preferences_open} on_close={() => set_preferences_open(false)} />
      <StudentDetail />
      <DragConflictDialog message={conflict_msg} on_close={() => set_conflict_msg(null)} />
      <StagedDeleteDialog
        open={staged_delete_target !== null}
        student_name={staged_delete_target?.name ?? ''}
        total={staged_delete_target?.total ?? 0}
        on_confirm={confirm_staged_delete}
        on_cancel={() => set_staged_delete_target(null)}
      />
    </div>
  )
}

// 计算锚点日期所在周的周一（YYYY-MM-DD）
function monday_of(date_str: string): string {
  const d = new Date(date_str)
  const day = d.getDay()
  const diff = day === 0 ? -6 : 1 - day
  const monday = new Date(d)
  monday.setDate(d.getDate() + diff)
  return format_date(monday)
}

// 取某周（自周一起）7 天的 YYYY-MM-DD
function get_week_dates(monday: string): string[] {
  const base = new Date(monday)
  const dates: string[] = []
  for (let i = 0; i < 7; i++) {
    const d = new Date(base)
    d.setDate(base.getDate() + i)
    dates.push(format_date(d))
  }
  return dates
}

// 筛选锚点周内已排卡片
function week_slots_from(anchor_date: string, slots: ScheduleSlot[]): ScheduleSlot[] {
  const week_dates = get_week_dates(monday_of(anchor_date))
  return slots.filter(s => week_dates.includes(s.date) && s.status === 'scheduled')
}

// 格式化 Date → YYYY-MM-DD（本地时区）
function format_date(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}
