import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export default function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('student');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || password.length < 6) {
      setError('Provide your name, a valid email, and a password of at least 6 characters.');
      return;
    }

    setError('');
    setSubmitting(true);
    try {
      const data = await register({
        name: name.trim(),
        email: email.trim(),
        password,
        role,
      });
      const assignedRole = data?.user?.role || role;
      navigate(assignedRole === 'admin' ? '/admin' : '/student', { replace: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Registration failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-wrapper">
      <div className="card auth-card">
        <span className="badge">Create Account</span>
        <h1>Register</h1>
        <p className="muted-text">Sign up as a student to submit feedback or as an administrator.</p>

        {error && <div className="alert alert-error">{error}</div>}

        <form onSubmit={handleSubmit} className="form-stack">
          <label className="field-label">
            Full Name
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Aarav Sharma"
              className="input"
              required
            />
          </label>

          <label className="field-label">
            Email Address
            <input
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="aarav@college.edu"
              className="input"
              required
            />
          </label>

          <label className="field-label">
            Password
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="At least 6 characters"
              className="input"
              required
            />
          </label>

          <label className="field-label">
            Account Role
            <select value={role} onChange={(e) => setRole(e.target.value)} className="select">
              <option value="student">Student</option>
              <option value="admin">Admin</option>
            </select>
          </label>

          <button type="submit" disabled={submitting} className="btn btn-primary btn-block">
            {submitting ? 'Creating account...' : 'Create Account'}
          </button>
        </form>

        <p className="auth-footer">
          Already registered? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  );
}
