// 冲突徽标(右上角,VSCode 合并冲突编辑器风格)
// 暂存区存在未解决的冲突卡(status==='conflict')时出现;提供计数 + 上/下一个快速切换。
// 冲突卡被拖回网格合法空位即「合并」解决;全部解决后本组件不渲染(报警消失)。

interface ConflictBadgeProps {
  count: number
  active_index: number // 0 基,徽标会自行 clamp 到 [0, count-1]
  on_prev: () => void
  on_next: () => void
}

export function ConflictBadge({ count, active_index, on_prev, on_next }: ConflictBadgeProps) {
  if (count <= 0) return null
  const pos = Math.min(Math.max(active_index, 0), count - 1)
  return (
    <div className="conflict-badge" role="group" aria-label="未解决冲突">
      <span aria-hidden="true">⚠</span>
      <span className="conflict-badge-count">{count} 冲突</span>
      <div className="conflict-badge-nav">
        <button type="button" className="conflict-badge-btn" onClick={on_prev} aria-label="上一个冲突">
          ‹
        </button>
        <span className="conflict-badge-pos">{pos + 1}/{count}</span>
        <button type="button" className="conflict-badge-btn" onClick={on_next} aria-label="下一个冲突">
          ›
        </button>
      </div>
    </div>
  )
}
