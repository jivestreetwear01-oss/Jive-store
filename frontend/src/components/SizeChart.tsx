// Garment measurements in inches (laid flat). Update these to match your production spec sheets.
export const SIZE_CHARTS = {
  'Oversized T-Shirts': {
    columns: ['Size', 'Chest', 'Length', 'Shoulder', 'Sleeve'],
    rows: [
      ['S', '42', '27', '20', '9'],
      ['M', '44', '28', '21', '9.5'],
      ['L', '46', '29', '22', '10'],
      ['XL', '48', '30', '23', '10.5'],
      ['XXL', '50', '31', '24', '11'],
      ['3XL', '52', '32', '25', '11.5'],
    ],
  },
  'Hoodies & Sweatshirts': {
    columns: ['Size', 'Chest', 'Length', 'Shoulder', 'Sleeve'],
    rows: [
      ['S', '44', '26.5', '22', '23'],
      ['M', '46', '27.5', '23', '23.5'],
      ['L', '48', '28.5', '24', '24'],
      ['XL', '50', '29.5', '25', '24.5'],
      ['XXL', '52', '30.5', '26', '25'],
      ['3XL', '54', '31.5', '27', '25.5'],
    ],
  },
} as const;

export type ChartName = keyof typeof SIZE_CHARTS;

export default function SizeChart({ name }: { name: ChartName }) {
  const chart = SIZE_CHARTS[name];
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[420px] border-collapse text-left text-[14px]">
        <caption className="mb-3 text-left text-[11px] font-semibold uppercase tracking-label">{name} — inches</caption>
        <thead>
          <tr className="border-b border-ink">{chart.columns.map((c) => (<th key={c} scope="col" className="py-3 pr-4 text-[11px] font-semibold uppercase tracking-wider">{c}</th>))}</tr>
        </thead>
        <tbody>
          {chart.rows.map((r) => (
            <tr key={r[0]} className="border-b border-mist">
              {r.map((cell, i) => (i === 0 ? <th key={i} scope="row" className="py-3 pr-4 font-semibold">{cell}</th> : <td key={i} className="py-3 pr-4 tabular-nums text-graphite">{cell}</td>))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
