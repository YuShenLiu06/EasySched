import { useState } from 'react'
import type { TeacherProfile } from '@shared/Types'
import { use_store } from '@renderer/Store/Store'
import { default_teacher_profile } from '@renderer/Lib/Defaults'
import './Onboarding.css'

const WEEKDAYS = [
  { value: 1, label: '周一' },
  { value: 2, label: '周二' },
  { value: 3, label: '周三' },
  { value: 4, label: '周四' },
  { value: 5, label: '周五' },
  { value: 6, label: '周六' },
  { value: 7, label: '周日' }
]

export function Onboarding() {
  const { teacher_save_and_load } = use_store()

  // 初值取自单一来源 Defaults.ts(与偏好设置同源,避免默认值漂移)
  const defaults = default_teacher_profile()
  const [workdays, set_workdays] = useState<number[]>(defaults.workdays)
  const [daily_start, set_daily_start] = useState(defaults.daily_start)
  const [daily_end, set_daily_end] = useState(defaults.daily_end)
  const [rest_start, set_rest_start] = useState(defaults.daily_rest[0])
  const [rest_end, set_rest_end] = useState(defaults.daily_rest[1])

  const handle_submit = async () => {
    const profile: TeacherProfile = {
      workdays,
      daily_start,
      daily_end,
      daily_rest: [rest_start, rest_end]
    }

    await teacher_save_and_load(profile)
  }

  const toggle_workday = (day: number) => {
    set_workdays(prev =>
      prev.includes(day)
        ? prev.filter(d => d !== day)
        : [...prev, day].sort((a, b) => a - b)
    )
  }

  return (
    <div className="onboarding">
      <div className="onboarding-card">
        <h1>欢迎使用 EasySched</h1>
        <p className="onboarding-subtitle">请设置您的工作时间，之后可在设置中修改</p>

        <div className="onboarding-form">
          {/* 工作日选择 */}
          <div className="form-group">
            <label>工作日</label>
            <div className="workdays-selector">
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

          {/* 每日工作时段 */}
          <div className="form-group">
            <label>每日工作时段</label>
            <div className="time-range">
              <input
                type="time"
                value={daily_start}
                onChange={e => set_daily_start(e.target.value)}
              />
              <span>至</span>
              <input
                type="time"
                value={daily_end}
                onChange={e => set_daily_end(e.target.value)}
              />
            </div>
          </div>

          {/* 每日休息时段 */}
          <div className="form-group">
            <label>每日休息时段（午休等）</label>
            <div className="time-range">
              <input
                type="time"
                value={rest_start}
                onChange={e => set_rest_start(e.target.value)}
              />
              <span>至</span>
              <input
                type="time"
                value={rest_end}
                onChange={e => set_rest_end(e.target.value)}
              />
            </div>
          </div>

          {/* 提交按钮 */}
          <div className="form-actions">
            <button
              onClick={handle_submit}
              disabled={workdays.length === 0}
              className="btn-primary"
            >
              开始使用
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
