import { BarChart as RechartsBarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

export interface GroupBarChartData {
  name: string;
  [key: string]: string | number | undefined;
}

interface GroupBarChartProps {
  data: GroupBarChartData[];
  bars: Array<{ dataKey: string; name: string; color: string }>;
  height?: number;
  showGrid?: boolean;
  showLegend?: boolean;
}

export default function GroupBarChart({
  data,
  bars,
  height = 300,
  showGrid = true,
  showLegend = true,
}: GroupBarChartProps) {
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
          dataKey="name" 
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
        {bars.map((bar) => (
          <Bar 
            key={bar.dataKey}
            dataKey={bar.dataKey} 
            fill={bar.color}
            name={bar.name}
            radius={[4, 4, 0, 0]}
          />
        ))}
      </RechartsBarChart>
    </ResponsiveContainer>
  );
}

