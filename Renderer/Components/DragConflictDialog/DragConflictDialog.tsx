// 冲突提示弹窗(受控):message 非 null 即显示,点遮罩 / 「知道了」关闭
// 仅单次手动拖拽冲突的轻量提示,不同于主项目 ConflictDialog(后者面向算法批量结果)
import './DragConflictDialog.css'

interface DragConflictDialogProps {
  message: string | null
  on_close: () => void
}

export function DragConflictDialog({ message, on_close }: DragConflictDialogProps) {
  if (message === null) return null
  return (
    <div className="conflict-overlay" onClick={on_close}>
      <div
        className="conflict-dialog"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="conflict-title"
      >
        <div className="conflict-dialog-header">
          {/* 朱砂警示三角(内联 SVG,无外部依赖) */}
          <svg className="conflict-icon" viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
            <path
              fill="currentColor"
              d="M1 21h22L12 2 1 21zm12-3h-2v-2h2v2zm0-4h-2v-4h2v4z"
            />
          </svg>
          <h3 id="conflict-title">排课冲突</h3>
        </div>
        <div className="conflict-dialog-body">{message}</div>
        <div className="conflict-dialog-footer">
          <button onClick={on_close} className="conflict-btn-close">
            知道了
          </button>
        </div>
      </div>
    </div>
  )
}
