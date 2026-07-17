// 学生选择器（姓名联想下拉）· NewCourse / AddSingleLesson 共用
// 受控组件：value = { name, selected_id }；输入即筛选 student_list，点选带入已有学生；
// 文本与已选学生姓名不一致时 selected_id 置 null（视为新建）。
import { useEffect, useId, useMemo, useState, type ChangeEvent, type KeyboardEvent } from 'react'
import type { Student } from '@shared/Types'
import { filter_students_by_name } from '@renderer/Lib/StudentFilter'
import './StudentPicker.css'

export interface StudentPickerValue {
  name: string
  selected_id: string | null
}

interface StudentPickerProps {
  students: Student[]
  value: StudentPickerValue
  onChange: (next: StudentPickerValue) => void
  placeholder?: string
}

export function StudentPicker({
  students,
  value,
  onChange,
  placeholder = '请输入学生姓名'
}: StudentPickerProps) {
  const [open, set_open] = useState(false)
  const [active_index, set_active_index] = useState(0)
  const list_id = useId()

  const matches = useMemo(
    () => filter_students_by_name(students, value.name),
    [students, value.name]
  )

  // 聚焦且有学生数据时展开（空查询展示全部，便于浏览/筛选）
  const show_list = open && students.length > 0

  // 匹配集变化后，活动索引越界（含负数）则归零
  useEffect(() => {
    if (active_index < 0 || active_index >= matches.length) set_active_index(0)
  }, [matches.length, active_index])

  const pick = (student: Student): void => {
    onChange({ name: student.name, selected_id: student.id })
    set_open(false)
  }

  const on_input_change = (e: ChangeEvent<HTMLInputElement>): void => {
    const text = e.target.value
    const selected = students.find(s => s.id === value.selected_id) ?? null
    // 文本仍与已选学生姓名完全一致 → 保留选中；否则视为新建（清空 selected_id）
    const still_selected = selected !== null && selected.name === text
    onChange({ name: text, selected_id: still_selected ? selected.id : null })
  }

  const on_key_down = (e: KeyboardEvent<HTMLInputElement>): void => {
    if (!show_list) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      set_active_index(i => Math.min(i + 1, Math.max(0, matches.length - 1)))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      set_active_index(i => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      const cur = matches[active_index]
      if (cur) {
        e.preventDefault()
        pick(cur)
      }
    } else if (e.key === 'Escape') {
      set_open(false)
    }
  }

  const has_badge = value.selected_id !== null

  return (
    <div className={`student-picker${has_badge ? ' has-badge' : ''}`}>
      <input
        type="text"
        className="student-picker-input"
        role="combobox"
        aria-expanded={show_list}
        aria-controls={list_id}
        aria-autocomplete="list"
        autoComplete="off"
        value={value.name}
        placeholder={placeholder}
        onChange={on_input_change}
        onFocus={() => set_open(true)}
        onBlur={() => set_open(false)}
        onKeyDown={on_key_down}
      />
      {has_badge && <span className="student-picker-badge">已有</span>}
      {show_list && (
        <ul id={list_id} role="listbox" className="student-picker-list">
          {matches.length === 0 ? (
            <li className="student-picker-empty">无匹配，将作为新学生</li>
          ) : (
            matches.map((s, i) => (
              <li
                key={s.id}
                role="option"
                aria-selected={i === active_index}
                className={`student-picker-item${i === active_index ? ' is-active' : ''}`}
                // mousedown 先于 blur 触发，preventDefault 阻止输入失焦，确保点选生效
                onMouseDown={(e) => {
                  e.preventDefault()
                  pick(s)
                }}
                onMouseEnter={() => set_active_index(i)}
              >
                <span className="student-picker-name">{s.name}</span>
                {s.contacts[0]?.value && (
                  <span className="student-picker-contact">{s.contacts[0].value}</span>
                )}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}
