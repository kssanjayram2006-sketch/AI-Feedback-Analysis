import React, { useEffect, useState } from 'react';
import { feedbackApi } from '../services/api';
import SentimentBadge from '../components/SentimentBadge';

const DEFAULT_CATEGORIES = [
  'Teaching and Faculty',
  'Infrastructure',
  'Hostel Facilities',
  'Food and Canteen',
  'Transportation',
  'Library',
  'General Feedback',
];

export default function StudentDashboard() {
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [category, setCategory] = useState(DEFAULT_CATEGORIES[0]);
  const [rating, setRating] = useState(5);
  const [description, setDescription] = useState('');

  const [myFeedback, setMyFeedback] = useState([]);
  const [latestAnalysis, setLatestAnalysis] = useState(null);
  const [loadingList, setLoadingList] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    let cancelled = false;

    const loadInitial = async () => {
      try {
        const [catRes, listRes] = await Promise.all([
          feedbackApi.getCategories().catch(() => null),
          feedbackApi.getMyFeedback(),
        ]);
        if (cancelled) return;

        if (catRes?.categories?.length) {
          setCategories(catRes.categories);
          setCategory(catRes.categories[0]);
        }
        setMyFeedback(listRes?.feedback || []);
      } catch (err) {
        if (!cancelled) {
          setError(err.response?.data?.message || 'Unable to load your feedback history.');
        }
      } finally {
        if (!cancelled) {
          setLoadingList(false);
        }
      }
    };

    loadInitial();
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = description.trim();
    if (trimmed.length < 5) {
      setError('Please write at least 5 characters describing your feedback.');
      return;
    }

    setError('');
    setSuccessMsg('');
    setSubmitting(true);
    try {
      const data = await feedbackApi.submitFeedback({
        category,
        rating: Number(rating),
        description: trimmed,
      });

      if (data?.feedback) {
        setMyFeedback((prev) => [data.feedback, ...prev]);
        setLatestAnalysis({
          ...data.feedback,
          analysisSource: data.analysisSource,
        });
      }
      setDescription('');
      setRating(5);
      setSuccessMsg('Feedback submitted and analyzed successfully.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to submit feedback.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (id) => {
    try {
      await feedbackApi.deleteFeedback(id);
      setMyFeedback((prev) => prev.filter((item) => item._id !== id));
    } catch (err) {
      setError(err.response?.data?.message || 'Could not delete feedback entry.');
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Student Feedback Portal</h1>
          <p className="muted-text">Share campus feedback and view instant AI sentiment insights.</p>
        </div>
      </div>

      <div className="two-col-grid">
        <section className="card">
          <h2>Submit New Feedback</h2>
          {error && <div className="alert alert-error">{error}</div>}
          {successMsg && <div className="alert alert-success">{successMsg}</div>}

          <form onSubmit={handleSubmit} className="form-stack">
            <label className="field-label">
              Category
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                className="select"
              >
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </label>

            <div className="field-label">
              <span>Rating ({rating}/5)</span>
              <div className="rating-group" role="group" aria-label="Feedback Rating">
                {[1, 2, 3, 4, 5].map((num) => (
                  <button
                    key={num}
                    type="button"
                    onClick={() => setRating(num)}
                    className={`rating-btn ${rating === num ? 'active' : ''}`}
                  >
                    {num} ★
                  </button>
                ))}
              </div>
            </div>

            <label className="field-label">
              Description
              <textarea
                rows={4}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Describe your experience, concern, or suggestion..."
                className="textarea"
                maxLength={2000}
                required
              />
            </label>

            <button type="submit" disabled={submitting} className="btn btn-primary">
              {submitting ? 'Analyzing & Submitting...' : 'Submit Feedback'}
            </button>
          </form>

          {latestAnalysis && (
            <div className="analysis-preview">
              <div className="analysis-header">
                <h3>Latest AI Analysis</h3>
                <SentimentBadge sentiment={latestAnalysis.sentiment} />
              </div>
              <p>{latestAnalysis.summary}</p>
              {latestAnalysis.identifiedIssue && (
                <p className="muted-text">
                  <strong>Identified Issue:</strong> {latestAnalysis.identifiedIssue}
                </p>
              )}
              {Array.isArray(latestAnalysis.keywords) && latestAnalysis.keywords.length > 0 && (
                <div className="keyword-row">
                  {latestAnalysis.keywords.map((kw) => (
                    <span key={kw} className="keyword-chip">
                      #{kw}
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>

        <section className="card">
          <h2>My Submitted Feedback ({myFeedback.length})</h2>
          {loadingList ? (
            <p className="muted-text">Loading your submissions...</p>
          ) : myFeedback.length === 0 ? (
            <p className="muted-text">You haven&apos;t submitted any feedback yet.</p>
          ) : (
            <div className="feedback-list">
              {myFeedback.map((item) => (
                <article key={item._id} className="feedback-item">
                  <div className="feedback-item-top">
                    <div>
                      <strong>{item.category}</strong>
                      <span className="rating-pill">{item.rating}/5</span>
                      <SentimentBadge sentiment={item.sentiment} />
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDelete(item._id)}
                      className="btn btn-danger-ghost btn-sm"
                    >
                      Delete
                    </button>
                  </div>
                  <p className="feedback-desc">{item.description}</p>
                  {item.summary && (
                    <p className="feedback-summary">
                      <strong>Summary:</strong> {item.summary}
                    </p>
                  )}
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
