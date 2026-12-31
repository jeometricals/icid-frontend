// The sketch workspace's keys and clicks, as its "?" panel lists them: {title, rows: [[keys, what they do]]}
export const SKETCH_SHORTCUTS = [
  { title: 'Drawing', rows: [
    ['R', 'Row'],
    ['A', 'Area'],
    ['C', 'Draw curb'],
    ['Enter', 'Finish what is being drawn'],
    ['Shift', 'Hold to place a corner freely'],
  ] },
  { title: 'Selection', rows: [
    ['Click', 'Select a flag'],
    ['Shift-click', 'Select the range up to a flag'],
    ['Ctrl-click', 'Add or remove a flag'],
    ['Delete', 'Delete the selected flag'],
  ] },
  { title: 'Templates', rows: [
    ['T', 'Open the template menu'],
    ['T, then 1, 2 or 3', 'Apply a built-in template'],
  ] },
  { title: 'Pages', rows: [
    ['1 to 9', 'Go to that page'],
    ['[ and ]', 'Previous and next page'],
  ] },
  { title: 'Zoom', rows: [
    ['+ and −', 'Zoom in and out'],
    ['0', 'Reset to 100%'],
    ['Ctrl 0', 'Fit the whole page'],
    ['Ctrl-wheel', 'Zoom at the pointer'],
  ] },
  { title: 'Anywhere', rows: [
    ['Esc', 'Cancel the tool, close a menu or clear the selection'],
    ['?', 'Open or close this list'],
  ] },
]
