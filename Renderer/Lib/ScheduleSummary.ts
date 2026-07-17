import type { ScheduleSlot } from '@shared/Types'
import { time_to_minutes } from '@shared/ScheduleLogic'

// 已排课程"合并展示"用的摘要行：
//  - day：单个日期 + 一或多个时段（同日多段用「、」连接，时段已合并相邻/重叠）；
//  - weekly：跨日相同时段且呈「周规律」（固定若干 weekday，区间内无缺周）→ 每周X、Y + 时段；
//  - dates：跨日相同时段但不呈周规律 → 具体日期压缩列表（如 16-19、21、23）+ 时段。
export type ScheduleSummaryRow =
  | { kind: 'day'; date: string; spans: Span[] }
  | { kind: 'weekly'; weekdays: number[]; span: Span; first: string }
  | { kind: 'dates'; dates: string[]; span: Span }

interface Span {
  start: string // "HH:MM"
  end: string // "HH:MM"
}

// 解析后的日期：year/month/day + 自 1970-01-01 起的天数（UTC，用于排序/判连续）
interface ParsedDate {
  year: number
  month: number
  day: number
  days: number
}

// weekday: 1=周一 .. 7=周日（与 ScheduleLogic.date_weekday 对齐）
const WEEKDAY_NAMES = ['', '周一', '周二', '周三', '周四', '周五', '周六', '周日']
const MS_PER_DAY = 86_400_000

/** 将一组已排课时合并为紧凑的摘要行。纯函数，不改变入参。 */
export function summarize_schedule(slots: ScheduleSlot[]): ScheduleSummaryRow[] {
  if (slots.length === 0) return []

  // 规则一：按日期分组，合并同日内相邻/重叠的时段
  const by_date = new Map<string, ScheduleSlot[]>()
  for (const slot of slots) {
    const list = by_date.get(slot.date)
    if (list) list.push(slot)
    else by_date.set(slot.date, [slot])
  }
  const day_spans = new Map<string, Span[]>()
  for (const [date, day_slots] of by_date) {
    day_spans.set(date, merge_day_spans(day_slots))
  }

  // 展开为 (date, span) 记录，便于跨日按"时段签名"分组
  const records: { date: string; span: Span }[] = []
  for (const [date, spans] of day_spans) {
    for (const span of spans) records.push({ date, span })
  }

  // 规则二：按时段签名分组，跨日相同时段 → 周规律(weekly) 或 具体日期列表(dates)
  const by_time = new Map<string, { date: string; span: Span }[]>()
  for (const record of records) {
    const key = span_key(record.span)
    const list = by_time.get(key)
    if (list) list.push(record)
    else by_time.set(key, [record])
  }

  const consumed = new Set<string>() // `${date}|${span_key}`，标记已被 weekly/dates 行吃掉
  const rows: ScheduleSummaryRow[] = []
  for (const group of by_time.values()) {
    if (group.length < 2) continue // 仅 1 天的时段 → 留给单日行
    const sorted = [...group].sort((a, b) => a.date.localeCompare(b.date))
    const dates = sorted.map(r => r.date)
    for (const r of sorted) consumed.add(`${r.date}|${span_key(r.span)}`)

    const weekdays = detect_weekly(dates)
    if (weekdays) {
      rows.push({ kind: 'weekly', weekdays, span: sorted[0].span, first: sorted[0].date })
    } else {
      rows.push({ kind: 'dates', dates, span: sorted[0].span })
    }
  }

  // 剩余（仅 1 天的时段）按日期聚合 → 单日行；同日多时段按「、」连接
  const remaining_by_date = new Map<string, Span[]>()
  for (const record of records) {
    if (consumed.has(`${record.date}|${span_key(record.span)}`)) continue
    const list = remaining_by_date.get(record.date)
    if (list) list.push(record.span)
    else remaining_by_date.set(record.date, [record.span])
  }
  for (const [date, spans] of remaining_by_date) {
    rows.push({ kind: 'day', date, spans: spans.sort((a, b) => a.start.localeCompare(b.start)) })
  }

  // 所有行按起始日期升序
  return rows.sort((a, b) => row_start_date(a).localeCompare(row_start_date(b)))
}

/**
 * 周规律判定：返回出现的 weekday 列表（1=周一..7=周日，升序），不规律返回 null。
 * 判据（须全部满足）：
 *  1) 跨度 ≥ 7 天；
 *  2) 每个 weekday 至少出现 2 次（证明"重复"，排除一次性聚集如 16、17、18、19、21、23）；
 *  3) 在 [首日, 末日] 内，每个属于该 weekday 集合的日期都存在（无缺周）。
 */
