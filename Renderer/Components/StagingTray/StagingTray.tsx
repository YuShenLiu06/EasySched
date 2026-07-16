import { useState } from 'react'
import { useDroppable } from '@dnd-kit/core'
import { use_store } from '@renderer/Store/Store'
import { DraggableCard } from '../CourseCard/DraggableCard'
import './StagingTray.css'

interface StagingTrayProps {
  is_dragging: boolean // 是否正在拖拽（强制展开）
}

// 底部暂存区抽屉
export function StagingTray({ is_dragging }: StagingTrayProps) {
  const { staged_list, student_list, set_selected_student_id, staged_delete } = use_store()
  const [is_expanded, set_is_expanded] = useState(false)

  // 学生名映射
  const student_name_map = new Map(student_list.map(s => [s.id, s.name]))

  // 拖放目标
  const { setNodeRef, isOver } = useDroppable({
    id: 'staging-zone'
  })

  // 拖拽时强制展开
  const should_expand = is_expanded || is_dragging

  return (
    <div
      className={`staging-tray ${should_expand ? 'expanded' : ''}`}
      onMouseEnter={() => set_is_expanded(true)}
      onMouseLeave={() => set_is_expanded(false)}
    >
      {/* hot zone：几像素高的透明触发区 */}
      <div className="staging-tray-hotzone" />

      {/* 暂存区内容 */}
      <div
        ref={setNodeRef}
        className={`staging-tray-content ${isOver ? 'highlight' : ''}`}
      >
        <div className="staging-tray-header">
          <h3 className="staging-tray-title">暂存区</h3>
          {isOver && <span className="staging-tray-hint">松开放入暂存区</span>}
        </div>

        {staged_list.length === 0 ? (
          <p className="staging-tray-empty">暂存区为空</p>
        ) : (
          <div className="staging-tray-cards">
            {staged_list.map(slot => (
              <div
                key={slot.id}
                className="staging-tray-card-wrapper"
              >
                <DraggableCard
                  slot={slot}
                  student_name={student_name_map.get(slot.student_id)}
                  on_click={() => set_selected_student_id(slot.student_id)}
                  on_delete={() => staged_delete(slot.id)}
                  compact
                />
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
