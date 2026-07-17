import { useEffect, useRef } from 'react'
import type { ScheduleSlot, Student } from '@shared/Types'
import { student_color, format_duration } from '@renderer/Lib/SlotToEvent'

// 暂存区：纵向可滚动卡片列表。根节点 data-staging-tray 是「网格→暂存」判定时
// document.elementFromPoint(...).closest() 的命中标识（见 MainSchedule.on_event_drop）。
// 暂存卡用原生 HTML5 draggable（暂存→网格方向）；拖动影像由浏览器合成，天然浮顶。
// status==='conflict' 的卡是排课算法无法安排、暂存待处理的冲突项（红框），
// 与手动从网格移入的普通 'staged' 卡视觉区分；可拖回网格合法空位「合并」解决。
interface StagingTrayProps {
  staged_slots: ScheduleSlot[]
  students: Student[]
  is_over: boolean
  active_conflict_id?: string | null
}

export function StagingTray({ staged_slots, students, is_over, active_conflict_id }: StagingTrayProps) {
  const name_of = (id: string) => students.find((s) => s.id === id)?.name ?? '未知学生'
  const list_ref = useRef<HTMLUListElement>(null)

  // 激活冲突卡时滚动到可见区（右上角徽标 ‹ › 切换用）
  useEffect(() => {
    if (!active_conflict_id || !list_ref.current) return
    const el = list_ref.current.querySelector<HTMLElement>(`[data-conflict-id="${active_conflict_id}"]`)
    el?.scrollIntoView({ block: 'nearest' })
  }, [active_conflict_id])

  return (
    <div className={`staging-tray${is_over ? ' is-over' : ''}`} data-staging-tray>
      {is_over && <div className="staging-drop-hint">↓ 添加到暂存区</div>}
      <div className="staging-tray-head">
        <span>暂存区</span>
        <span className="staging-tray-count">{staged_slots.length} 张</span>
      </div>
      {staged_slots.length === 0 ? (
        <div className="staging-empty">
          <span className="staging-empty-glyph" aria-hidden="true">⊹ ╲╱ ⊹</span>
          把网格里的卡片拖到这里暂存
        </div>
      ) : (
        <ul className="staging-list" ref={list_ref}>
          {staged_slots.map((slot) => {
            const color = student_color(slot.student_id)
            const is_conflict = slot.status === 'conflict'
            const is_active = is_conflict && slot.id === active_conflict_id
            return (
              <li
                key={slot.id}
                data-conflict-id={is_conflict ? slot.id : undefined}
                className={`staging-card${is_conflict ? ' staging-card--conflict' : ''}${is_active ? ' is-active' : ''}`}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', slot.id)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                style={{ borderLeftColor: color }}
              >
                <span className="staging-card-name">{name_of(slot.student_id)}</span>
                {is_conflict ? (
                  <span className="staging-card-meta">
                    {slot.date ? `${slot.date} ${slot.start}-${slot.end}` : '未排定时段'} · 冲突
                  </span>
                ) : (
                  <span className="staging-card-dur">{format_duration(slot)}</span>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
