import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export default function Navbar() {
  const { teacher, isAuthenticated, logout } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const isStudentPortalRoute =
    location.pathname.startsWith('/join') || location.pathname.startsWith('/play');

  function handleLogout() {
    logout();
    navigate('/teacher/login');
  }

  if (isStudentPortalRoute) {
    return (
      <header className="navbar">
        <div className="navbar-inner">
          <Link to="/join" className="brand">
            <span className="brand-badge">CQ</span>
            <span>Classroom Quiz</span>
          </Link>
          <span className="nav-user">Student Quiz Portal</span>
        </div>
      </header>
    );
  }

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to={isAuthenticated ? '/teacher/dashboard' : '/'} className="brand">
          <span className="brand-badge">CQ</span>
          <span>Classroom Quiz</span>
        </Link>

        <nav className="nav-actions">
          <Link to="/join" className="btn btn-secondary btn-sm">
            Join Quiz
          </Link>
          {isAuthenticated ? (
            <>
              <span className="nav-user">Signed in as {teacher.name}</span>
              <Link to="/teacher/dashboard" className="btn btn-secondary btn-sm">
                Dashboard
              </Link>
              <Link to="/teacher/sessions" className="btn btn-secondary btn-sm">
                Past Sessions
              </Link>
              <button type="button" onClick={handleLogout} className="btn btn-secondary btn-sm">
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/teacher/login" className="btn btn-primary btn-sm">
                Teacher Login
              </Link>
              {location.pathname.startsWith('/teacher') && (
                <Link to="/teacher/register" className="btn btn-secondary btn-sm">
                  Register
                </Link>
              )}
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
