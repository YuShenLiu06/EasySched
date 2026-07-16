import { useState } from 'react'
import type { Student, Course, Contact, DayTimeSlot, ScheduleResult, ScheduleSlot } from '@shared/Types'
import { use_store } from '@renderer/Store/Store'
import { ipc } from '@renderer/Lib/Ipc'
import { ConflictDialog } from '@renderer/Components/ConflictDialog/ConflictDialog'
import './NewCourse.css'

interface NewCourseProps {
  open: boolean
  on_close: () => void
}

export function NewCourse({ open, on_close }: NewCourseProps) {
  const { teacher, slot_list } = use_store()

  // 学生信息
  const [student_name, set_student_name] = useState('')
  const [contacts, set_contacts] = useState<Contact[]>([
    { type: 'phone', value: '' }
  ])

  // 排课要求
  const [date_start, set_date_start] = useState(get_today_date())
  const [date_end, set_date_end] = useState(get_month_later_date())
  const [daily_rest_start, set_daily_rest_start] = useState('12:00')
  const [daily_rest_end, set_daily_rest_end] = useState('13:30')
  const [total_hours, set_total_hours] = useState(10)
  const [lesson_duration, set_lesson_duration] = useState(1.5)
  const [preferred_slots, set_preferred_slots] = useState<DayTimeSlot[]>([])

  // 排课结果
  const [schedule_result, set_schedule_result] = useState<ScheduleResult | null>(null)
  const [is_scheduling, set_is_scheduling] = useState(false)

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

  // 添加优先时段
  const add_preferred_slot = () => {
    set_preferred_slots([...preferred_slots, { day: 1, start: '14:00', end: '16:00' }])
  }

  // 移除优先时段
  const remove_preferred_slot = (index: number) => {
    set_preferred_slots(preferred_slots.filter((_, i) => i !== index))
  }

  // 更新优先时段
  const update_preferred_slot = (index: number, field: keyof DayTimeSlot, value: string | number) => {
    const new_slots = [...preferred_slots]
    new_slots[index] = { ...new_slots[index], [field]: value }
    set_preferred_slots(new_slots)
  }

  // 提交排课
  const handle_submit = async () => {
    if (!teacher) return

    set_is_scheduling(true)

    try {
      // 构造学生数据
      const student: Student = {
        id: generate_id(),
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
          preferred_slots
        },
        created_at: new Date().toISOString()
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
      await handle_save_success(result)

    } catch (error) {
      console.error('排课失败:', error)
      alert('排课失败，请检查输入后重试')
    } finally {
      set_is_scheduling(false)
    }
  }

  // 保存成功的排课结果
  const handle_save_success = async (result: ScheduleResult) => {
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
    if (!schedule_result) return

    // 将冲突项存入暂存区
    const conflict_slots: ScheduleSlot[] = []
    for (const conflict of schedule_result.conflicts) {
      conflict_slots.push({
        id: generate_id(),
        course_id: conflict.course_id,
        student_id: conflict.student_id,
        date: conflict.attempted_date || '',
        start: conflict.attempted_start || '',
        end: '', // 需要根据时长计算
        status: 'staged'
      })
    }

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
              <input
                type="text"
                value={student_name}
                onChange={e => set_student_name(e.target.value)}
                placeholder="请输入学生姓名"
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
                  min="0.5"
                  step="0.5"
                  value={lesson_duration}
                  onChange={e => set_lesson_duration(Number(e.target.value))}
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
              <label>优先上课时段（可选）</label>
              {preferred_slots.map((slot, index) => (
                <div key={index} className="preferred-slot-row">
                  <select
                    value={slot.day}
                    onChange={e => update_preferred_slot(index, 'day', Number(e.target.value))}
                  >
                    <option value={1}>周一</option>
                    <option value={2}>周二</option>
                    <option value={3}>周三</option>
                    <option value={4}>周四</option>
                    <option value={5}>周五</option>
                    <option value={6}>周六</option>
                    <option value={7}>周日</option>
                  </select>
                  <input
                    type="time"
                    value={slot.start}
                    onChange={e => update_preferred_slot(index, 'start', e.target.value)}
                  />
                  <span>至</span>
                  <input
                    type="time"
                    value={slot.end}
                    onChange={e => update_preferred_slot(index, 'end', e.target.value)}
                  />
                  <button onClick={() => remove_preferred_slot(index)} className="btn-remove">
                    删除
                  </button>
                </div>
              ))}
              <button onClick={add_preferred_slot} className="btn-add">
                + 添加优先时段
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
