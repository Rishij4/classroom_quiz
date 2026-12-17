export default function StatusBanner({ type = 'info', message }) {
  if (!message) return null;
  return (
    <div className={`banner banner-${type}`} role={type === 'error' ? 'alert' : 'status'}>
      {message}
    </div>
  );
}
