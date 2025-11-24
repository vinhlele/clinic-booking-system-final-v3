import { PieChart as RechartsPieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend } from 'recharts';

export interface PieChartData {
  name: string;
  value: number;
  color?: string;
}

interface PieChartProps {
  data: PieChartData[];
  height?: number;
  colors?: string[];
  showLegend?: boolean;
  innerRadius?: number;
  outerRadius?: number;
  label?: boolean;
}

const DEFAULT_COLORS = [
  '#0d6efd', // primary
  '#198754', // success
  '#ffc107', // warning
  '#dc3545', // danger
  '#0dcaf0', // info
  '#6f42c1', // purple
  '#fd7e14', // orange
  '#20c997', // teal
];

export default function PieChart({
  data,
  height = 300,
  colors = DEFAULT_COLORS,
  showLegend = true,
  innerRadius = 0,
  outerRadius = 80,
  label = false,
}: PieChartProps) {
  if (!data || data.length === 0) {
    return (
      <div className="text-center text-muted py-5" style={{ height: `${height}px` }}>
        Không có dữ liệu
      </div>
    );
  }

  // Map colors to data
  const dataWithColors = data.map((item, index) => ({
    ...item,
    color: item.color || colors[index % colors.length],
  }));

  const renderLabel = (entry: PieChartData) => {
    if (!label) return '';
    const total = dataWithColors.reduce((sum, item) => sum + item.value, 0);
    const percent = ((entry.value / total) * 100).toFixed(1);
    return `${entry.name}: ${percent}%`;
  };

  return (
    <ResponsiveContainer width="100%" height={height}>
      <RechartsPieChart>
        <Pie
          data={dataWithColors}
          cx="50%"
          cy="50%"
          label={label ? renderLabel : false}
          outerRadius={outerRadius}
          innerRadius={innerRadius}
          fill="#8884d8"
          dataKey="value"
        >
          {dataWithColors.map((entry, index) => (
            <Cell key={`cell-${index}`} fill={entry.color} />
          ))}
        </Pie>
        <Tooltip 
          formatter={(value: number) => value.toLocaleString('vi-VN')}
        />
        {showLegend && (
          <Legend 
            verticalAlign="bottom" 
            height={36}
            formatter={(value) => value}
          />
        )}
      </RechartsPieChart>
    </ResponsiveContainer>
  );
}

