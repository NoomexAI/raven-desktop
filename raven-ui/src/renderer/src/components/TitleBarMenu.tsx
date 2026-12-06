import { useEffect, useEffectEvent, useId, useRef, useState, type KeyboardEvent } from 'react'
import { keyboardShortcutLabel } from '../../../shared/keyboard-shortcuts'
import type { NativeMenuItem, TitleBarMenuName } from '../../../shared/title-bar-menu'
import { useKeyboardShortcuts } from '../workspace/useKeyboardShortcuts'

export type MenuCommand = NativeMenuItem & {
  run: () => void
  runShortcut?: () => void
}

export function TitleBarMenu({
  label,
  groups,
  prepare
}: {
  label: TitleBarMenuName
  groups: MenuCommand[][]
  prepare?: (focused: EventTarget | null) => void
}): React.JSX.Element | null {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const popup = useRef<HTMLDivElement>(null)
  const previousFocus = useRef<EventTarget | null>(null)
  const focusItems = useRef(true)
  const [open, setOpen] = useState(false)
  const hasChecks = groups.some((group) => group.some((item) => item.checked !== undefined))
  const mac = navigator.platform.startsWith('Mac')
  const publishedMenu = useRef<string>(undefined)

  useEffect(() => {
    if (!mac) return
    const snapshot = groups.map((group) =>
      group.map(({ label, disabled, checked, shortcut, macRole }) => ({
        label,
        disabled,
        checked,
        shortcut,
        macRole
      }))
    )
    const serialized = JSON.stringify(snapshot)
    if (serialized === publishedMenu.current) return
    publishedMenu.current = serialized
    void window.api.updateNativeMenu(label, snapshot).catch((error) => {
      if (publishedMenu.current === serialized) publishedMenu.current = undefined
      console.error(`Could not update the ${label} menu.`, error)
    })
  }, [groups, label, mac])

  const runNativeCommand = useEffectEvent((index: number) => {
    const command = groups.flat()[index]
    if (!command || command.disabled) return
    if (
      !command.runShortcut &&
      command.shortcut !== 'closeWindow' &&
      document.querySelector('dialog:modal')
    )
      return
    command.run()
  })

  useEffect(() => {
    if (!mac) return
    return window.api.onNativeMenuSelected(({ menu, index }) => {
      if (menu === label) runNativeCommand(index)
    })
  }, [label, mac])

  useKeyboardShortcuts((shortcut) => {
    const command = groups.flat().find((item) => item.shortcut === shortcut)
    if (!command) return
    if (command.runShortcut) {
      command.runShortcut()
      popup.current?.hidePopover()
      return
    }
    if (command.disabled || (shortcut !== 'closeWindow' && document.querySelector('dialog:modal')))
      return
    popup.current?.hidePopover()
    command.run()
  })

  if (mac) return null

  function navigate(event: KeyboardEvent<HTMLDivElement>): void {
    const menu = event.currentTarget
    if (event.key === 'Tab') {
      menu.hidePopover()
      return
    }
    const items = Array.from(menu.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
    const current = items.indexOf(document.activeElement as HTMLButtonElement)
    let next: HTMLButtonElement | undefined
    if (event.key === 'ArrowDown') next = items[(current + 1) % items.length]
    if (event.key === 'ArrowUp') next = items[(current - 1 + items.length) % items.length]
    if (event.key === 'Home') next = items[0]
    if (event.key === 'End') next = items.at(-1)
    if (next) {
      event.preventDefault()
      next.focus()
    }
  }

  return (
    <>
      <button
        ref={trigger}
        type="button"
        data-title-menu={label}
        popoverTarget={id}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={id}
        onFocus={(event) => {
          previousFocus.current = event.relatedTarget
        }}
        onPointerDown={(event) => {
          if (prepare && event.button === 0) event.preventDefault()
        }}
        onClick={(event) => {
          focusItems.current = !prepare || event.detail === 0
        }}
        onKeyDown={(event) => {
          if (event.key !== 'ArrowDown') return
          event.preventDefault()
          focusItems.current = true
          if (popup.current?.matches(':popover-open')) {
            popup.current.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
            return
          }
          popup.current?.showPopover()
        }}
      >
        {label}
      </button>
      <div
        ref={popup}
        id={id}
        popover="auto"
        className="resource-popup title-bar__menu-popup"
        data-title-menu={label}
        role="menu"
        aria-label={label}
        onBeforeToggle={(event) => {
          if (event.newState !== 'open' || !trigger.current) return
          const focused = document.activeElement
          prepare?.(focused === trigger.current ? previousFocus.current : focused)
          const { left, bottom } = trigger.current.getBoundingClientRect()
          event.currentTarget.style.left = `${left}px`
          event.currentTarget.style.top = `${bottom + 4}px`
        }}
        onToggle={(event) => {
          const shown = event.newState === 'open'
          setOpen(shown)
          if (shown && focusItems.current)
            event.currentTarget.querySelector<HTMLButtonElement>('button:not(:disabled)')?.focus()
        }}
        onKeyDown={navigate}
      >
        {groups.map((group, index) => (
          <div key={group[0].label} role="group">
            {index > 0 && <div className="title-bar__menu-divider" role="separator" />}
            {group.map(({ label, run, disabled, checked, shortcut }) => (
              <button
                type="button"
                key={label}
                role={checked === undefined ? 'menuitem' : 'menuitemcheckbox'}
                aria-checked={checked}
                aria-keyshortcuts={shortcut && keyboardShortcutLabel(shortcut, mac, true)}
                tabIndex={-1}
                disabled={disabled}
                onPointerDown={(event) => {
                  if (prepare && event.button === 0) event.preventDefault()
                }}
                onClick={() => {
                  popup.current?.hidePopover()
                  if (!prepare) trigger.current?.focus()
                  run()
                }}
              >
                {hasChecks && (
                  <span className="title-bar__menu-check" aria-hidden="true">
                    {checked && (
                      <svg width="12" height="12" viewBox="0 0 12 12" fill="none">
                        <path
                          d="m2.5 6 2.2 2.2 4.8-4.8"
                          stroke="currentColor"
                          strokeWidth="1.5"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                      </svg>
                    )}
                  </span>
                )}
                <span>{label}</span>
                {shortcut && (
                  <kbd className="title-bar__menu-shortcut" aria-hidden="true">
                    {keyboardShortcutLabel(shortcut, mac)}
                  </kbd>
                )}
              </button>
            ))}
          </div>
        ))}
      </div>
    </>
  )
}
