import React, { useState } from 'react';
import { adminApi } from '../services/api';
import SentimentBadge from './SentimentBadge';

export default function RagAssistant({ categories = [] }) {
  const [question, setQuestion] = useState('');
  const [category, setCategory] = useState('All');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    const trimmed = question.trim();
    if (trimmed.length < 3) {
      setError('Please enter a question with at least 3 characters.');
      return;
    }

    setError('');
    setLoading(true);
    try {
      const data = await adminApi.askQuestion({ question: trimmed, category, topK: 5 });
      setResult(data);
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to get an answer from the RAG assistant.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <section className="card rag-card">
      <div className="card-header-row">
        <div>
          <h3>Ask AI Feedback Assistant (TF-IDF + Cosine RAG)</h3>
          <p className="muted-text">
            Ask natural-language questions across student feedback and inspect matched source excerpts.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="rag-form">
        <div className="rag-input-row">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder="e.g., What are the main Wi-Fi or hostel complaints?"
            aria-label="Ask AI Feedback Assistant"
            className="input"
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="RAG Category Filter"
            className="select rag-select"
          >
            <option value="All">All Categories</option>
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat}
              </option>
            ))}
          </select>
          <button type="submit" disabled={loading} className="btn btn-primary">
            {loading ? 'Searching...' : 'Ask AI'}
          </button>
        </div>
      </form>

      {error && <div className="alert alert-error">{error}</div>}

      {result && (
        <div className="rag-result">
          <div className="rag-answer-header">
            <span className="pill-meta">
              Source: {result.answerSource === 'gemini' ? 'Gemini RAG' : 'Extractive Fallback'}
            </span>
            <span className="pill-meta">Searched: {result.totalDocumentsSearched} entries</span>
          </div>
          <p className="rag-answer-text">{result.answer}</p>

          {Array.isArray(result.sources) && result.sources.length > 0 && (
            <div className="rag-sources">
              <h4>Matched Feedback Sources ({result.sources.length})</h4>
              <div className="source-list">
                {result.sources.map((src, index) => (
                  <div key={src.id || index} className="source-item">
                    <div className="source-meta">
                      <strong>{src.category}</strong>
                      <span>Rating: {src.rating}/5</span>
                      <SentimentBadge sentiment={src.sentiment} />
                      <span className="similarity-chip">
                        Relevance: {(src.similarityScore * 100).toFixed(0)}%
                      </span>
                    </div>
                    <p>{src.identifiedIssue || src.summary || src.description}</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
