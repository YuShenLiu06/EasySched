// 偏好设置模态(受控):编辑教师档案(工作日 / 工作时段 / 午休),保存经 teacher_save_and_load。
// 兑现 Onboarding「之后可在设置中修改」的承诺。沿用设计语言 §5.5 弹窗语言(同 DragConflictDialog)。
// 外层控制显隐,内层表单每次打开重新挂载 → 字段始终从最新 teacher 预填,无残留未保存编辑。
import { useState } from 'react'
import type { TeacherProfile } from '@shared/Types'
import { use_store } from '@renderer/Store/Store'
import { default_teacher_profile } from '@renderer/Lib/Defaults'
import './Preferences.css'

const WEEKDAYS = [
  { value: 1, label: '一' },
  { value: 2, label: '二' },
  { value: 3, label: '三' },
  { value: 4, label: '四' },
  { value: 5, label: '五' },
  { value: 6, label: '六' },
  { value: 7, label: '日' }
]

interface PreferencesProps {
  open: boolean
  on_close: () => void
}

export function Preferences({ open, on_close }: PreferencesProps) {
  // 外层早退:关闭时不挂载内层,打开时内层重新初始化(从最新 teacher 取值)
  if (!open) return null
  return <PreferencesForm on_close={on_close} />
}

function PreferencesForm({ on_close }: { on_close: () => void }) {
  const { teacher, teacher_save_and_load } = use_store()
  // 初值:当前 teacher 优先,缺失字段回落默认(单一来源 Defaults.ts)
  const base = teacher ?? default_teacher_profile()
  const [workdays, set_workdays] = useState<number[]>(base.workdays)
  const [daily_start, set_daily_start] = useState(base.daily_start)
  const [daily_end, set_daily_end] = useState(base.daily_end)
  const [rest_start, set_rest_start] = useState(base.daily_rest[0])
  const [rest_end, set_rest_end] = useState(base.daily_rest[1])
  const [saving, set_saving] = useState(false)

  const toggle_workday = (day: number): void => {
    set_workdays(prev =>
      prev.includes(day) ? prev.filter(d => d !== day) : [...prev, day].sort((a, b) => a - b)
    )
  }

  const handle_submit = async (): Promise<void> => {
    const profile: TeacherProfile = {
      workdays,
      daily_start,
      daily_end,
      daily_rest: [rest_start, rest_end]
    }
    set_saving(true)
    try {
      await teacher_save_and_load(profile)
      on_close()
    } catch (error) {
      console.error('偏好保存失败:', error)
    } finally {
      set_saving(false)
    }
  }

  return (
    <div className="pref-overlay" onClick={on_close}>
      <div
        className="pref-dialog"
        onClick={e => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="pref-title"
      >
        <button className="pref-close" onClick={on_close} aria-label="关闭" type="button">
          ×
        </button>
        <div className="pref-header">
          <h3 id="pref-title">偏好设置</h3>
          <p className="pref-sub">调整工作日与时段，保存后排课范围即时更新</p>
        </div>

        <div className="pref-body">
          <div className="pref-group">
            <span className="pref-label">工作日</span>
            <div className="pref-workdays">
              {WEEKDAYS.map(day => {
                const on = workdays.includes(day.value)
                return (
                  <button
                    key={day.value}
                    type="button"
                    className={`day-chip${on ? ' is-on' : ''}`}
                    onClick={() => toggle_workday(day.value)}
                    aria-pressed={on}
                  >
                    {day.label}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="pref-group">
            <span className="pref-label">每日工作时段</span>
            <div className="pref-time-range">
              <input type="time" value={daily_start} onChange={e => set_daily_start(e.target.value)} />
              <span className="pref-time-sep">至</span>
              <input type="time" value={daily_end} onChange={e => set_daily_end(e.target.value)} />
            </div>
          </div>

          <div className="pref-group">
            <span className="pref-label">每日休息时段（午休等）</span>
            <div className="pref-time-range">
              <input type="time" value={rest_start} onChange={e => set_rest_start(e.target.value)} />
              <span className="pref-time-sep">至</span>
              <input type="time" value={rest_end} onChange={e => set_rest_end(e.target.value)} />
            </div>
          </div>
        </div>

        <div className="pref-footer">
          <button
            type="button"
            className="btn-primary"
            onClick={handle_submit}
            disabled={workdays.length === 0 || saving}
          >
            保存
          </button>
        </div>
      </div>
    </div>
  )
}
