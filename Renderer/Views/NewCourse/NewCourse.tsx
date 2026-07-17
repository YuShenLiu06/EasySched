import { useEffect, useState } from 'react'
import type { Student, Course, Contact, ScheduleResult, ScheduleSlot, UnavailablePeriod } from '@shared/Types'
import { use_store } from '@renderer/Store/Store'
import { ipc } from '@renderer/Lib/Ipc'
import { ConflictDialog } from '@renderer/Components/ConflictDialog/ConflictDialog'
import { StudentPicker, type StudentPickerValue } from '@renderer/Components/StudentPicker/StudentPicker'
import { time_to_minutes, minutes_to_time } from '@shared/ScheduleLogic'
import './NewCourse.css'

interface NewCourseProps {
  open: boolean
  on_close: () => void
}

export function NewCourse({ open, on_close }: NewCourseProps) {
  const { teacher, slot_list, student_list } = use_store()

  // 学生信息
  const [student_name, set_student_name] = useState('')
  const [contacts, set_contacts] = useState<Contact[]>([
    { type: 'phone', value: '' }
  ])
  // 选中的已有学生（null = 新建）；命中时以其信息预填、可改，提交时 upsert 更新
  const [selected_student_id, set_selected_student_id] = useState<string | null>(null)
  const [existing_created_at, set_existing_created_at] = useState<string | null>(null)

  // 排课要求
  const [date_start, set_date_start] = useState(get_today_date())
  const [date_end, set_date_end] = useState(get_month_later_date())
  const [daily_rest_start, set_daily_rest_start] = useState('12:00')
  const [daily_rest_end, set_daily_rest_end] = useState('13:30')
  const [total_hours, set_total_hours] = useState(10)
  const [lesson_duration, set_lesson_duration] = useState(1)
  const [preferred_start_hours, set_preferred_start_hours] = useState<string[]>([])
  const [unavailable_periods, set_unavailable_periods] = useState<UnavailablePeriod[]>([])

  // 排课结果
  const [schedule_result, set_schedule_result] = useState<ScheduleResult | null>(null)
  const [is_scheduling, set_is_scheduling] = useState(false)

  // 待保存的学生和课程（用于持久化）
  const [pending_student, set_pending_student] = useState<Student | null>(null)
  const [pending_course, set_pending_course] = useState<Course | null>(null)

  // 选择已有学生时：以其信息预填表单（复用为默认、可改）；切回新建时不重置，保留可继续编辑。
  // 深拷贝 contacts / 不可排时段，避免与 Store 中的学生对象共享引用（不可变原则）。
  useEffect(() => {
    const id = selected_student_id
    if (!id) return
    const found = student_list.find(s => s.id === id)
    if (!found) return
    set_existing_created_at(found.created_at)
    set_contacts(
      found.contacts.length > 0
        ? found.contacts.map(c => ({ ...c }))
        : [{ type: 'phone', value: '' }]
    )
    const r = found.requirements
    set_date_start(r.date_range.start)
    set_date_end(r.date_range.end)
    set_daily_rest_start(r.daily_rest[0])
    set_daily_rest_end(r.daily_rest[1])
    set_total_hours(r.total_hours)
    set_lesson_duration(r.lesson_duration)
    set_preferred_start_hours([...r.preferred_start_hours])
    set_unavailable_periods(
      r.unavailable_periods.map(p => ({
        date_range: { start: p.date_range.start, end: p.date_range.end },
        time_range: p.time_range ? [p.time_range[0], p.time_range[1]] : undefined
      }))
    )
  }, [selected_student_id]) // 仅在选中学生变化时预填；student_list 取运行时最新值

  const on_picker_change = (next: StudentPickerValue): void => {
    set_student_name(next.name)
    set_selected_student_id(next.selected_id)
    if (next.selected_id === null) set_existing_created_at(null)
  }

  if (!open) return null

  // 添加联系方式行
  const add_contact = () => {
    set_contacts([...contacts, { type: 'phone', value: '' }])
  }

  // 移除联系方式行
  const remove_contact = (index: number) => {
    set_contacts(contacts.filter((_, i) => i !== index))
  }

  // 更新联系方式
  const update_contact = (index: number, field: keyof Contact, value: string) => {
    const new_contacts = [...contacts]
    new_contacts[index] = { ...new_contacts[index], [field]: value }
    set_contacts(new_contacts)
  }

  // 添加偏好时间
  const add_preferred_hour = () => {
    set_preferred_start_hours([...preferred_start_hours, '14:00'])
  }

  // 移除偏好时间
  const remove_preferred_hour = (index: number) => {
    set_preferred_start_hours(preferred_start_hours.filter((_, i) => i !== index))
  }

  // 更新偏好时间
  const update_preferred_hour = (index: number, value: string) => {
    const new_hours = [...preferred_start_hours]
    new_hours[index] = value
    set_preferred_start_hours(new_hours)
  }

  // 添加不可上课时段
  const add_unavailable_period = () => {
    set_unavailable_periods([
      ...unavailable_periods,
      { date_range: { start: get_today_date(), end: get_today_date() } }
    ])
  }

  // 移除不可上课时段
  const remove_unavailable_period = (index: number) => {
    set_unavailable_periods(unavailable_periods.filter((_, i) => i !== index))
  }

  // 更新不可上课时段
  const update_unavailable_period = (
    index: number,
    field: 'date_start' | 'date_end' | 'time_start' | 'time_end',
    value: string
  ) => {
    const new_periods = [...unavailable_periods]
    const period = { ...new_periods[index] }

    if (field === 'date_start') {
      period.date_range = { ...period.date_range, start: value }
    } else if (field === 'date_end') {
      period.date_range = { ...period.date_range, end: value }
    } else if (field === 'time_start') {
      if (value.trim() === '') {
        // 时间为空，清空 time_range
        delete period.time_range
      } else {
        period.time_range = [value, period.time_range?.[1] || '']
      }
    } else if (field === 'time_end') {
      if (value.trim() === '') {
        // 时间为空，清空 time_range
        delete period.time_range
      } else {
        period.time_range = [period.time_range?.[0] || '', value]
      }
    }

    new_periods[index] = period
    set_unavailable_periods(new_periods)
  }

  // 提交排课
  const handle_submit = async () => {
    if (!teacher) return

    set_is_scheduling(true)

    try {
      // 构造学生数据
      const student: Student = {
        id: selected_student_id ?? generate_id(),
        name: student_name,
        contacts: contacts.filter(c => c.value.trim() !== ''),
        requirements: {
          date_range: {
            start: date_start,
            end: date_end
          },
          daily_rest: [daily_rest_start, daily_rest_end],
          total_hours,
          lesson_duration,
          preferred_start_hours,
          unavailable_periods
        },
        created_at: existing_created_at ?? new Date().toISOString()
      }

      // 构造课程数据
      const course: Course = {
        id: generate_id(),
        student_id: student.id,
        total_hours,
        lesson_duration,
        note: '',
        created_at: new Date().toISOString()
      }

      // 保存到 state 供后续持久化使用
      set_pending_student(student)
      set_pending_course(course)

      // 调用排课引擎
      const result = await ipc.schedule_run({
        course,
        student,
        teacher,
        existing_slots: slot_list
      })

      set_schedule_result(result)

      // 如果有冲突，显示对话框
      if (result.conflicts.length > 0) {
        return
      }

      // 无冲突，直接保存
      await handle_save_success(result, student, course)

    } catch (error) {
      console.error('排课失败:', error)
      alert('排课失败，请检查输入后重试')
    } finally {
      set_is_scheduling(false)
    }
  }

  // 保存成功的排课结果
  const handle_save_success = async (
    result: ScheduleResult,
    student: Student,
    course: Course
  ) => {
    // 先保存学生和课程
    await ipc.student_save(student)
    await ipc.course_save(course)

    // 再保存排课结果
    await ipc.slot_save_many(result.scheduled)
    on_close()
    window.location.reload() // 刷新以更新数据
  }

  // 放弃排课
  const handle_abandon = () => {
    set_schedule_result(null)
  }

  // 存入暂存区
  const handle_stage = async () => {
    if (!schedule_result || !pending_student || !pending_course) return

    // 将冲突项存入暂存区
    const conflict_slots: ScheduleSlot[] = []
    for (const conflict of schedule_result.conflicts) {
      const end = conflict.attempted_start
        ? minutes_to_time(time_to_minutes(conflict.attempted_start) + pending_course.lesson_duration * 60)
        : ''

      conflict_slots.push({
        id: generate_id(),
        course_id: conflict.course_id,
        student_id: conflict.student_id,
        date: conflict.attempted_date || '',
        start: conflict.attempted_start || '',
        end,
        status: 'conflict'
      })
    }

    // 先保存学生和课程
    await ipc.student_save(pending_student)
    await ipc.course_save(pending_course)

    // 冲突卡放入暂存区（status:'conflict' 红框）；其尝试时段在网格以背景事件标红
    await ipc.staged_save_many(conflict_slots)
    // 保存无冲突的排课
    await ipc.slot_save_many(schedule_result.scheduled)

    set_schedule_result(null)
    on_close()
    window.location.reload()
  }

  return (
    <div className="new-course-overlay">
      <div className="new-course-dialog">
        <div className="new-course-header">
          <h2>新建课程</h2>
          <button onClick={on_close} className="btn-close">×</button>
        </div>

        <div className="new-course-body">
          {/* 学生信息 */}
          <section className="form-section">
            <h3>学生信息</h3>

            <div className="form-group">
              <label>姓名 *</label>
              <StudentPicker
                students={student_list}
                value={{ name: student_name, selected_id: selected_student_id }}
                onChange={on_picker_change}
              />
            </div>

            <div className="form-group">
              <label>联系方式</label>
              {contacts.map((contact, index) => (
                <div key={index} className="contact-row">
                  <select
                    value={contact.type}
                    onChange={e => update_contact(index, 'type', e.target.value)}
                  >
                    <option value="phone">电话</option>
                    <option value="wechat">微信</option>
                    <option value="other">其他</option>
                  </select>
                  <input
                    type="text"
                    value={contact.value}
                    onChange={e => update_contact(index, 'value', e.target.value)}
                    placeholder="联系方式"
                  />
                  {contacts.length > 1 && (
                    <button onClick={() => remove_contact(index)} className="btn-remove">
                      删除
                    </button>
                  )}
                </div>
              ))}
              <button onClick={add_contact} className="btn-add">
                + 添加联系方式
              </button>
            </div>
          </section>

          {/* 排课要求 */}
          <section className="form-section">
            <h3>排课要求</h3>

            <div className="form-row">
              <div className="form-group">
                <label>开始日期 *</label>
                <input
                  type="date"
                  value={date_start}
                  onChange={e => set_date_start(e.target.value)}
                />
              </div>
              <div className="form-group">
                <label>结束日期 *</label>
                <input
                  type="date"
                  value={date_end}
                  onChange={e => set_date_end(e.target.value)}
                />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label>总课时 *</label>
                <input
                  type="number"
                  min="1"
                  value={total_hours}
                  onChange={e => set_total_hours(Number(e.target.value))}
                />
              </div>
              <div className="form-group">
                <label>每次时长（小时） *</label>
                <input
                  type="number"
                  min="1"
                  step="1"
                  value={lesson_duration}
                  onChange={e => {
                    const n = Number(e.target.value)
                    set_lesson_duration(Number.isFinite(n) ? Math.floor(n) : 0)
                  }}
                />
              </div>
            </div>

            <div className="form-group">
              <label>每日休息时段</label>
              <div className="time-range">
                <input
                  type="time"
                  value={daily_rest_start}
                  onChange={e => set_daily_rest_start(e.target.value)}
                />
                <span>至</span>
                <input
                  type="time"
                  value={daily_rest_end}
                  onChange={e => set_daily_rest_end(e.target.value)}
                />
              </div>
            </div>

            <div className="form-group">
              <label>偏好时间（希望几点钟开始，可选）</label>
              {preferred_start_hours.map((hour, index) => (
                <div key={index} className="preferred-slot-row">
                  <input
                    type="time"
                    step={3600}
                    value={hour}
                    onChange={e => update_preferred_hour(index, e.target.value)}
                  />
                  <button onClick={() => remove_preferred_hour(index)} className="btn-remove">
                    删除
                  </button>
                </div>
              ))}
              <button onClick={add_preferred_hour} className="btn-add">
                + 添加偏好时间
              </button>
            </div>

            <div className="form-group">
              <label>不可上课时间段（可选）</label>
              {unavailable_periods.map((period, index) => (
                <div key={index} className="unavailable-period-row">
                  <input
                    type="date"
                    value={period.date_range.start}
                    onChange={e => update_unavailable_period(index, 'date_start', e.target.value)}
                  />
                  <span>至</span>
                  <input
                    type="date"
                    value={period.date_range.end}
                    onChange={e => update_unavailable_period(index, 'date_end', e.target.value)}
                  />
                  <input
                    type="time"
                    value={period.time_range?.[0] || ''}
                    onChange={e => update_unavailable_period(index, 'time_start', e.target.value)}
                    placeholder="开始时间（可选）"
                  />
                  <span>至</span>
                  <input
                    type="time"
                    value={period.time_range?.[1] || ''}
                    onChange={e => update_unavailable_period(index, 'time_end', e.target.value)}
                    placeholder="结束时间（可选）"
                  />
                  <button onClick={() => remove_unavailable_period(index)} className="btn-remove">
                    删除
                  </button>
                </div>
              ))}
              <button onClick={add_unavailable_period} className="btn-add">
                + 添加不可上课时段
              </button>
            </div>
          </section>
        </div>

        <div className="new-course-footer">
          <button onClick={on_close} className="btn-secondary">
            取消
          </button>
          <button
            onClick={handle_submit}
            disabled={!student_name.trim() || is_scheduling}
            className="btn-primary"
          >
            {is_scheduling ? '排课中...' : '开始排课'}
          </button>
        </div>
      </div>

      {/* 冲突对话框 */}
      {schedule_result && schedule_result.conflicts.length > 0 && (
        <ConflictDialog
          result={schedule_result}
          on_abandon={handle_abandon}
          on_stage={handle_stage}
        />
      )}
    </div>
  )
}

// 工具函数
function generate_id(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}

function get_today_date(): string {
  const today = new Date()
  return format_date(today)
}

function get_month_later_date(): string {
  const date = new Date()
  date.setMonth(date.getMonth() + 1)
  return format_date(date)
}

function format_date(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}
