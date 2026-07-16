import { use_store } from '@renderer/Store/Store'
import './StudentDetail.css'

// 学生详情弹窗
export function StudentDetail() {
  const { selected_student_id, student_list, slot_list, set_selected_student_id } = use_store()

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

  // 偏好时间（兜底）
  const preferred_hours = student.requirements.preferred_start_hours ?? []

  // 不可上课时间段（兜底）
  const unavailable_periods = student.requirements.unavailable_periods ?? []

  return (
    <div className="student-detail-overlay" onClick={() => set_selected_student_id(null)}>
      <div className="student-detail-modal" onClick={e => e.stopPropagation()}>
        {/* 头部 */}
        <div className="student-detail-header">
          <h2 className="student-detail-title">学生详情</h2>
          <button
            className="student-detail-close"
            onClick={() => set_selected_student_id(null)}
          >
            ×
          </button>
        </div>

        {/* 内容 */}
        <div className="student-detail-content">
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
                {student_slots.map(slot => (
                  <li key={slot.id} className="slot-item">
                    <span className="slot-date">{slot.date}</span>
                    <span className="slot-time">{slot.start} - {slot.end}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
