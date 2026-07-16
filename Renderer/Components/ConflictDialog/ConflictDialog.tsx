import type { ScheduleResult, Conflict, ConflictReason } from '@shared/Types'
import './ConflictDialog.css'

interface ConflictDialogProps {
  result: ScheduleResult
  on_abandon: () => void
  on_stage: () => void
}

export function ConflictDialog({ result, on_abandon, on_stage }: ConflictDialogProps) {
  const { conflicts } = result
  const scheduled_count = result.scheduled.length

  // 冲突原因中文映射
  const reason_text: Record<ConflictReason, string> = {
    student_overlap: '与该学生其他课程时间冲突',
    teacher_overlap: '教师已有课程安排',
    teacher_unavailable: '教师非工作时间',
    student_out_of_range: '超出学生日期范围',
    student_rest: '学生休息时间',
    student_daily_limit: '该学生当天已排课（每天仅一次）',
    student_unavailable: '学生该时段不可上课'
  }

  // 按学生分组冲突
  const conflicts_by_student = new Map<string, Conflict[]>()
  for (const conflict of conflicts) {
    const list = conflicts_by_student.get(conflict.student_id) || []
    list.push(conflict)
    conflicts_by_student.set(conflict.student_id, list)
  }

  return (
    <div className="conflict-dialog-overlay">
      <div className="conflict-dialog">
        <div className="conflict-dialog-header">
          <h2>排课冲突</h2>
        </div>

        <div className="conflict-dialog-body">
          <p className="conflict-summary">
            成功安排 <strong>{scheduled_count}</strong> 节课，
            发现 <strong>{conflicts.length}</strong> 个冲突
          </p>

          <div className="conflict-list">
            {Array.from(conflicts_by_student.entries()).map(([student_id, student_conflicts]) => (
              <div key={student_id} className="conflict-group">
                <h3>学生 {student_id}</h3>
                <ul>
                  {student_conflicts.map((conflict, index) => (
                    <li key={index} className="conflict-item">
                      <div className="conflict-reason">
                        {reason_text[conflict.reason]}
                      </div>
                      {conflict.attempted_date && (
                        <div className="conflict-time">
                          尝试时间: {conflict.attempted_date} {conflict.attempted_start}
                        </div>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>

          <div className="conflict-hint">
            💡 提示：冲突项可存入暂存区，之后在周视图中拖拽调整后再保存
          </div>
        </div>

        <div className="conflict-dialog-footer">
          <button onClick={on_abandon} className="btn-abandon">
            放弃所有排课
          </button>
          <button onClick={on_stage} className="btn-stage">
            将冲突存入暂存区
          </button>
        </div>
      </div>
    </div>
  )
}
