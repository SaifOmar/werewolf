interface LeaveConfirmModalProps {
  onCancel: () => void;
  onConfirm: () => void;
}

function LeaveConfirmModal({ onCancel, onConfirm }: LeaveConfirmModalProps) {
  return (
    <div className="leave-confirm-overlay" onClick={onCancel}>
      <div className="leave-confirm-modal" role="dialog" aria-modal="true" aria-labelledby="leave-confirm-title" onClick={(event) => event.stopPropagation()}>
        <h2 id="leave-confirm-title">LEAVE GAME?</h2>
        <p>Your progress in this game will be lost.</p>
        <div className="leave-confirm-actions">
          <button onClick={onCancel}>STAY</button>
          <button onClick={onConfirm}>LEAVE</button>
        </div>
      </div>
    </div>
  );
}

export default LeaveConfirmModal;
