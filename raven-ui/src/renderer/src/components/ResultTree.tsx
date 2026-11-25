import { Children, type ReactNode } from 'react'

export function ResultTree({ children }: { children: ReactNode }): React.JSX.Element {
  return (
    <div className="result-tree">
      {Children.map(children, (child) =>
        child == null ? null : (
          <div className="result-tree__item">
            <svg className="result-tree__stem" width="14" height="100%" aria-hidden="true">
              <line x1="0.5" x2="0.5" y1="0" y2="100%" />
            </svg>
            <svg className="result-tree__branch" width="14" height="23" aria-hidden="true">
              <path d="M.5 0v18a4.5 4.5 0 0 0 4.5 4.5H12" />
            </svg>
            {child}
          </div>
        )
      )}
    </div>
  )
}
