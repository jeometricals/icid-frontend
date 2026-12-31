// How the sketch toolbar's controls look: its buttons, and the line a tool shows in the toolbar's second row

export const TOOL_BUTTON = 'inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border border-gray-300 bg-white px-2 py-1.5 text-sm '
  + 'font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-50 disabled:cursor-not-allowed'

/** A tool's line: what to do next, and its buttons at the right end. As tall as a button, so the row keeps its height. */
export const TOOL_LINE = 'flex min-h-[34px] w-full flex-wrap items-center gap-x-3 gap-y-1 rounded-md border px-3 text-sm text-gray-800'
/** A button on such a line. */
export const LINE_BUTTON = 'px-2 py-0.5 text-sm whitespace-nowrap'
