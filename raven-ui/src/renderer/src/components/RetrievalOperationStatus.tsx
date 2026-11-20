import { taskIsActive } from '../../../shared/backend'
import type { RetrievalOperation } from '../../../shared/retrieval'
import { RetrievalProgress } from './RetrievalProgress'

export function RetrievalOperationStatus({
  operation,
  onCancel
}: {
  operation: RetrievalOperation
  onCancel: () => void
}): React.JSX.Element {
  return (
    <div className="retrieval-page__operation">
      <RetrievalProgress key={operation.id} operation={operation} />
      {operation.error && <p role="alert">{operation.error}</p>}
      {taskIsActive(operation) && (
        <div className="retrieval-page__actions">
          <button type="button" disabled={operation.cancelling} onClick={onCancel}>
            {operation.cancelling ? 'Cancelling…' : 'Cancel'}
          </button>
        </div>
      )}
    </div>
  )
}