function detect_weekly(dates: string[]): number[] | null {
  if (dates.length < 2) return null
  const sorted = [...dates].sort()
  const min_days = to_days(sorted[0])
  const max_days = to_days(sorted[sorted.length - 1])
  if (max_days - min_days < 7) return null // 不足一周，无法声称"每周"

  const date_set = new Set(sorted)
  const weekday_count = new Map<number, number>()
  for (const d of sorted) {
    const w = utc_weekday(to_days(d))
    weekday_count.set(w, (weekday_count.get(w) ?? 0) + 1)
  }
  // 每个 weekday 须 ≥2 次：否则是一次性聚集，不算"每周"
  if ([...weekday_count.values()].some(c => c < 2)) return null

  const weekday_set = new Set(weekday_count.keys())
  // 完整性：区间内每个属于 weekday_set 的日期都必须存在（无缺周）
  for (let t = min_days; t <= max_days; t++) {
    if (weekday_set.has(utc_weekday(t)) && !date_set.has(from_days(t))) return null
  }
  return [...weekday_set].sort((a, b) => a - b)
}

// 合并同日内相邻/重叠的时段（相邻定义：上一段 end >= 当前 start）
// 注：仅修改本地累加器对象，不改变入参 slot。
function merge_day_spans(day_slots: ScheduleSlot[]): Span[] {
  const sorted = [...day_slots].sort((a, b) => a.start.localeCompare(b.start))
  const spans: Span[] = []
  for (const slot of sorted) {
    const last = spans[spans.length - 1]
    if (last && time_to_minutes(last.end) >= time_to_minutes(slot.start)) {
      // 相邻/重叠 → 延伸到较晚的 end（"HH:MM" 字典序即时间序）
      if (slot.end > last.end) last.end = slot.end
    } else {
      spans.push({ start: slot.start, end: slot.end })
    }
  }
  return spans
}

/** 把 weekday 列表格式化为 recurrence 文案：[6,7]→"每周六、周日"；[1..7]→"每天"。
 *  注：前缀为「每」，weekday 名自带「周」(周六/周日/周一…) → "每"+"周六" = "每周六"。 */
export function format_recurring(weekdays: number[]): string {
  if (weekdays.length === 7) return '每天'
  return '每' + weekdays.map(w => WEEKDAY_NAMES[w]).join('、')
}

/**
 * 把日期列表压缩为带"月份"的紧凑文案，按年-月分组（始终带月份，避免"月份丢失"）：
 *  - 单月：单行，如 ['…-08-16','…-08-17','…-08-18','…-08-19','…-08-21','…-08-23'] → "8月 16-19、21、23"；
 *  - 跨月：每行一个月，用 "\n" 分隔，如 7月底+8月初 → "7月 30、31\n8月 02、05"
 *    （渲染处 .slot-date 用 white-space:pre-line 让换行生效）。
 * 每个月份组内用日号压缩连续日（"16-19、21、23"），不重复月份。
 */
export function format_date_list(dates: string[]): string {
  const parsed: ParsedDate[] = dates
    .map(d => {
      const [year, month, day] = d.split('-').map(Number)
      return { year, month, day, days: Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY) }
    })
    .sort((a, b) => a.days - b.days)

  // 按年-月分组（保持时序；跨月各成一段，每段自带"X月"前缀）
  const month_groups: { year: number; month: number; items: ParsedDate[] }[] = []
  for (const p of parsed) {
    const last = month_groups[month_groups.length - 1]
    if (last && last.year === p.year && last.month === p.month) last.items.push(p)
    else month_groups.push({ year: p.year, month: p.month, items: [p] })
  }

  return month_groups
    .map(g => `${g.month}月 ${compress_day_runs(g.items)}`)
    .join('\n')
}

// 把同月内的日期压缩为段：[16,17,18,19,21,23] → "16-19、21、23"（连续日用起止区间，单日用日号）
function compress_day_runs(items: ParsedDate[]): string {
  const runs: ParsedDate[][] = []
  for (const it of items) {
    const last = runs[runs.length - 1]
    if (last && it.days === last[last.length - 1].days + 1) last.push(it)
    else runs.push([it])
  }
  return runs
    .map(run => (run.length === 1 ? `${run[0].day}` : `${run[0].day}-${run[run.length - 1].day}`))
    .join('、')
}

function row_start_date(row: ScheduleSummaryRow): string {
  if (row.kind === 'weekly') return row.first
  if (row.kind === 'dates') return row.dates[0]
  return row.date
}

function span_key(span: Span): string {
  return `${span.start}-${span.end}`
}

function pad(n: number): string {
  return String(n).padStart(2, '0')
}

// "YYYY-MM-DD" ↔ 自 1970-01-01 起的天数（UTC，避免时区/DST 漂移）
function to_days(date: string): number {
  const [year, month, day] = date.split('-').map(Number)
  return Math.floor(Date.UTC(year, month - 1, day) / MS_PER_DAY)
}

function from_days(days: number): string {
  const dt = new Date(days * MS_PER_DAY)
  return `${dt.getUTCFullYear()}-${pad(dt.getUTCMonth() + 1)}-${pad(dt.getUTCDate())}`
}

function utc_weekday(days: number): number {
  const js = new Date(days * MS_PER_DAY).getUTCDay() // 0=周日 .. 6=周六
  return js === 0 ? 7 : js // → 1=周一 .. 7=周日
}
