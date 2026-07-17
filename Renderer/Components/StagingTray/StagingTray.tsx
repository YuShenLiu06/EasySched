import { useEffect, useRef } from 'react'
import type { ScheduleSlot, Student } from '@shared/Types'
import { student_color, format_duration } from '@renderer/Lib/SlotToEvent'
import { group_slots_by_student } from '@renderer/Lib/StagingGroup'

// 暂存区：纵向可滚动卡片列表。根节点 data-staging-tray 是「网格→暂存」判定时
// document.elementFromPoint(...).closest() 的命中标识（见 MainSchedule.on_event_drop）。
// 暂存卡用原生 HTML5 draggable（暂存→网格方向）；拖动影像由浏览器合成，天然浮顶。
//
// 两类卡分流渲染（互不堆叠）：
//  - status==='conflict'：排课算法无法安排的冲突项（红框），逐张渲染、徽标可定位、
//    拖回网格合法空位「合并」解决；
//  - 其余普通卡：同一学生（student_id = 姓名+电话号身份）多张堆叠为一组，展示 ×N 徽标，
//    拖到网格只落一张（count-1），拖到删除区可批量删（见 DeleteZone + StagedDeleteDialog）。
interface StagingTrayProps {
  staged_slots: ScheduleSlot[]
  students: Student[]
  is_over: boolean
  active_conflict_id?: string | null
}

export function StagingTray({ staged_slots, students, is_over, active_conflict_id }: StagingTrayProps) {
  const name_of = (id: string) => students.find((s) => s.id === id)?.name ?? '未知学生'
  const list_ref = useRef<HTMLUListElement>(null)

  // 分流：冲突卡单独逐张渲染（不参与堆叠）；普通卡才按学生分组堆叠。
  // 若混在一起堆叠，冲突卡的红框 / data-conflict-id / 徽标滚动定位都会失效。
  const conflict_slots = staged_slots.filter((s) => s.status === 'conflict')
  const normal_slots = staged_slots.filter((s) => s.status !== 'conflict')
  const groups = group_slots_by_student(normal_slots)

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
          把网格卡片拖到这里，或用「新增单节」生成卡片
        </div>
      ) : (
        <ul className="staging-list" ref={list_ref}>
          {/* 冲突卡：逐张渲染，红框 + 徽标可定位 + active 高亮（排在前，待处理优先） */}
          {conflict_slots.map((slot) => {
            const is_active = slot.id === active_conflict_id
            return (
              <li
                key={slot.id}
                data-conflict-id={slot.id}
                className={`staging-card staging-card--conflict${is_active ? ' is-active' : ''}`}
                draggable
                onDragStart={(e) => {
                  e.dataTransfer.setData('text/plain', slot.id)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                style={{ borderLeftColor: student_color(slot.student_id) }}
              >
                <span className="staging-card-name">{name_of(slot.student_id)}</span>
                <span className="staging-card-meta">
                  {slot.date ? `${slot.date} ${slot.start}-${slot.end}` : '未排定时段'} · 冲突
                </span>
              </li>
            )
          })}
          {/* 普通卡：按学生堆叠，同学生多张合并 ×N */}
          {groups.map((g) => {
            const rep = g.slots[0]
            const count = g.slots.length
            const stacked = count > 1
            return (
              <li
                key={g.student_id}
                className={`staging-card${stacked ? ' is-stack' : ''}`}
                draggable
                onDragStart={(e) => {
                  // 拖拽取代表卡（组内首张）：落到网格只落一张，落到删除区可批量删
                  e.dataTransfer.setData('text/plain', rep.id)
                  e.dataTransfer.effectAllowed = 'move'
                }}
                style={{ borderLeftColor: student_color(g.student_id) }}
                title={stacked ? `${name_of(g.student_id)} · 共 ${count} 张` : undefined}
              >
                <span className="staging-card-name">{name_of(g.student_id)}</span>
                {stacked && (
                  <span className="staging-card-count" aria-label={`共 ${count} 张`}>
                    ×{count}
                  </span>
                )}
                <span className="staging-card-dur">{format_duration(rep)}</span>
              </li>
            )
          })}
        </ul>
      )}
    </div>
  )
}
