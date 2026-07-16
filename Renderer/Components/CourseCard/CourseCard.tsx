import type { ScheduleSlot } from '@shared/Types'
import './CourseCard.css'

interface CourseCardProps {
  slot: ScheduleSlot
  student_name?: string
}

export function CourseCard({ slot, student_name }: CourseCardProps) {
  // 计算时长（小时）
  const start_minutes = time_to_minutes(slot.start)
  const end_minutes = time_to_minutes(slot.end)
  const duration_hours = (end_minutes - start_minutes) / 60

  // 格式化时长显示
  const duration_text = duration_hours >= 1
    ? (duration_hours % 1 === 0 ? `${duration_hours}h` : `${duration_hours.toFixed(1)}h`)
    : `${Math.round(duration_hours * 60)}min`

  return (
    <div
      className="course-card"
      style={{
        // 最小高度 1 小时，按比例扩展
        height: `${Math.max(duration_hours, 1) * 60}px`
      }}
    >
      <div className="course-card-content">
        <div className="course-student">{student_name || '未知学生'}</div>
        <div className="course-time">{slot.start} - {slot.end}</div>
        <div className="course-duration">{duration_text}</div>
      </div>
    </div>
  )
}

// 工具函数：时间字符串转分钟数
function time_to_minutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + minutes
}
