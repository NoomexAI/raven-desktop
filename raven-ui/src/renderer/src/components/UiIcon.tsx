import { Archive } from '@icon-monks/react/icons/Archive'
import type { IconWeight } from '@icon-monks/react'
import { ArrowsInSimple } from '@icon-monks/react/icons/ArrowsInSimple'
import { ArrowsOutSimple } from '@icon-monks/react/icons/ArrowsOutSimple'
import { ArrowSquareOut } from '@icon-monks/react/icons/ArrowSquareOut'
import { Bookmark } from '@icon-monks/react/icons/Bookmark'
import { Brain } from '@icon-monks/react/icons/Brain'
import { BookSparkle } from '@icon-monks/react/icons/BookSparkle'
import { Calendar } from '@icon-monks/react/icons/Calendar'
import { CaretDown } from '@icon-monks/react/icons/CaretDown'
import { CaretRight } from '@icon-monks/react/icons/CaretRight'
import { Chat } from '@icon-monks/react/icons/Chat'
import { ChatText } from '@icon-monks/react/icons/ChatText'
import { ClockCounterClockwise } from '@icon-monks/react/icons/ClockCounterClockwise'
import { Compass } from '@icon-monks/react/icons/Compass'
import { Eye } from '@icon-monks/react/icons/Eye'
import { FileArrowUp } from '@icon-monks/react/icons/FileArrowUp'
import { FileText } from '@icon-monks/react/icons/FileText'
import { Hash } from '@icon-monks/react/icons/Hash'
import { Link } from '@icon-monks/react/icons/Link'
import { ListNumbers } from '@icon-monks/react/icons/ListNumbers'
import { Lock } from '@icon-monks/react/icons/Lock'
import { LockOpen } from '@icon-monks/react/icons/LockOpen'
import { MagnifyingGlass } from '@icon-monks/react/icons/MagnifyingGlass'
import { Moon } from '@icon-monks/react/icons/Moon'
import { Play } from '@icon-monks/react/icons/Play'
import { Question } from '@icon-monks/react/icons/Question'
import { RowsThree } from '@icon-monks/react/icons/RowsThree'
import { SlidersHorizontal } from '@icon-monks/react/icons/SlidersHorizontal'
import { Stack } from '@icon-monks/react/icons/Stack'
import { Sun } from '@icon-monks/react/icons/Sun'
import { Table } from '@icon-monks/react/icons/Table'
import { TextAlignLeft } from '@icon-monks/react/icons/TextAlignLeft'
import { Trash } from '@icon-monks/react/icons/Trash'
import { UserCircle } from '@icon-monks/react/icons/UserCircle'
import { Wrench } from '@icon-monks/react/icons/Wrench'
import { X } from '@icon-monks/react/icons/X'

const icons = {
  archive: Archive,
  expand: ArrowsOutSimple,
  collapse: ArrowsInSimple,
  compact: RowsThree,
  close: X,
  open: ArrowSquareOut,
  bookmark: Bookmark,
  thinking: Brain,
  library: BookSparkle,
  calendar: Calendar,
  'chevron-down': CaretDown,
  'chevron-right': CaretRight,
  chat: Chat,
  comment: ChatText,
  history: ClockCounterClockwise,
  navigate: Compass,
  viewer: Eye,
  reconstruct: FileArrowUp,
  file: FileText,
  number: Hash,
  link: Link,
  sections: ListNumbers,
  lock: Lock,
  unlock: LockOpen,
  search: MagnifyingGlass,
  moon: Moon,
  sun: Sun,
  play: Play,
  help: Question,
  settings: SlidersHorizontal,
  layers: Stack,
  result: Table,
  summary: TextAlignLeft,
  trash: Trash,
  profile: UserCircle,
  tools: Wrench
} as const

export type UiIconName = keyof typeof icons

// Deep imports keep the trial limited to the icons Raven actually uses.
export function UiIcon({
  name,
  size = 16,
  weight = 'light',
  className
}: {
  name: UiIconName
  size?: number
  weight?: IconWeight
  className?: string
}): React.JSX.Element {
  const Icon = icons[name]
  return <Icon size={size} weight={weight} className={className} aria-hidden="true" />
}
