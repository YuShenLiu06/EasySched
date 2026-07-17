// 新增单节课程模态(受控)：选学生 + 设时长 → 生成一张暂存卡（status:'staged'）。
// 不走贪心引擎；老师再把暂存卡拖到周课表落位（复用既有 staged→网格 拖拽与硬冲突检测）。
// 沿用设计语言 §5.5 弹窗语言（同 Preferences / NewCourse）。外层控制显隐，内层每次打开重新挂载 → 无残留。
import { useState } from 'react'
import type { Student, Course, ScheduleSlot, Contact } from '@shared/Types'
import { StudentPicker, type StudentPickerValue } from '@renderer/Components/StudentPicker/StudentPicker'
import { use_store } from '@renderer/Store/Store'
import { ipc } from '@renderer/Lib/Ipc'
import {
  DEFAULT_LESSON_DURATION,
  DEFAULT_REST_START,
  DEFAULT_REST_END,
  work_start_end
} from '@renderer/Lib/Defaults'
import { time_to_minutes, minutes_to_time } from '@shared/ScheduleLogic'
import './AddSingleLesson.css'

interface AddSingleLessonProps {
  open: boolean
  on_close: () => void
}

export function AddSingleLesson({ open, on_close }: AddSingleLessonProps) {
  // 关闭时不挂载内层 → 打开时字段重新初始化，无残留未保存编辑
  if (!open) return null
  return <AddSingleLessonForm on_close={on_close} />
}

function AddSingleLessonForm({ on_close }: { on_close: () => void }) {
  const { teacher, student_list, staged_save_many, data_load } = use_store()

  const [picker_value, set_picker_value] = useState<StudentPickerValue>({ name: '', selected_id: null })
  const [contact, set_contact] = useState<Contact>({ type: 'phone', value: '' })
  const [lesson_duration, set_lesson_duration] = useState<number>(DEFAULT_LESSON_DURATION)
  const [note, set_note] = useState('')
  const [saving, set_saving] = useState(false)

  const is_new = picker_value.selected_id === null

  // 选已有学生时，时长默认取其 requirements.lesson_duration；切回新建回落默认。
  // 事件驱动（非 effect），避免 student_list 引用变化覆盖用户手改。
  const handle_picker_change = (next: StudentPickerValue): void => {
    set_picker_value(next)
    if (next.selected_id) {
      const found = student_list.find(s => s.id === next.selected_id)
      const d = found?.requirements.lesson_duration
      if (d && d > 0) set_lesson_duration(d)
    } else {
      set_lesson_duration(DEFAULT_LESSON_DURATION)
    }
  }

  const handle_submit = async (): Promise<void> => {
    const name = picker_value.name.trim()
    if (!name || !lesson_duration || lesson_duration <= 0 || saving) return

    set_saving(true)
    try {
      const now_iso = new Date().toISOString()
      const today = today_str()
      const start = work_start_end(teacher).work_start
      const end = minutes_to_time(time_to_minutes(start) + lesson_duration * 60)

      let student_id: string
      let student_to_save: Student | null = null
      const existing = picker_value.selected_id
        ? student_list.find(s => s.id === picker_value.selected_id) ?? null
        : null

      if (existing) {
        // 已有学生：复用其信息，不改记录
        student_id = existing.id
      } else {
        // 新学生：给宽松默认要求（硬冲突检测不依赖 requirements）
        const new_id = generate_id()
        student_id = new_id
        student_to_save = {
          id: new_id,
          name,
          contacts: contact.value.trim() !== '' ? [contact] : [],
          requirements: {
            date_range: { start: today, end: add_years_str(today, 1) },
            daily_rest: [DEFAULT_REST_START, DEFAULT_REST_END],
            total_hours: lesson_duration,
            lesson_duration,
            preferred_start_hours: [],
            unavailable_periods: []
          },
          created_at: now_iso
        }
      }

      const course: Course = {
        id: generate_id(),
        student_id,
        total_hours: lesson_duration,
        lesson_duration,
        kind: 'single',
        note: note.trim() || undefined,
        created_at: now_iso
      }

      // 占位 date/start/end：满足 end-start=时长即可；落点拖拽时会用网格位置覆盖
      const slot: ScheduleSlot = {
        id: generate_id(),
        course_id: course.id,
        student_id,
        date: today,
        start,
        end,
        status: 'staged'
      }

      if (student_to_save) await ipc.student_save(student_to_save)
      await ipc.course_save(course)
      await staged_save_many([slot]) // 先 IPC 再 set，即时出卡（无 reload）
      await data_load() // 刷新 student_list/course_list：新学生落盘后暂存卡才能显示其姓名
      on_close()
    } catch (error) {
      console.error('新增单节课程失败:', error)
      alert('新增单节课程失败，请重试')
    } finally {
      set_saving(false)
    }
  }

  const can_submit = picker_value.name.trim() !== '' && lesson_duration > 0 && !saving

  return (
    <div className="asl-overlay">
      <div
        className="asl-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="asl-title"
        onKeyDown={(e) => {
          if (e.key === 'Escape') on_close()
        }}
      >
        <button className="asl-close" onClick={on_close} aria-label="关闭" type="button">
          ×
        </button>
        <div className="asl-header">
          <h3 id="asl-title">新增单节课程</h3>
          <p className="asl-sub">选学生、设时长，提交后生成一张暂存卡，再拖到课表落位</p>
        </div>

        <div className="asl-body">
          <div className="asl-group">
            <label className="asl-label">学生 *</label>
            <StudentPicker
              students={student_list}
              value={picker_value}
              onChange={handle_picker_change}
            />
            {is_new ? (
              <div className="asl-contact">
                <select
                  value={contact.type}
                  onChange={e => set_contact({ ...contact, type: e.target.value as Contact['type'] })}
                >
                  <option value="phone">电话</option>
                  <option value="wechat">微信</option>
                  <option value="other">其他</option>
                </select>
                <input
                  type="text"
                  value={contact.value}
                  onChange={e => set_contact({ ...contact, value: e.target.value })}
                  placeholder="联系方式（可选）"
                />
              </div>
            ) : (
              <p className="asl-hint">将复用该学生的已有信息</p>
            )}
          </div>

          <div className="asl-group">
            <label className="asl-label">每次时长（小时）*</label>
            <input
              type="number"
              min="0.5"
              step="0.5"
              value={lesson_duration}
              onChange={e => {
                const n = Number(e.target.value)
                set_lesson_duration(Number.isFinite(n) && n > 0 ? n : 0)
              }}
            />
          </div>

          <div className="asl-group">
            <label className="asl-label">备注（可选）</label>
            <input
              type="text"
              value={note}
              onChange={e => set_note(e.target.value)}
              placeholder="如：补课 / 试听"
            />
          </div>
        </div>

        <div className="asl-footer">
          <button type="button" className="btn-ghost" onClick={on_close}>
            取消
          </button>
          <button
            type="button"
            className="btn-primary"
            onClick={handle_submit}
            disabled={!can_submit}
            autoFocus
          >
            {saving ? '生成中...' : '加入暂存区'}
          </button>
        </div>
      </div>
    </div>
  )
}

// 工具函数（与 NewCourse 同风格；日期格式化为本地时区 YYYY-MM-DD）
function generate_id(): string {
  return `${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}

function today_str(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

function add_years_str(yyyy_mm_dd: string, years: number): string {
  const d = new Date(yyyy_mm_dd)
  d.setFullYear(d.getFullYear() + years)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
