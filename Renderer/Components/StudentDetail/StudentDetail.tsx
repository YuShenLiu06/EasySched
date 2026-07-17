import { use_store } from '@renderer/Store/Store'
import { date_weekday } from '@shared/ScheduleLogic'
import { format_duration } from '@renderer/Lib/SlotToEvent'
import { summarize_schedule, format_recurring, format_date_list } from '@renderer/Lib/ScheduleSummary'
import './StudentDetail.css'

// 周一=1 .. 周日=7（与 ScheduleLogic.date_weekday 返回值对齐）
const WEEKDAY_LABELS = ['周一', '周二', '周三', '周四', '周五', '周六', '周日']

// 学生详情弹窗
export function StudentDetail() {
  const {
    selected_student_id,
    student_list,
    course_list,
    slot_list,
    selected_slot_id,
    set_selected_student_id,
    set_selected_slot_id,
  } = use_store()

  // 关闭弹窗：同时清空学生与卡片选中态，避免脏数据残留
  const close = () => {
    set_selected_student_id(null)
    set_selected_slot_id(null)
  }

  if (!selected_student_id) return null

  const student = student_list.find(s => s.id === selected_student_id)
  if (!student) return null

  // 获取该学生已排课程列表（只显示已排的，不含暂存）
  const student_slots = slot_list
    .filter(slot => slot.student_id === selected_student_id && slot.status === 'scheduled')
    .sort((a, b) => {
      // 按日期和开始时间排序
      if (a.date !== b.date) return a.date.localeCompare(b.date)
      return a.start.localeCompare(b.start)
    })

  // 已排课程合并展示：同日相邻时段合并 + 跨日相同时段(间隔恒定)合并为区间
  const schedule_rows = summarize_schedule(student_slots)

  // 偏好时间（兜底）
  const preferred_hours = student.requirements.preferred_start_hours ?? []

  // 不可上课时间段（兜底）
  const unavailable_periods = student.requirements.unavailable_periods ?? []

  // "本节课程"：仅当由"点击卡片"打开（selected_slot_id 存在）时才渲染顶部面板。
  // 点击的卡片须属于当前选中学生，防止 store 残留导致错位。
  const clicked_slot = selected_slot_id
    ? slot_list.find(s => s.id === selected_slot_id && s.student_id === selected_student_id)
    : undefined
  const clicked_course = clicked_slot
    ? course_list.find(c => c.id === clicked_slot.course_id)
    : undefined
  const clicked_required =
    clicked_course && clicked_course.lesson_duration > 0
      ? Math.round(clicked_course.total_hours / clicked_course.lesson_duration)
      : 0
  const clicked_scheduled = clicked_course
    ? slot_list.filter(s => s.course_id === clicked_course.id && s.status === 'scheduled').length
    : 0

  return (
    <div className="student-detail-overlay" onClick={close}>
      <div className="student-detail-modal" onClick={e => e.stopPropagation()}>
        {/* 头部 */}
        <div className="student-detail-header">
          <h2 className="student-detail-title">学生详情</h2>
          <button
            className="student-detail-close"
            onClick={close}
          >
            ×
          </button>
        </div>

        {/* 内容 */}
        <div className="student-detail-content">
          {/* 本节课程（仅"点击卡片"打开时显示，展示该卡片对应的课程信息） */}
          {clicked_slot && clicked_course && (
            <section className="slot-context">
              <h3 className="section-title">
                本节课程<span className="slot-context-hint">（你点击的卡片）</span>
              </h3>
              <div className="slot-context-when">
                {clicked_slot.date.slice(5)} {WEEKDAY_LABELS[date_weekday(clicked_slot.date) - 1]} ·{' '}
                <span className="mono">{clicked_slot.start}–{clicked_slot.end}</span> ·{' '}
                {format_duration(clicked_slot)}
              </div>
              <div className="slot-context-meta">
                总课时 <span className="num">{clicked_course.total_hours}h</span> · 已排{' '}
                <span className="num">{clicked_scheduled}/{clicked_required}</span> 节
              </div>
              {clicked_course.note && (
                <div className="slot-context-note">备注：{clicked_course.note}</div>
              )}
            </section>
          )}

          {/* 基本信息 */}
          <section className="student-detail-section">
            <h3 className="section-title">基本信息</h3>
            <div className="info-row">
              <span className="info-label">姓名：</span>
              <span className="info-value">{student.name}</span>
            </div>
            <div className="info-row">
              <span className="info-label">联系方式：</span>
              <div className="contact-list">
                {student.contacts.length === 0 ? (
                  <span className="info-empty">无</span>
                ) : (
                  student.contacts.map((contact, index) => (
                    <div key={index} className="contact-item">
                      <span className="contact-type">
                        {contact.type === 'phone' ? '电话' : contact.type === 'wechat' ? '微信' : '其他'}
                      </span>
                      <span className="contact-value">{contact.value}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>

          {/* 排课要求 */}
          <section className="student-detail-section">
            <h3 className="section-title">排课要求</h3>
            <div className="info-row">
              <span className="info-label">总课时：</span>
              <span className="info-value">{student.requirements.total_hours} 小时</span>
            </div>
            <div className="info-row">
              <span className="info-label">每次时长：</span>
              <span className="info-value">{student.requirements.lesson_duration} 小时</span>
            </div>
            <div className="info-row">
              <span className="info-label">日期范围：</span>
              <span className="info-value">
                {student.requirements.date_range.start} 至 {student.requirements.date_range.end}
              </span>
            </div>
            <div className="info-row">
              <span className="info-label">每日休息：</span>
              <span className="info-value">
                {student.requirements.daily_rest[0]} - {student.requirements.daily_rest[1]}
              </span>
            </div>
          </section>

          {/* 偏好时间 */}
          <section className="student-detail-section">
            <h3 className="section-title">偏好时间</h3>
            {preferred_hours.length === 0 ? (
              <p className="info-empty">未设置</p>
            ) : (
              <div className="tag-list">
                {preferred_hours.map((hour, index) => (
                  <span key={index} className="tag">{hour}</span>
                ))}
              </div>
            )}
          </section>

          {/* 不可上课时间段 */}
          <section className="student-detail-section">
            <h3 className="section-title">不可上课时间段</h3>
            {unavailable_periods.length === 0 ? (
              <p className="info-empty">未设置</p>
            ) : (
              <ul className="period-list">
                {unavailable_periods.map((period, index) => (
                  <li key={index} className="period-item">
                    <span className="period-date">
                      {period.date_range.start} 至 {period.date_range.end}
                    </span>
                    {period.time_range && (
                      <span className="period-time">
                        （{period.time_range[0]} - {period.time_range[1]}）
                      </span>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 已排课程 */}
          <section className="student-detail-section">
            <h3 className="section-title">已排课程</h3>
            {student_slots.length === 0 ? (
              <p className="info-empty">暂无</p>
            ) : (
              <ul className="slot-list">
                {schedule_rows.map(row => {
                  const date_label =
                    row.kind === 'weekly' ? format_recurring(row.weekdays)
                      : row.kind === 'dates' ? format_date_list(row.dates)
                        : row.date
                  const time_label =
                    row.kind === 'day'
                      ? row.spans.map(s => `${s.start}-${s.end}`).join('、')
                      : `${row.span.start}-${row.span.end}`
                  const key =
                    row.kind === 'weekly' ? `weekly|${row.first}|${row.span.start}`
                      : row.kind === 'dates' ? `dates|${row.dates[0]}|${row.span.start}`
                        : `day|${row.date}`
                  return (
                    <li key={key} className="slot-item">
                      <span className="slot-date">{date_label}</span>
                      <span className="slot-time">{time_label}</span>
                    </li>
                  )
                })}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
