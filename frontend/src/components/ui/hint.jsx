import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'

/** Wraps one element with a shadcn tooltip; with no text it renders the element as it is. */
function Hint({ text, side = 'top', children }) {
  if (!text) return children
  return (
    <Tooltip>
      <TooltipTrigger asChild>{children}</TooltipTrigger>
      <TooltipContent side={side} sideOffset={4}>
        {text}
      </TooltipContent>
    </Tooltip>
  )
}

export { Hint }
