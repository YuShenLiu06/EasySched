import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react'
import type { DragEvent as ReactDragEvent } from 'react'
// @event-calendar/core（v4.7.0）无内置 React 组件，用 createCalendar 函数式 API。
// 注：核心包可能不带 .d.ts；vite dev 用 esbuild 不校验类型可正常运行，
// 若 `npm run typecheck` 报找不到类型，按 README 说明加 declare module 兜底。
import { createCalendar, destroyCalendar, TimeGrid, Interaction } from '@event-calendar/core'
import '@event-calendar/core/index.css'
import type { EcEvent } from '@renderer/Lib/SlotToEvent'
import { time_to_minutes } from '@shared/ScheduleLogic'
import type { ScheduleSlot } from '@shared/Types'

// 库回调 info 里透传的指针事件（运行时是 pointerup 的 PointerEvent），只取屏幕坐标
export interface EcJsEvent {
  clientX: number
  clientY: number
  pointerType?: string
}

// ec.dateFromPoint(x,y) 返回值（库内部用 document.elementsFromPoint 穿透叠加层找 day cell）
export interface EcDateFromPointInfo {
  date: Date
  allDay: boolean
  resource?: unknown
  disabled?: boolean
}

export interface EcDropInfo {
  event: { id: string; start: Date; end: Date; extendedProps: { slot: ScheduleSlot } }
  oldEvent: { start: Date; end: Date }
  jsEvent: EcJsEvent
  revert: () => void
}
export interface EcResizeInfo {
  event: { id: string; start: Date; end: Date }
  revert: () => void
}
export interface CalendarCallbacks {
  on_event_drop: (info: EcDropInfo) => void
  on_event_resize: (info: EcResizeInfo) => void
  // 网格卡片开始被拖拽时触发（用于驱动「拖向暂存区」的实时高亮反馈）
  on_event_drag_start?: () => void
  // 卡片点击回调（用于选中卡片）
  on_event_click?: (slot: ScheduleSlot) => void
}

// 暴露给父组件的命令式句柄：暂存→网格放回时用 dateFromPoint 算目标时间
export interface EcHandle {
  date_from_point: (x: number, y: number) => EcDateFromPointInfo | null
}

interface Props {
  events: EcEvent[]
  initial_date: string
  callbacks: CalendarCallbacks
  // 工作时段（教师每日工作范围，"HH:MM"）：slotMin/MaxTime 与 dragConstraint 三处共用，禁止硬编码
  work_start: string
  work_end: string
  // 暂存卡（HTML5 draggable）拖到日历区时的 drop 处理（暂存→网格方向）
  on_calendar_drag_over?: (e: ReactDragEvent) => void
  on_calendar_drop?: (e: ReactDragEvent) => void
  // 焦点冲突所在格 key（"YYYY-MM-DD|HH:MM"）：eventClassNames 据此给对应背景事件加 --active 类
  bg_active_cell_key?: string | null
}

// Date → 单元格 key（"YYYY-MM-DD|HH:MM"），与 MainSchedule 的 active_cell_key 同格式
function cell_key_from_date(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${y}-${m}-${day}|${hh}:${mm}`
}

// 卡片自定义渲染：时间区间 + 学生名·时长（title 已含）
function render_card(info: {
  event: { start: Date; end: Date; title: string; backgroundColor: string; extendedProps?: { slot?: ScheduleSlot } }
}) {
  const { event } = info
  // 背景事件（冲突网格红标，无 extendedProps.slot）不渲染卡片内容——避免与同格真实卡片叠出文字重影
  if (!event.extendedProps?.slot) return { html: '' }
  const fmt = (d: Date) =>
    `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
  const time_text = `${fmt(event.start)}–${fmt(event.end)}`
  // 排课算法无法安排的冲突卡：在网格原位标红（status==='conflict'），供徽标导航逐个解决
  const conflict_cls = event.extendedProps?.slot?.status === 'conflict' ? ' el-card--conflict' : ''
  return {
    html: `
      <div class="el-card${conflict_cls}" style="background:${event.backgroundColor}">
        <div class="el-card-time">${time_text}</div>
        <div class="el-card-title">${event.title}</div>
      </div>`,
  }
}

