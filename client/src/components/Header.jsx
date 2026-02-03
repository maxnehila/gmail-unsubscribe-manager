export function Header({ email, onDisconnect }) {
  return (
    <header className="header">
      <h1>Gmail Unsubscribe Manager</h1>
      {email && (
        <div className="user-info">
          <span>{email}</span>
          <button onClick={onDisconnect} className="btn btn-secondary">
            Disconnect
          </button>
        </div>
      )}
    </header>
  );
}
