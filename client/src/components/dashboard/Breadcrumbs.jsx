export function Breadcrumbs({ path, onNavigate }) {
  if (!path || path.length <= 1) {
    return null;
  }

  return (
    <nav className="breadcrumbs" aria-label="Breadcrumb">
      {path.map((item, index) => (
        <span key={item.id} className="breadcrumb-item">
          {index > 0 && <span className="breadcrumb-separator">›</span>}
          {index < path.length - 1 ? (
            <button
              className="breadcrumb-link"
              onClick={() => onNavigate(item.id, item.filter)}
            >
              {item.label}
            </button>
          ) : (
            <span className="breadcrumb-current">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}
