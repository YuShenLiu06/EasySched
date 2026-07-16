import type { ScheduleSlot, Student } from '@shared/Types'
import { student_color, format_duration } from '@renderer/Lib/SlotToEvent'

// 暂存区：纵向可滚动卡片列表。根节点 data-staging-tray 是「网格→暂存」判定时
// document.elementFromPoint(...).closest() 的命中标识（见 App.on_event_drop）。
// 暂存卡用原生 HTML5 draggable（暂存→网格方向）；拖动影像由浏览器合成，天然浮顶。
interface StagingTrayProps {
  staged_slots: ScheduleSlot[]
  students: Student[]
  is_over: boolean
}

export function StagingTray({ staged_slots, students, is_over }: StagingTrayProps) {
  const name_of = (id: string) => students.find((s) => s.id === id)?.name ?? '未知学生'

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
        <ul className="staging-list">
          {staged_slots.map((slot) => {
            const color = student_color(slot.student_id)
            return (
              <li
                key={slot.id}
                className="staging-card"
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', slot.id)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                style={{ borderLeftColor: color }}
              >
                <span className="staging-card-name">{name_of(slot.student_id)}</span>
                <span className="staging-card-dur">{format_duration(slot)}</span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
