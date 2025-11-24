import { BarChart as RechartsBarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

export interface BarChartData {
  name: string;
  value: number;
  [key: string]: string | number;
}

interface BarChartProps {
  data: BarChartData[];
  dataKey?: string;
  xAxisKey?: string;
  height?: number;
  color?: string;
  showGrid?: boolean;
  showLegend?: boolean;
  label?: string;
}

export default function BarChart({
  data,
  dataKey = 'value',
  xAxisKey = 'name',
  height = 300,
  color = '#0d6efd',
  showGrid = true,
  showLegend = false,
  label,
}: BarChartProps) {
  if (!data || data.length === 0) {
    return (
      <div className="text-center text-muted py-5" style={{ height: `${height}px` }}>
        Không có dữ liệu
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <RechartsBarChart data={data} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
        {showGrid && <CartesianGrid strokeDasharray="3 3" />}
        <XAxis 
          dataKey={xAxisKey} 
          tick={{ fontSize: 12 }}
          angle={-45}
          textAnchor="end"
          height={80}
        />
        <YAxis tick={{ fontSize: 12 }} />
        <Tooltip 
          formatter={(value: number) => value.toLocaleString('vi-VN')}
          labelStyle={{ color: '#000' }}
        />
        {showLegend && <Legend />}
        <Bar 
          dataKey={dataKey} 
          fill={color}
          name={label}
          radius={[4, 4, 0, 0]}
        />
      </RechartsBarChart>
    </ResponsiveContainer>
  );
}