/* eslint-disable @typescript-eslint/no-explicit-any */
type EcInstance = any

// 点击位移阈值（与库 eventDragMinDistance:5 对齐）：pointerdown→pointerup 位移小于此值视为"点击"，
// 否则视为拖拽/缩放——用于守卫手动转发的 click，避免拖拽/缩放结束后浏览器残留的 click 误触 eventClick。
const CLICK_MOVE_THRESHOLD = 5

export const EventCalendarView = forwardRef<EcHandle, Props>(function EventCalendarView(
  { events, initial_date, callbacks, work_start, work_end, on_calendar_drag_over, on_calendar_drop, bg_active_cell_key },
  ref,
) {
  const container_ref = useRef<HTMLDivElement>(null)
  const ec_ref = useRef<EcInstance>(null)
  // 始终持有最新回调，避免回调变化触发日历重建
  const callbacks_ref = useRef(callbacks)
  callbacks_ref.current = callbacks
  // 焦点冲突所在格 key（来自父组件）：eventClassNames 回调据此给对应背景事件加 --active 类
  const bg_active_ref = useRef<string | null>(bg_active_cell_key ?? null)
  bg_active_ref.current = bg_active_cell_key ?? null

  // 点击守卫状态：Svelte5 的 click 委托同样不生效（与 pointerdown 同根因），需手动转发
  // click → article.__click 才能触发库的 eventClick。但拖拽/缩放后浏览器仍可能派发一次 click，
  // 故记录按下点，仅当位移 < CLICK_MOVE_THRESHOLD 时才放行这次 click。
  const pointer_down_ref = useRef<{ x: number; y: number } | null>(null)
  const click_armed_ref = useRef(false)

  // 暴露 date_from_point 给父组件（暂存→网格放回算目标时间用）
  useImperativeHandle(
    ref,
    () => ({
      date_from_point: (x, y) => {
        const result = ec_ref.current?.dateFromPoint?.(x, y)
        return (result as EcDateFromPointInfo | null | undefined) ?? null
      },
    }),
    [],
  )

  useEffect(() => {
    if (!container_ref.current) return
    // 工作时段从 props 传入（消除硬编码；slotMin/MaxTime + dragConstraint 共用同一来源）
    const work_start_min = time_to_minutes(work_start)
    const work_end_min = time_to_minutes(work_end)
    const ec = createCalendar(container_ref.current, [TimeGrid, Interaction], {
      view: 'timeGridWeek',
      date: initial_date,
      firstDay: 1, // 周一为首日（项目周一起算）
      slotMinTime: `${work_start}:00`, // 教师工作起点
      slotMaxTime: `${work_end}:00`, // 教师工作终点
      slotDuration: '01:00', // ★网格线粒度 = ★拖拽吸附粒度（整点）
      slotLabelInterval: '01:00',
      slotHeight: 60, // 初始 60px；挂载后由下方「动态 slotHeight」按容器高度覆盖，实现网格铺满
      height: '100%', // 日历根 .ec 撑满 .ec-container（消除外层灰缝；真正铺满靠动态 slotHeight）
      allDaySlot: false,
      nowIndicator: true,
      editable: true, // 同时开启拖拽 + resize
      // 关闭拖拽到边缘时的自动滚动（库默认 dragScroll:true 会在贴边时 bodyEl.scrollTop += …，
      // 触发日历容器溢出滚动条）。MVP 工作时段 12h 整屏放得下，无需自动滚动。
      dragScroll: false,
      locale: 'zh-CN',
      dayHeaderFormat: { weekday: 'short', month: 'numeric', day: 'numeric' },
      headerToolbar: { start: 'title', center: '', end: 'prev,next today' },
      // 拖拽边界约束：卡片须完全落在工作时段 [work_start, work_end] 内才允许落定；
      // 越界（顶端 < work_start / 底端 > work_end / 跨午夜）= 非法 → 返回 false → 库自动弹回原位。
      // 这是库原生 revert 行为（clamp 方案经多轮调试仍不稳定，已弃用，回到初始逻辑）。
      // info.event 经库 toEventWithLocalDates 转换，其【本地字段】即语义时间，getHours() 读到语义时分。
      dragConstraint: (info: { event: { start: Date; end: Date } }) => {
        const s = info.event.start,
          e = info.event.end
        if (!s || !e) return true
        if (s.toDateString() !== e.toDateString()) return false // 跨午夜 = 非法
        const s_min = s.getHours() * 60 + s.getMinutes()
        const e_min = e.getHours() * 60 + e.getMinutes()
        return s_min >= work_start_min && e_min <= work_end_min
      },
      events,
      eventContent: render_card,
      // 焦点冲突的背景事件加 --active 类（加粗+脉冲），由 bg_active_ref 实时判定，无需重建日历
      eventClassNames: (info: { event: { display?: string; start?: Date } }) => {
        const ev = info.event
        if (ev.display !== 'background' || !ev.start) return ''
        return cell_key_from_date(ev.start) === bg_active_ref.current ? 'ec-bg-event--active' : ''
      },
      eventDragStart: () => callbacks_ref.current.on_event_drag_start?.(),
      eventDrop: (info: EcDropInfo) => callbacks_ref.current.on_event_drop(info),
      eventResize: (info: EcResizeInfo) => callbacks_ref.current.on_event_resize(info),
      eventClick: (info: any) => callbacks_ref.current.on_event_click?.(info.event?.extendedProps?.slot),
    })
    ec_ref.current = ec

    // 动态 slotHeight：让网格真正铺满容器高度。height:'100%' 仅让外层 .ec 撑满，
    // 但内容高度 = 工作小时 × slot_px 仍需匹配容器——按 .ec-body 可见高 ÷ 工作小时算 slot_px。
    // 卡片高度 = 时长 × slot_px（库按 slotHeight 算），等比缩放、整点对齐保留（slotDuration 不变）。
    const work_hours = (time_to_minutes(work_end) - time_to_minutes(work_start)) / 60
    let last_slot_px = 60
    // 测量时间网格应铺满的目标高度 = .ec-content 在其父容器内的可用空间
    //（父 clientHeight − 同级 header/toolbar 等兄弟元素高度）。
    // 库内部结构不含 .ec-body（4.7.1 实测：.ec-content 直接挂载），按结构差值算最稳，
    // 不依赖易变的类名。.ec-content 即时间网格内容容器（含 .ec-sidebar + .ec-days）。
    const measure_target_height = (): number => {
      const root = container_ref.current
      if (!root) return 0
      const content = root.querySelector('.ec-content') as HTMLElement | null
      const parent = content?.parentElement
      if (!content || !parent) return 0
      let siblings_h = 0
      for (const child of Array.from(parent.children)) {
        if (child !== content) siblings_h += (child as HTMLElement).offsetHeight
      }
      return parent.clientHeight - siblings_h
    }
    const apply_slot_height = () => {
      const root = container_ref.current
      if (!root) return
      const target_h = measure_target_height()
      if (target_h <= 0) return
      const slot_px = Math.max(40, Math.floor(target_h / work_hours))
      if (slot_px === last_slot_px) return // 阈值防抖：避免 RO 高频回调触发 setOption 全量重定位抖动
      last_slot_px = slot_px
      ec.setOption('slotHeight', slot_px)
      root.style.setProperty('--slot-px', `${slot_px}px`) // 与 styles.css 网格线/卡片同源
    }
    const raf_id = requestAnimationFrame(apply_slot_height) // 初始布局后再算（挂载时尺寸可能未就绪）
    const ro = new ResizeObserver(apply_slot_height)
    const content_parent = container_ref.current?.querySelector('.ec-content')?.parentElement
    if (content_parent) ro.observe(content_parent)

    return () => {
      cancelAnimationFrame(raf_id)
      ro.disconnect()
      destroyCalendar(ec)
      ec_ref.current = null
    }
    // 工作时段变化时重建日历；events 变化通过下方 effect 增量更新
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [work_start, work_end])

  useEffect(() => {
    ec_ref.current?.setOption('events', events)
  }, [events])

  // 切日期联动:mini-calendar 点选 → 父组件改 initial_date → 日历增量切到该日期。
  // 不重建日历(createCalendar 的 mount effect 依赖仍是 [work_start, work_end]),
  // 拖拽/吸附/约束/slotHeight 逻辑不受影响;初次挂载仍用 mount effect 内的 date。
  useEffect(() => {
    ec_ref.current?.setOption('date', initial_date)
  }, [initial_date])

  // 兜底：event-calendar 用 Svelte5 事件委托把 pointerdown / click 路由到卡片 handler，
  // 但在「React useEffect 里 createCalendar」的集成场景下该委托不生效——pointerdown
  // 命中卡片却无人响应，拖拽无法启动；click 同理，库的 eventClick 永不触发。pointermove/up
  // 走 window 原生监听不受影响，故手动补 pointerdown/click 委托：
  //   - pointerdown：转发给 article.ec-event.__pointerdown（库生成的拖拽入口）；
  //   - click：转发给 article.ec-event.__click（库生成的点击入口 → 触发已配置的 eventClick）。
  // 另加位移守卫：拖拽/缩放结束后浏览器仍可能派发一次 click，会误触弹窗；仅当
  // pointerdown→pointerup 位移 < CLICK_MOVE_THRESHOLD 才放行 click。
  useEffect(() => {
    const root = container_ref.current
    if (!root) return

    // 命中点向上找最近的卡片节点（库渲染为 article.ec-event）
    const event_article = (target: EventTarget | null) =>
      (target as HTMLElement | null)?.closest?.('article.ec-event') as
        | (HTMLElement & {
            __pointerdown?: (e: PointerEvent) => void
            __click?: (e: MouseEvent) => void
          })
        | null

    const on_pointer_down = (e: PointerEvent) => {
      const article = event_article(e.target)
      // 仅卡片上的按下才可能产生点击：记录按下点供 pointerup 判位移
      pointer_down_ref.current = article ? { x: e.clientX, y: e.clientY } : null
      if (article && typeof article.__pointerdown === 'function') {
        article.__pointerdown.call(article, e)
      }
    }

    const on_pointer_up = (e: PointerEvent) => {
      const down = pointer_down_ref.current
      pointer_down_ref.current = null
      // 按下未命中卡片，或根本没按下 → 不可能是点击
      if (!down) {
        click_armed_ref.current = false
        return
      }
      // 位移 < 阈值才视为点击（覆盖拖拽与缩放：任何较大移动都会 disarm）
      click_armed_ref.current =
        Math.hypot(e.clientX - down.x, e.clientY - down.y) < CLICK_MOVE_THRESHOLD
    }

    const on_click = (e: MouseEvent) => {
      // 消费 armed 标志（无论是否放行都重置，避免跨交互残留）
      const armed = click_armed_ref.current
      click_armed_ref.current = false
      if (!armed) return
      const article = event_article(e.target)
      if (article && typeof article.__click === 'function') {
        article.__click.call(article, e)
      }
    }

    root.addEventListener('pointerdown', on_pointer_down, true)
    root.addEventListener('pointerup', on_pointer_up, true)
    root.addEventListener('click', on_click, true)
    return () => {
      root.removeEventListener('pointerdown', on_pointer_down, true)
      root.removeEventListener('pointerup', on_pointer_up, true)
      root.removeEventListener('click', on_click, true)
    }
  }, [])

  return (
    <div
      ref={container_ref}
      className="ec-container"
      onDragOver={on_calendar_drag_over}
      onDrop={on_calendar_drop}
    />
  )
})
