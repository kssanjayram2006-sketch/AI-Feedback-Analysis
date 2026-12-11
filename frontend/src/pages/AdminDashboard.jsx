import React, { useCallback, useEffect, useState } from 'react';
import { adminApi, feedbackApi } from '../services/api';
import ChartsPanel from '../components/ChartsPanel';
import RagAssistant from '../components/RagAssistant';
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

const escapeCsvCell = (value) => {
  const raw = String(value ?? '');
  const safe = /^[=+\-@\t\r]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
};

export default function AdminDashboard() {
  const [categories, setCategories] = useState(DEFAULT_CATEGORIES);
  const [dashboardData, setDashboardData] = useState(null);
  const [feedbackList, setFeedbackList] = useState([]);

  const [selectedReportCategory, setSelectedReportCategory] = useState(DEFAULT_CATEGORIES[0]);
  const [categoryReport, setCategoryReport] = useState(null);
  const [reportCached, setReportCached] = useState(false);

  const [filterCategory, setFilterCategory] = useState('All');
  const [filterSentiment, setFilterSentiment] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');

  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  const loadDashboardAndList = useCallback(
    async ({ refresh = false } = {}) => {
      try {
        if (refresh) setRefreshing(true);
        else setLoading(true);
        setError('');

        const [catRes, dashRes, listRes] = await Promise.all([
          feedbackApi.getCategories().catch(() => null),
          adminApi.getDashboard(refresh),
          feedbackApi.getAllFeedback({
            category: filterCategory,
            sentiment: filterSentiment,
            search: searchQuery.trim() || undefined,
          }),
        ]);

        if (catRes?.categories?.length) {
          setCategories(catRes.categories);
        }
        setDashboardData(dashRes);
        setFeedbackList(listRes?.feedback || []);
      } catch (err) {
        setError(err.response?.data?.message || 'Failed to load admin analytics.');
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [filterCategory, filterSentiment, searchQuery]
  );

  useEffect(() => {
    loadDashboardAndList();
  }, [loadDashboardAndList]);

  useEffect(() => {
    let cancelled = false;
    adminApi
      .getCategoryReport(selectedReportCategory)
      .then((res) => {
        if (!cancelled) {
          setCategoryReport(res?.report || null);
          setReportCached(Boolean(res?.cached));
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCategoryReport(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedReportCategory]);

  const handleDeleteFeedback = async (id) => {
    try {
      await feedbackApi.deleteFeedback(id);
      await loadDashboardAndList({ refresh: true });
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to delete feedback.');
    }
  };

  const handleExportCsv = () => {
    const headers = ['Student', 'Category', 'Rating', 'Sentiment', 'Identified Issue', 'Description'];
    const rows = feedbackList.map((item) => [
      escapeCsvCell(item.userId?.name || 'Student'),
      escapeCsvCell(item.category),
      escapeCsvCell(item.rating),
      escapeCsvCell(item.sentiment),
      escapeCsvCell(item.identifiedIssue || ''),
      escapeCsvCell(item.description),
    ]);
    const csvContent = [headers.join(','), ...rows.map((r) => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', 'student-feedback-report.csv');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  if (loading && !dashboardData) {
    return (
      <div className="page-loading">
        <div className="spinner" />
        <p>Loading admin analytics...</p>
      </div>
    );
  }

  const stats = dashboardData?.stats || {
    totalFeedback: 0,
    positiveCount: 0,
    negativeCount: 0,
    neutralCount: 0,
    averageRating: 0,
    sentimentDistribution: { Positive: 0, Neutral: 0, Negative: 0 },
    categoryBreakdown: [],
    frequentlyReportedIssues: [],
    recommendations: [],
    overallSummary: 'No feedback data available yet.',
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div>
          <h1>Admin Analytics Dashboard</h1>
          <p className="muted-text">
            Monitor campus sentiment, inspect category reports, and query feedback with AI.
          </p>
        </div>
        <div className="header-actions">
          <span className={`cache-pill ${dashboardData?.cached ? 'cache-hit' : 'cache-miss'}`}>
            {dashboardData?.cached ? 'Redis Cache Hit' : 'Live Computed'}
          </span>
          <button
            type="button"
            onClick={() => loadDashboardAndList({ refresh: true })}
            disabled={refreshing}
            className="btn btn-outline"
          >
            {refreshing ? 'Refreshing...' : 'Refresh Analytics'}
          </button>
        </div>
      </div>

      {error && <div className="alert alert-error">{error}</div>}

      <section className="kpi-grid">
        <div className="card kpi-card">
          <span className="kpi-label">Total Feedback</span>
          <strong className="kpi-value">{stats.totalFeedback}</strong>
        </div>
        <div className="card kpi-card">
          <span className="kpi-label">Average Rating</span>
          <strong className="kpi-value">{stats.averageRating} / 5</strong>
        </div>
        <div className="card kpi-card kpi-positive">
          <span className="kpi-label">Positive</span>
          <strong className="kpi-value">{stats.positiveCount}</strong>
        </div>
        <div className="card kpi-card kpi-neutral">
          <span className="kpi-label">Neutral</span>
          <strong className="kpi-value">{stats.neutralCount}</strong>
        </div>
        <div className="card kpi-card kpi-negative">
          <span className="kpi-label">Negative</span>
          <strong className="kpi-value">{stats.negativeCount}</strong>
        </div>
      </section>

      <section className="two-col-grid">
        <div className="card">
          <div className="card-header-row">
            <h3>Executive AI Summary</h3>
            <span className="pill-meta">
              {dashboardData?.aiSummarySource === 'gemini' ? 'Gemini AI' : 'Fallback Summary'}
            </span>
          </div>
          <p className="summary-text">{stats.overallSummary}</p>

          {stats.recommendations?.length > 0 && (
            <div className="list-section">
              <h4>Recommended Actions</h4>
              <ul>
                {stats.recommendations.map((rec, idx) => (
                  <li key={idx}>{rec}</li>
                ))}
              </ul>
            </div>
          )}
        </div>

        <div className="card">
          <h3>Frequently Reported Issues</h3>
          {stats.frequentlyReportedIssues?.length > 0 ? (
            <ul className="issues-list">
              {stats.frequentlyReportedIssues.map((entry, idx) => (
                <li key={idx} className="issue-row">
                  <span>{entry.issue}</span>
                  <span className="issue-count">{entry.count}x</span>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted-text">No recurring issues reported yet.</p>
          )}
        </div>
      </section>

      <ChartsPanel
        sentimentDistribution={stats.sentimentDistribution}
        categoryBreakdown={stats.categoryBreakdown}
      />

      <RagAssistant categories={categories} />

      <section className="card">
        <div className="card-header-row">
          <div>
            <h3>Category Deep-Dive Report</h3>
            <p className="muted-text">Inspect cached per-category metrics and recent issues.</p>
          </div>
          <div className="inline-controls">
            <span className={`cache-pill ${reportCached ? 'cache-hit' : 'cache-miss'}`}>
              {reportCached ? 'Cached' : 'Live'}
            </span>
            <select
              value={selectedReportCategory}
              onChange={(e) => setSelectedReportCategory(e.target.value)}
              aria-label="Category Report Selector"
              className="select"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>

        {categoryReport ? (
          <div className="category-report-grid">
            <div className="report-stat">
              <span>Submissions</span>
              <strong>{categoryReport.totalFeedback}</strong>
            </div>
            <div className="report-stat">
              <span>Avg Rating</span>
              <strong>{categoryReport.averageRating} / 5</strong>
            </div>
            <div className="report-stat">
              <span>Positive / Neutral / Negative</span>
              <strong>
                {categoryReport.sentimentDistribution?.Positive || 0} /{' '}
                {categoryReport.sentimentDistribution?.Neutral || 0} /{' '}
                {categoryReport.sentimentDistribution?.Negative || 0}
              </strong>
            </div>
          </div>
        ) : (
          <p className="muted-text">No category report available.</p>
        )}
      </section>

      <section className="card">
        <div className="card-header-row">
          <h3>All Student Feedback ({feedbackList.length})</h3>
          <div className="filter-bar">
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search feedback..."
              aria-label="Search feedback"
              className="input"
            />
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              aria-label="Filter by category"
              className="select"
            >
              <option value="All">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
            <select
              value={filterSentiment}
              onChange={(e) => setFilterSentiment(e.target.value)}
              aria-label="Filter by sentiment"
              className="select"
            >
              <option value="All">All Sentiments</option>
              <option value="Positive">Positive</option>
              <option value="Neutral">Neutral</option>
              <option value="Negative">Negative</option>
            </select>
            <button
              type="button"
              onClick={handleExportCsv}
              disabled={feedbackList.length === 0}
              className="btn btn-outline btn-sm"
            >
              Export CSV
            </button>
          </div>
        </div>

        {feedbackList.length === 0 ? (
          <p className="muted-text">No feedback entries match the current filters.</p>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Student</th>
                  <th>Category</th>
                  <th>Rating</th>
                  <th>Sentiment</th>
                  <th>Feedback & Summary</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {feedbackList.map((item) => (
                  <tr key={item._id}>
                    <td>{item.userId?.name || 'Student'}</td>
                    <td>{item.category}</td>
                    <td>{item.rating}/5</td>
                    <td>
                      <SentimentBadge sentiment={item.sentiment} />
                    </td>
                    <td>
                      <div>{item.description}</div>
                      {item.identifiedIssue && (
                        <small className="muted-text">Issue: {item.identifiedIssue}</small>
                      )}
                    </td>
                    <td>
                      <button
                        type="button"
                        onClick={() => handleDeleteFeedback(item._id)}
                        className="btn btn-danger-ghost btn-sm"
                      >
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
