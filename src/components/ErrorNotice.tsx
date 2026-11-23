type Props = { message: string; onRetry?: () => void; id?: string };

export default function ErrorNotice({ message, onRetry, id }: Props): JSX.Element {
  return (
    <div className="error-notice" role="alert" id={id}>
      <span className="error-icon" aria-hidden="true">
        !
      </span>
      <span>{message}</span>
      {onRetry && (
        <button type="button" className="btn btn--small" onClick={onRetry}>
          重试
        </button>
      )}
    </div>
  );
}
