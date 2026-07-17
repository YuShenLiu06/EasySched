// 暂存卡批量删除数量询问弹窗（堆叠卡拖入删除区时弹出）。
// Electron 不支持 window.prompt，故自绘；沿用设计语言 §5.5 弹窗。
import { useEffect, useState } from 'react'
import './StagedDeleteDialog.css'

interface StagedDeleteDialogProps {
  open: boolean
  student_name: string
  total: number
  on_confirm: (count: number) => void
  on_cancel: () => void
}

export function StagedDeleteDialog({
  open,
  student_name,
  total,
  on_confirm,
  on_cancel
}: StagedDeleteDialogProps) {
  const [count, set_count] = useState(1)
  // 每次打开重置为 1
  useEffect(() => {
    if (open) set_count(1)
  }, [open])

  if (!open) return null
  // count 始终 clamp 到 [1, total]，故 value/按钮/确认均直接用 count（消除 value/state 分离）
  const clamp = (n: number): number => Math.min(total, Math.max(1, n))

  return (
    <div className="sdd-overlay" onClick={on_cancel}>
      <div
        className="sdd-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="sdd-title"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={(e) => {
          if (e.key === 'Escape') on_cancel()
        }}
      >
        <div className="sdd-header">
          <h3 id="sdd-title">删除暂存卡</h3>
        </div>
        <div className="sdd-body">
          <p className="sdd-text">
            「{student_name}」共 <b>{total}</b> 张暂存卡，要删除几张？
          </p>
          <div className="sdd-stepper">
            <button
              type="button"
              className="sdd-step"
              onClick={() => set_count((c) => clamp(c - 1))}
              disabled={count <= 1}
              aria-label="减少"
            >
              −
            </button>
            <input
              type="number"
              min={1}
              max={total}
              value={count}
              onChange={(e) => {
                const n = Number(e.target.value)
                set_count(Number.isFinite(n) ? clamp(n) : 1)
              }}
            />
            <button
              type="button"
              className="sdd-step"
              onClick={() => set_count((c) => clamp(c + 1))}
              disabled={count >= total}
              aria-label="增加"
            >
              +
            </button>
          </div>
          <button type="button" className="sdd-all" onClick={() => set_count(total)}>
            全部删除（{total}）
          </button>
        </div>
        <div className="sdd-footer">
          <button type="button" className="btn-ghost" onClick={on_cancel}>
            取消
          </button>
          <button type="button" className="btn-primary" autoFocus onClick={() => on_confirm(count)}>
            删除 {count} 张
          </button>
        </div>
      </div>
    </div>
  )
}
