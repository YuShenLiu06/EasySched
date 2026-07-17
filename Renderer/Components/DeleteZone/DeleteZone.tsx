import { useEffect, useRef, useState } from 'react'
import type { ScheduleSlot, Student } from '@shared/Types'
import { student_color, format_duration } from '@renderer/Lib/SlotToEvent'

// 底部删除区(常驻固化):三态——
//  · 空闲态(deleted_slot=null):「↓ 拖拽至此删除」,作为拖拽落点。
//  · 撤销态(deleted_slot 非空):整块即撤销入口(role=button + 键盘可达)。
//    删除事实用「顶部朱砂实线 + 贴底朱砂进度条」两道点缀表达,底色回归奶油次级面板色,
//    避免整片淡朱砂与学生色/靛蓝争色。左侧学生色圆点标识被删者;右侧「↺ 撤销」靛蓝锚点。
//  · 撤销成功态(本地 feedback):点击撤销后数据立即恢复,删除区短暂播放「✓ 已恢复 名字」
//    再变回空闲态。靛蓝=恢复操作色,给出明确的「确实恢复了」反馈。
// 根节点 data-delete-zone 是「网格→删除」判定时
// document.elementFromPoint(...).closest() 的命中标识(见 App.on_event_drop)。
// is_over:拖拽悬停高亮。纯展示,状态由父组件管理。
interface DeleteZoneProps {
  is_over: boolean
  deleted_slot: ScheduleSlot | null
  students: Student[]
  on_undo: () => void
  on_drop_staged: (slot_id: string) => void // 暂存卡 HTML5 拖入删除
}

// 撤销成功反馈停留时长(对勾描画 ~0.5s + 停留),到点自动变回空闲删除态
const UNDONE_FEEDBACK_MS = 850

export function DeleteZone({ is_over, deleted_slot, students, on_undo, on_drop_staged }: DeleteZoneProps) {
  // 撤销成功反馈:本地中间态。点击撤销 → 立即 on_undo()(数据恢复)+ 进 feedback 态,
  // 定时器到点清空 → 回空闲态。新删除(deleted_slot 变化)会取消进行中的反馈。
  const [feedback, set_feedback] = useState<'restored' | null>(null)
  const [restored_name, set_restored_name] = useState('')
  const timer_ref = useRef<number | null>(null)
  // 暂存卡 HTML5 拖入悬停高亮（与网格拖拽的 is_over 独立，二者任一即高亮）
  const [html5_over, set_html5_over] = useState(false)
  const drag_depth = useRef(0)

  const student = deleted_slot
    ? students.find((s) => s.id === deleted_slot.student_id)
    : undefined

  // 卸载时清定时器,避免 setState on unmounted
  useEffect(() => {
    return () => {
      if (timer_ref.current) window.clearTimeout(timer_ref.current)
    }
  }, [])

  // 新删除到来(deleted_slot 变成新 slot):取消进行中的成功反馈,进入撤销态。
  // 关键:点击撤销也会让 deleted_slot 变化(slot→null),但那不是「新删除」,
  // 绝不能在此清 feedback——否则成功反馈态一帧都站不住就被秒杀回空闲态。
  // 仅当 deleted_slot 非 null(真有新 slot 进入)时才清。
  useEffect(() => {
    if (!deleted_slot) return
    set_feedback(null)
    if (timer_ref.current) {
      window.clearTimeout(timer_ref.current)
      timer_ref.current = null
    }
  }, [deleted_slot])

  const handle_undo = () => {
    // 先存名字(on_undo 后 deleted_slot 即被父置 null),再恢复数据,最后进反馈态
    set_restored_name(student?.name ?? '未知')
    on_undo()
    set_feedback('restored')
    timer_ref.current = window.setTimeout(() => {
      set_feedback(null)
      timer_ref.current = null
    }, UNDONE_FEEDBACK_MS)
  }

  const mode: 'idle' | 'undoing' | 'undone' =
    feedback === 'restored' ? 'undone' : deleted_slot ? 'undoing' : 'idle'
  const cls =
    'delete-zone' +
    (mode === 'undone' ? ' is-undone' : '') +
    (mode === 'undoing' ? ' is-undoing' : '') +
    (is_over || html5_over ? ' is-over' : '')

  return (
    <div
      className={cls}
      data-delete-zone
      onDragEnter={(e) => {
        e.preventDefault()
        drag_depth.current += 1
        set_html5_over(true)
      }}
      onDragOver={(e) => {
        e.preventDefault()
        e.dataTransfer.dropEffect = 'move'
      }}
      onDragLeave={() => {
        drag_depth.current -= 1
        if (drag_depth.current <= 0) {
          drag_depth.current = 0
          set_html5_over(false)
        }
      }}
      onDrop={(e) => {
        e.preventDefault()
        drag_depth.current = 0
        set_html5_over(false)
        const id = e.dataTransfer.getData('text/plain')
        if (id) on_drop_staged(id)
      }}
    >
      {mode === 'undone' ? (
        <div className="delete-zone-undone" key="undone">
          <svg
            className="undone-check"
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
          >
            <path pathLength={1} d="M4 12l5 5L20 7" />
          </svg>
          <span className="undone-text">
            已恢复 <span className="undone-name">{restored_name}</span>
          </span>
        </div>
      ) : deleted_slot ? (
        // key 随 slot 变化:每次新删除都重挂载,进度条 CSS 动画从 0 重播。
        // 整块即撤销入口:点击 / 聚焦 + Enter / Space 均触发 handle_undo。
        <div
          className="delete-zone-undo"
          key={deleted_slot.id}
          role="button"
          tabIndex={0}
          aria-label={`撤销删除 ${student?.name ?? '未知'} · ${format_duration(deleted_slot)}`}
          onClick={handle_undo}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              handle_undo()
            }
          }}
        >
          <span
            className="undo-dot"
            style={{ background: student_color(deleted_slot.student_id) }}
          />
          <span className="undo-text">
            已删除 <span className="undo-name">{student?.name ?? '未知'}</span>
            <span className="undo-dur">{format_duration(deleted_slot)}</span>
          </span>
          <span className="undo-action">
            <svg
              className="undo-action-icon"
              width="13"
              height="13"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <polyline points="1 4 1 10 7 10" />
              <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
            </svg>
            撤销
          </span>
          <span className="undo-progress" />
        </div>
      ) : (
        <div className="delete-zone-hint">
          <span className="delete-zone-hint-arrow" aria-hidden="true">↓</span>
          拖拽至此删除
        </div>
      )}
    </div>
  )
}
