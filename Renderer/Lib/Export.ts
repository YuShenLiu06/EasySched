import type { ScheduleSlot, Student } from '@shared/Types'

// 星期几映射
const WEEKDAY_MAP: Record<number, string> = {
  1: '周一',
  2: '周二',
  3: '周三',
  4: '周四',
  5: '周五',
  6: '周六',
  7: '周日'
}

/**
 * 导出课程表为 CSV 文件
 * @param slots 课程时间段列表
 * @param students 学生列表
 */
export function csv_export(slots: ScheduleSlot[], students: Student[]): void {
  if (slots.length === 0) {
    alert('当前周没有课程，无法导出')
    return
  }

  // 构建学生名称映射
  const student_name_map = new Map(students.map(s => [s.id, s.name]))

  // CSV 表头
  const headers = ['日期', '星期', '开始', '结束', '学生', '时长(h)', '备注']

  // CSV 数据行
  const rows = slots.map(slot => {
    const date_obj = new Date(slot.date)
    const weekday = WEEKDAY_MAP[(date_obj.getDay() || 7)] || ''

    // 计算时长（小时）
    const start_minutes = time_to_minutes(slot.start)
    const end_minutes = time_to_minutes(slot.end)
    const duration_hours = ((end_minutes - start_minutes) / 60).toFixed(1)

    return [
      slot.date,
      weekday,
      slot.start,
      slot.end,
      student_name_map.get(slot.student_id) || '未知',
      duration_hours,
      '' // 备注留空，后续可扩展
    ]
  })

  // 组合表头和数据
  const csv_content = [
    headers.join(','),
    ...rows.map(row => row.map(cell => `"${cell}"`).join(','))
  ].join('\n')

  // 添加 BOM 以支持 Excel 正确显示中文
  const bom = '﻿'
  const blob = new Blob([bom + csv_content], { type: 'text/csv;charset=utf-8;' })

  // 触发下载
  trigger_download(blob, `课程表_${format_date_for_filename(new Date())}.csv`)
}

/**
 * 导出课程表为图片
 * @param element 要截图的 DOM 元素
 */
export async function image_export(element: HTMLElement): Promise<void> {
  try {
    // 动态导入 html2canvas
    const html2canvas = (await import('html2canvas')).default

    const canvas = await html2canvas(element, {
      backgroundColor: '#ffffff',
      scale: 2, // 提高清晰度
      logging: false
    })

    canvas.toBlob(blob => {
      if (blob) {
        trigger_download(blob, `课程表_${format_date_for_filename(new Date())}.png`)
      }
    })
  } catch (error) {
    console.error('图片导出失败:', error)
    alert('图片导出失败，请确保已安装 html2canvas')
  }
}

// 工具函数

// 时间字符串转分钟数
function time_to_minutes(time: string): number {
  const [hours, minutes] = time.split(':').map(Number)
  return hours * 60 + (minutes || 0)
}

// 格式化日期用于文件名
function format_date_for_filename(date: Date): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}${month}${day}`
}

// 触发浏览器下载
function trigger_download(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  document.body.removeChild(link)
  URL.revokeObjectURL(url)
}
