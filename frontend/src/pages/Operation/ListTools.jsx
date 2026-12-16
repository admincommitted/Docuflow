import { useState } from 'react'
import { ArrowDown, ArrowUp, Bookmark, Columns3, GripVertical, RotateCcw, Save, Trash2 } from 'lucide-react'
import { Button, Checkbox, Hint, IconButton, Input, Popover, PopoverContent, PopoverTrigger } from '@/components/ui'
import { notify } from '@/components/ui/notify'
import { cn } from '@/lib/utils'

/** "Columns": tick which columns show, drag or use the arrows to reorder; Reset = the page's own columns. */
export function ColumnChooser({ prefs }) {
  const [dragged, setDragged] = useState(null)
  const shown = prefs.columns.filter((column) => column.visible).length
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" aria-label="Choose columns">
          <Columns3 /> Columns
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="tw:w-64 tw:p-1.5">
        <div className="tw:flex tw:items-center tw:justify-between tw:px-1 tw:pb-1">
          <span className="tw:text-[11px] tw:font-semibold tw:text-muted-foreground tw:uppercase">
            {shown} of {prefs.columns.length} shown
          </span>
          <Button
            size="sm"
            variant="ghost"
            onClick={prefs.reset}
            disabled={!prefs.prefs}
            disabledHint="Already the page's own columns"
          >
            <RotateCcw /> Reset
          </Button>
        </div>
        <p className="tw:px-1 tw:pb-1 tw:text-[11px] tw:text-muted-foreground">
          S.No, tick and Info always stay first.
        </p>
        <ul className="tw:m-0 tw:max-h-[55vh] tw:list-none tw:overflow-y-auto tw:p-0">
          {prefs.columns.map((column, index) => (
            <li
              key={column.key}
              draggable
              onDragStart={() => setDragged(index)}
              onDragOver={(event) => event.preventDefault()}
              onDrop={() => {
                if (dragged != null) prefs.move(dragged, index)
                setDragged(null)
              }}
              className={cn(
                'tw:flex tw:h-7 tw:items-center tw:gap-1.5 tw:rounded tw:px-1 tw:text-[12px] tw:hover:bg-muted',
                dragged === index && 'tw:opacity-50',
              )}
            >
              <GripVertical className="tw:size-3.5 tw:shrink-0 tw:cursor-grab tw:text-muted-foreground" />
              <label className="tw:flex tw:min-w-0 tw:flex-1 tw:cursor-pointer tw:items-center tw:gap-1.5">
                <Checkbox checked={column.visible} onCheckedChange={() => prefs.toggle(column.key)} />
                <span className="tw:truncate">{column.label}</span>
              </label>
              <IconButton
                icon={ArrowUp}
                label={index === 0 ? 'Already first' : 'Move up'}
                size="icon-sm"
                className="tw:size-5"
                disabled={index === 0}
                onClick={() => prefs.move(index, index - 1)}
              />
              <IconButton
                icon={ArrowDown}
                label={index === prefs.columns.length - 1 ? 'Already last' : 'Move down'}
                size="icon-sm"
                className="tw:size-5"
                disabled={index === prefs.columns.length - 1}
                onClick={() => prefs.move(index, index + 1)}
              />
            </li>
          ))}
        </ul>
      </PopoverContent>
    </Popover>
  )
}

/** "Views": the saved filters (+ columns) of this list; click one to apply it, the bin deletes it. */
export function SavedViews({ views, onSave, onApply, onRemove }) {
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const save = (event) => {
    event.preventDefault()
    const clean = name.trim()
    if (!clean) return
    onSave(clean)
    notify.success('View saved', { description: clean })
    setName('')
  }
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button type="button" variant="outline" aria-label="Saved views">
          <Bookmark /> Views
          {views.length > 0 && (
            <span className="tw:rounded tw:bg-primary/10 tw:px-1 tw:text-[10.5px] tw:text-primary">{views.length}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="tw:w-64 tw:p-1.5">
        {views.length ? (
          <ul className="tw:m-0 tw:max-h-60 tw:list-none tw:overflow-y-auto tw:p-0">
            {views.map((view) => (
              <li key={view.name} className="tw:flex tw:items-center tw:gap-1 tw:rounded tw:hover:bg-muted">
                <Hint text="Apply this view">
                  <button
                    type="button"
                    className="tw:h-7 tw:min-w-0 tw:flex-1 tw:cursor-pointer tw:truncate tw:border-0 tw:bg-transparent tw:px-1.5 tw:text-left tw:text-[12px]"
                    onClick={() => {
                      onApply(view)
                      setOpen(false)
                    }}
                  >
                    {view.name}
                  </button>
                </Hint>
                <IconButton
                  icon={Trash2}
                  label={`Delete view "${view.name}"`}
                  size="icon-sm"
                  className="tw:size-6 tw:text-red-600"
                  onClick={() => onRemove(view.name)}
                />
              </li>
            ))}
          </ul>
        ) : (
          <p className="tw:px-1 tw:py-1 tw:text-[12px] tw:text-muted-foreground">No saved views yet.</p>
        )}
        <form onSubmit={save} className="tw:mt-1.5 tw:flex tw:gap-1 tw:border-t tw:border-border tw:pt-1.5">
          <Input
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder="Name this view"
            maxLength={40}
          />
          <Button
            type="submit"
            variant="default"
            disabled={!name.trim()}
            disabledHint="Type a name for the current filters and columns"
          >
            <Save /> Save
          </Button>
        </form>
      </PopoverContent>
    </Popover>
  )
}
