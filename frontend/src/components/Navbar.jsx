import React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  return (
    <header className="navbar">
      <div className="navbar-inner">
        <Link to="/" className="navbar-brand">
          <span className="brand-dot" />
          <span>CampusPulse AI</span>
        </Link>

        <nav className="navbar-actions">
          {user ? (
            <>
              <span className="user-pill">
                {user.name} <span className={`role-tag role-${user.role}`}>{user.role}</span>
              </span>
              {user.role === 'admin' ? (
                <Link to="/admin" className="nav-link">
                  Admin Dashboard
                </Link>
              ) : (
                <Link to="/student" className="nav-link">
                  Submit Feedback
                </Link>
              )}
              <button type="button" onClick={handleLogout} className="btn btn-outline btn-sm">
                Logout
              </button>
            </>
          ) : (
            <>
              <Link to="/login" className="nav-link">
                Sign In
              </Link>
              <Link to="/register" className="btn btn-primary btn-sm">
                Register
              </Link>
            </>
          )}
        </nav>
      </div>
    </header>
  );
}
