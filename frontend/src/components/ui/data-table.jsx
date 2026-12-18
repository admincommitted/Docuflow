import { cn } from '@/lib/utils'
import { Checkbox } from '@/components/ui/checkbox'
import { PhoneCards } from '@/components/ui/phone-cards'
import { useIsPhone } from '@/hooks/useIsPhone'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table'

// every column reads from the left (figures keep even-width digits so they still line up)
const ALIGN = { left: 'tw:text-left', center: 'tw:text-left', right: 'tw:text-left tw:tabular-nums' }

// no column grows past this: longer text goes on to the next line; a short column stays as wide as its content
const MAX_COLUMN_WIDTH = 250

// a column's className styles its cells; the heading keeps the header colours (a grey / primary text colour meant for
// the cells made the heading invisible on the coloured header row). headerClassName styles the heading only.
const HEADING_COLOURS = 'tw:bg-table-head tw:text-table-head-text'

const keyOf = (row, index, rowKey) => (typeof rowKey === 'function' ? rowKey(row, index) : (row[rowKey] ?? index))

// a badge in a cell (a long status) wraps inside the column too, instead of running over the next columns
const CELL_BOX = [
  'tw:max-w-(--cell-max) tw:whitespace-normal tw:leading-snug tw:[overflow-wrap:anywhere] tw:max-md:max-w-none',
  'tw:[&_[data-slot=badge]]:max-w-full tw:[&_[data-slot=badge]]:whitespace-normal tw:[&_[data-slot=badge]]:justify-start tw:[&_[data-slot=badge]]:text-left tw:[&_[data-slot=badge]]:rounded-md',
].join(' ')

// a cell's content: as wide as it needs up to the column's cap, then it wraps (a <td> ignores max-width, a div does
// not); on a phone card the value takes the card's width
function CellBox({ maxWidth, children }) {
  return (
    <div className={CELL_BOX} style={{ '--cell-max': `${maxWidth}px` }}>
      {children}
    </div>
  )
}

/**
 * columns: [{ key, header, title, align, width, maxWidth (px, default 250: longer text wraps), className (cells), headerClassName (heading), cell: (row, index) => content }]
 * selection: { keys, onToggle(key), onToggleAll() } adds a tick column.
 * rowClassName(row) colours a row (status); onRowContextMenu(row, event) for a right-click menu.
 * onRowClick(row, index, event); onRowHover(row) on mouse enter (start loading what a click opens).
 * On a phone the rows show as short cards (phone-cards.jsx); mobileCards={false} keeps the grid.
 * phone: { title, badge, main: [keys], actions: [keys] } picks what a card shows, the other columns wait behind "More".
 */
function DataTable({
  columns,
  rows,
  rowKey = 'id',
  selectedKey,
  onRowClick,
  onRowDoubleClick,
  onRowContextMenu,
  onRowHover,
  rowClassName,
  rowTitle,
  selection,
  emptyText = 'No rows',
  stickyHeader = true,
  mobileCards = true,
  phone,
  className,
  containerClassName,
}) {
  const isPhone = useIsPhone()
  const allTicked = rows.length > 0 && selection?.keys.length === rows.length

  if (isPhone && mobileCards)
    return (
      <PhoneCards
        columns={columns}
        rows={rows}
        keyOf={(row, index) => keyOf(row, index, rowKey)}
        phone={phone}
        selectedKey={selectedKey}
        onRowClick={onRowClick}
        onRowHover={onRowHover}
        rowClassName={rowClassName}
        selection={selection}
        emptyText={emptyText}
        className={className?.includes('tw:opacity-60') ? 'tw:opacity-60' : undefined}
      />
    )

  return (
    <Table
      className={cn('tw:w-max tw:min-w-full', className)}
      containerClassName={containerClassName}
      mobileCards={mobileCards}
    >
      <TableHeader sticky={stickyHeader}>
        <TableRow className="tw:hover:bg-transparent tw:even:bg-transparent">
          {selection && (
            <TableHead className="tw:w-[30px] tw:text-left">
              <Checkbox
                aria-label="Tick all"
                checked={allTicked}
                onCheckedChange={selection.onToggleAll}
                className="tw:border-primary/50"
              />
            </TableHead>
          )}
          {columns.map((column) => (
            <TableHead
              key={column.key}
              title={column.title}
              className={cn(ALIGN[column.align], column.className, HEADING_COLOURS, column.headerClassName)}
              style={column.width ? { width: column.width } : undefined}
            >
              {column.header}
            </TableHead>
          ))}
        </TableRow>
      </TableHeader>
      <TableBody>
        {rows.map((row, index) => {
          const key = keyOf(row, index, rowKey)
          return (
            <TableRow
              key={key}
              data-state={key === selectedKey ? 'selected' : undefined}
              aria-selected={key === selectedKey}
              title={rowTitle}
              onClick={onRowClick && ((event) => onRowClick(row, index, event))}
              onMouseEnter={onRowHover && (() => onRowHover(row))}
              onDoubleClick={onRowDoubleClick && (() => onRowDoubleClick(row, index))}
              onContextMenu={
                onRowContextMenu &&
                ((event) => {
                  event.preventDefault()
                  onRowContextMenu(row, event)
                })
              }
              className={cn((onRowClick || onRowDoubleClick) && 'tw:cursor-pointer', rowClassName?.(row))}
            >
              {selection && (
                <TableCell className="tw:text-left" onClick={(event) => event.stopPropagation()}>
                  <Checkbox
                    aria-label="Tick row"
                    checked={selection.keys.includes(key)}
                    onCheckedChange={() => selection.onToggle(key)}
                  />
                </TableCell>
              )}
              {columns.map((column) => (
                <TableCell key={column.key} className={cn(ALIGN[column.align], column.className)}>
                  <CellBox maxWidth={column.maxWidth ?? MAX_COLUMN_WIDTH}>
                    {column.cell ? column.cell(row, index) : row[column.key]}
                  </CellBox>
                </TableCell>
              ))}
            </TableRow>
          )
        })}
        {rows.length === 0 && (
          <TableRow className="tw:hover:bg-transparent">
            <TableCell
              colSpan={columns.length + (selection ? 1 : 0)}
              className="tw:py-4 tw:text-center tw:text-muted-foreground"
            >
              {emptyText}
            </TableCell>
          </TableRow>
        )}
      </TableBody>
    </Table>
  )
}

export { DataTable }
