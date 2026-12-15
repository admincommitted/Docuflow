import { useMemo, useState } from 'react'
import { ArrowDown, ArrowUp, Eraser, GripVertical, Search, X } from 'lucide-react'
import { Badge, Button, Checkbox, IconButton, Input, Skeleton } from '@/components/ui'
import { cn } from '@/lib/utils'

// The "Columns" tab of DSR Report: every report column by group (tick to add) and the picked columns in report
// order (drag, or the up / down buttons, to reorder).

const moveItem = (list, from, to) => {
  if (from === to || to < 0 || to >= list.length) return list
  const next = [...list]
  const [item] = next.splice(from, 1)
  next.splice(to, 0, item)
  return next
}

function AvailableColumns({ catalogue, selected, onToggle }) {
  const [query, setQuery] = useState('')
  const picked = useMemo(() => new Set(selected), [selected])
  const groups = useMemo(() => {
    const needle = query.trim().toLowerCase()
    const result = new Map()
    for (const column of catalogue) {
      if (needle && !`${column.label} ${column.name} ${column.group}`.toLowerCase().includes(needle)) continue
      if (!result.has(column.group)) result.set(column.group, [])
      result.get(column.group).push(column)
    }
    return [...result]
  }, [catalogue, query])

  return (
    <div className="tw:flex tw:min-h-[260px] tw:min-w-0 tw:flex-1 tw:flex-col tw:overflow-hidden tw:rounded-lg tw:border tw:border-border tw:bg-card">
      <div className="tw:flex tw:items-center tw:gap-2 tw:border-b tw:border-border tw:px-2 tw:py-1.5">
        <span className="tw:text-[12px] tw:font-semibold tw:text-head">Available</span>
        <Input
          leftIcon={Search}
          placeholder="Find a column"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </div>
      <div className="tw:min-h-0 tw:flex-1 tw:overflow-auto tw:p-1.5">
        {groups.length === 0 && <p className="tw:p-2 tw:text-[12px] tw:text-muted-foreground">No column matches</p>}
        {groups.map(([group, columns]) => (
          <div key={group} className="tw:mb-1.5">
            <div className="tw:px-1 tw:py-0.5 tw:text-[11px] tw:font-bold tw:tracking-wide tw:text-muted-foreground tw:uppercase">
              {group}
            </div>
            <div className="tw:grid tw:grid-cols-1 tw:sm:grid-cols-2">
              {columns.map((column) => (
                <label
                  key={column.name}
                  className="tw:flex tw:cursor-pointer tw:items-center tw:gap-1.5 tw:rounded-md tw:px-1.5 tw:py-1 tw:text-[12px] tw:hover:bg-muted"
                >
                  <Checkbox checked={picked.has(column.name)} onCheckedChange={() => onToggle(column.name)} />
                  <span className="tw:truncate">{column.label}</span>
                </label>
              ))}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

/**
 * catalogue: [{ name, label, group }]; selected: physical column names in order; onChange(names).
 * missing: saved column names the report cannot show any more (dropped when the layout is updated).
 */
export default function ReportDesigner({ catalogue, selected, onChange, missing = [] }) {
  const [dragIndex, setDragIndex] = useState(null)
  const [overIndex, setOverIndex] = useState(null)
  const byName = useMemo(() => new Map((catalogue || []).map((column) => [column.name, column])), [catalogue])

  if (!catalogue) return <Skeleton className="tw:h-64" />

  const toggle = (name) =>
    onChange(selected.includes(name) ? selected.filter((item) => item !== name) : [...selected, name])

  const drop = (index) => {
    if (dragIndex != null) onChange(moveItem(selected, dragIndex, index))
    setDragIndex(null)
    setOverIndex(null)
  }

  return (
    <div className="tw:flex tw:min-h-0 tw:flex-1 tw:flex-col tw:gap-2 tw:lg:flex-row">
      <AvailableColumns catalogue={catalogue} selected={selected} onToggle={toggle} />
      <div className="tw:flex tw:min-h-[260px] tw:min-w-0 tw:flex-1 tw:flex-col tw:overflow-hidden tw:rounded-lg tw:border tw:border-border tw:bg-card">
        <div className="tw:flex tw:items-center tw:gap-2 tw:border-b tw:border-border tw:px-2 tw:py-1.5">
          <span className="tw:text-[12px] tw:font-semibold tw:text-head">Report columns</span>
          <Badge variant="info">{selected.length}</Badge>
          <span className="tw:hidden tw:text-[11px] tw:text-muted-foreground tw:sm:inline">drag to reorder</span>
          <Button size="sm" className="tw:ml-auto" disabled={!selected.length} onClick={() => onChange([])}>
            <Eraser /> Clear
          </Button>
        </div>
        {missing.length > 0 && (
          <div className="tw:border-b tw:border-border tw:bg-warning/5 tw:px-2 tw:py-1 tw:text-[11px] tw:text-warning">
            Not available any more (left out, dropped on update): {missing.join(', ')}
          </div>
        )}
        <ol className="tw:m-0 tw:min-h-0 tw:flex-1 tw:list-none tw:overflow-auto tw:p-1.5">
          {selected.length === 0 && (
            <li className="tw:p-2 tw:text-[12px] tw:text-muted-foreground">Tick columns on the left to add them</li>
          )}
          {selected.map((name, index) => (
            <li
              key={name}
              draggable
              onDragStart={(event) => {
                event.dataTransfer.effectAllowed = 'move'
                setDragIndex(index)
              }}
              onDragOver={(event) => {
                event.preventDefault()
                setOverIndex(index)
              }}
              onDragEnd={() => {
                setDragIndex(null)
                setOverIndex(null)
              }}
              onDrop={(event) => {
                event.preventDefault()
                drop(index)
              }}
              className={cn(
                'tw:flex tw:items-center tw:gap-1 tw:rounded-md tw:border tw:border-transparent tw:px-1 tw:py-0.5 tw:text-[12px] tw:hover:bg-muted',
                dragIndex === index && 'tw:opacity-40',
                overIndex === index && dragIndex !== index && 'tw:border-primary/60',
              )}
            >
              <GripVertical className="tw:size-3.5 tw:shrink-0 tw:cursor-grab tw:text-muted-foreground" />
              <span className="tw:w-5 tw:shrink-0 tw:text-right tw:text-muted-foreground tw:tabular-nums">
                {index + 1}
              </span>
              <span className="tw:min-w-0 tw:flex-1 tw:truncate">{byName.get(name)?.label || name}</span>
              <span className="tw:hidden tw:truncate tw:text-[11px] tw:text-muted-foreground tw:md:inline">
                {byName.get(name)?.group}
              </span>
              <IconButton
                icon={ArrowUp}
                label="Move up"
                size="icon-sm"
                disabled={index === 0}
                onClick={() => onChange(moveItem(selected, index, index - 1))}
              />
              <IconButton
                icon={ArrowDown}
                label="Move down"
                size="icon-sm"
                disabled={index === selected.length - 1}
                onClick={() => onChange(moveItem(selected, index, index + 1))}
              />
              <IconButton
                icon={X}
                label="Remove"
                size="icon-sm"
                className="tw:text-destructive tw:hover:bg-destructive/10"
                onClick={() => toggle(name)}
              />
            </li>
          ))}
        </ol>
      </div>
    </div>
  )
}
