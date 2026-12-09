import { Link } from 'react-router-dom';
import { Card, CardHeader, CardContent } from '@/components/ui/card';

export function MetricCard({
  label,
  value,
  detail,
  href,
}: {
  label: string;
  value: number | string;
  detail: string;
  href?: string;
}) {
  const metric = (
    <Card className="metric-card h-full ring-0">
      <CardHeader>
        <h2 className="metric-label">{label}</h2>
      </CardHeader>
      <CardContent>
        <p className="metric-value">{value}</p>
        <p className="metric-detail">{detail}</p>
      </CardContent>
    </Card>
  );

  return href ? (
    <Link
      to={href}
      className="block h-full rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
    >
      {metric}
    </Link>
  ) : (
    metric
  );
}
