// 渲染层时间工具：ScheduleLab 特有、Shared/ScheduleLogic 未提供的部分。
// time_to_minutes / minutes_to_time / time_overlap 一律复用 @shared/ScheduleLogic，
// 这里只放 event-calendar 回调反解析专用的 date_to_slot_parts（Date → {date,time}，本地时间）。

/**
 * Date → { date: 'YYYY-MM-DD', time: 'HH:MM' }
 * event-calendar 解析 'YYYY-MM-DD HH:MM:SS'（无时区后缀）按本地时间，故用本地方法读取。
 * 用于 eventDrop / eventResize 回调把库返回的 Date 反解析成 slot 的 date/start/end。
 */
export function date_to_slot_parts(d: Date): { date: string; time: string } {
  const yyyy = d.getFullYear()
  const mm = String(d.getMonth() + 1).padStart(2, '0')
  const dd = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const min = String(d.getMinutes()).padStart(2, '0')
  return { date: `${yyyy}-${mm}-${dd}`, time: `${hh}:${min}` }
}
