import { BarChart as RechartsBarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

export interface HorizontalBarChartData {
  name: string;
  value: number;
  [key: string]: string | number;
}

interface HorizontalBarChartProps {
  data: HorizontalBarChartData[];
  dataKey?: string;
  yAxisKey?: string;
  height?: number;
  color?: string;
  showGrid?: boolean;
  showLegend?: boolean;
  label?: string;
}

export default function HorizontalBarChart({
  data,
  dataKey = 'value',
  yAxisKey = 'name',
  height = 300,
  color = '#0d6efd',
  showGrid = true,
  showLegend = false,
  label,
}: HorizontalBarChartProps) {
  if (!data || data.length === 0) {
    return (
      <div className="text-center text-muted py-5" style={{ height: `${height}px` }}>
        Không có dữ liệu
      </div>
    );
  }

  return (
    <ResponsiveContainer width="100%" height={height}>
      <RechartsBarChart 
        data={data} 
        layout="vertical"
        margin={{ top: 5, right: 30, left: 100, bottom: 5 }}
      >
        {showGrid && <CartesianGrid strokeDasharray="3 3" />}
        <XAxis type="number" tick={{ fontSize: 12 }} />
        <YAxis 
          type="category" 
          dataKey={yAxisKey}
          tick={{ fontSize: 12 }}
          width={90}
        />
        <Tooltip 
          formatter={(value: number) => value.toLocaleString('vi-VN')}
          labelStyle={{ color: '#000' }}
        />
        {showLegend && <Legend />}
        <Bar 
          dataKey={dataKey} 
          fill={color}
          name={label}
          radius={[0, 4, 4, 0]}
        />
      </RechartsBarChart>
    </ResponsiveContainer>
  );
}

