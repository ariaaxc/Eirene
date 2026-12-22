import { useEffect, useRef } from 'react';
import { ArcElement, Chart, DoughnutController } from 'chart.js';
import './progress-ring.css';

Chart.register(ArcElement, DoughnutController);

interface ProgressRingProps {
  percent: number | null;
  color: string;
  label: string;
  valueText?: string;
  displayText: string;
}

const trackColor = '#edf2ef';

export function ProgressRing({ percent, color, label, valueText, displayText }: ProgressRingProps) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const chart = useRef<Chart<'doughnut', number[]> | null>(null);
  const hasValue = percent !== null && Number.isFinite(percent);
  const value = hasValue ? Math.max(0, Math.min(100, percent)) : 0;

  useEffect(() => {
    if (!canvas.current) return;
    const instance = new Chart(canvas.current, {
      type: 'doughnut',
      data: { datasets: [{ data: [0, 100], backgroundColor: [trackColor, trackColor], borderWidth: 0 }] },
      options: { cutout: '80%', animation: false, events: [], responsive: true, maintainAspectRatio: false },
    });
    chart.current = instance;
    return () => {
      instance.destroy();
      chart.current = null;
    };
  }, []);

  useEffect(() => {
    const instance = chart.current;
    if (!instance) return;
    const dataset = instance.data.datasets[0];
    dataset.data = [value, 100 - value];
    dataset.backgroundColor = [color, trackColor];
    instance.update('none');
  }, [value, color]);

  return (
    <div className="chart-progress-ring" role={hasValue ? 'progressbar' : undefined}
      aria-label={hasValue ? label : undefined} aria-valuemin={hasValue ? 0 : undefined}
      aria-valuemax={hasValue ? 100 : undefined} aria-valuenow={hasValue ? Math.round(value) : undefined}
      aria-valuetext={hasValue ? valueText : undefined}>
      <div className="chart-progress-ring__canvas"><canvas ref={canvas} aria-hidden="true" /></div>
      <strong>{displayText}</strong>
    </div>
  );
}
