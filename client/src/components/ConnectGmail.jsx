export function ConnectGmail({ onConnect, loading }) {
  if (loading) {
    return (
      <div className="connect-container">
        <p>Checking authentication...</p>
      </div>
    );
  }

  return (
    <div className="connect-container">
      <h2>Connect Your Gmail Account</h2>
      <p>
        This app will scan your inbox to find subscription emails and help you
        unsubscribe from unwanted newsletters.
      </p>
      <button onClick={onConnect} className="btn btn-primary btn-large">
        Connect Gmail
      </button>
      <p className="permissions-note">
        Required permissions: Read and modify emails (to unsubscribe and move to trash)
      </p>
    </div>
  );
}
