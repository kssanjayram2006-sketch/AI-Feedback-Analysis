import React from 'react';
import {
  Chart as ChartJS,
  ArcElement,
  BarElement,
  CategoryScale,
  LinearScale,
  Tooltip,
  Legend,
} from 'chart.js';
import { Doughnut, Bar } from 'react-chartjs-2';

ChartJS.register(ArcElement, BarElement, CategoryScale, LinearScale, Tooltip, Legend);

export default function ChartsPanel({ sentimentDistribution, categoryBreakdown }) {
  const dist = sentimentDistribution || { Positive: 0, Neutral: 0, Negative: 0 };
  const breakdown = Array.isArray(categoryBreakdown) ? categoryBreakdown : [];

  const doughnutData = {
    labels: ['Positive', 'Neutral', 'Negative'],
    datasets: [
      {
        data: [dist.Positive || 0, dist.Neutral || 0, dist.Negative || 0],
        backgroundColor: ['#16a34a', '#64748b', '#dc2626'],
        borderColor: ['#ffffff', '#ffffff', '#ffffff'],
        borderWidth: 2,
      },
    ],
  };

  const barData = {
    labels: breakdown.map((item) => item.category),
    datasets: [
      {
        label: 'Submissions',
        data: breakdown.map((item) => item.count),
        backgroundColor: '#2563eb',
        borderRadius: 6,
      },
      {
        label: 'Avg Rating (x1)',
        data: breakdown.map((item) => item.averageRating),
        backgroundColor: '#0ea5e9',
        borderRadius: 6,
      },
    ],
  };

  const barOptions = {
    responsive: true,
    maintainAspectRatio: false,
    plugins: {
      legend: { position: 'top' },
    },
    scales: {
      y: { beginAtZero: true },
    },
  };

  return (
    <div className="charts-grid">
      <div className="card chart-card">
        <h3>Sentiment Distribution</h3>
        <div className="chart-box doughnut-box">
          <Doughnut
            data={doughnutData}
            options={{ responsive: true, maintainAspectRatio: false, plugins: { legend: { position: 'bottom' } } }}
          />
        </div>
      </div>

      <div className="card chart-card">
        <h3>Feedback by Category & Average Rating</h3>
        <div className="chart-box">
          <Bar data={barData} options={barOptions} />
        </div>
      </div>
    </div>
  );
}
