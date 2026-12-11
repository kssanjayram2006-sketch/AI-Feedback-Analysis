import React from 'react';

const SENTIMENT_CLASS = {
  Positive: 'badge-positive',
  Negative: 'badge-negative',
  Neutral: 'badge-neutral',
};

export default function SentimentBadge({ sentiment }) {
  const label = sentiment || 'Neutral';
  const cls = SENTIMENT_CLASS[label] || 'badge-neutral';
  return <span className={`sentiment-badge ${cls}`}>{label}</span>;
}
