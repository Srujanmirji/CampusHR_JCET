import type { ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useCan } from '@/features/auth/hooks/useCan';

type TodayItem = {
  label: string;
  detail: ReactNode;
  href: string;
  permission: string;
  primary?: boolean;
};

export function TodayAtJcet({
  items,
  context,
}: {
  items: TodayItem[];
  context: string;
}) {
  const can = useCan();
  const visible = items.filter(({ permission }) => can(permission));
  return (
    <section aria-labelledby="today-at-jcet" className="today-panel">
      <div className="today-panel-heading">
        <div>
          <h2 id="today-at-jcet" className="workspace-section-title">
            Today at JCET
          </h2>
          <p className="text-sm text-muted-foreground">{context}</p>
        </div>
        <img src="/assets/jcet-campus.png" alt="" width="656" height="305" />
      </div>
      {visible.length > 0 && (
        <ul className="today-list" aria-label="Campus priorities">
          {visible.map(({ label, detail, href, primary }) => (
            <li key={label}>
              <Link
                to={href}
                className="today-task"
                data-priority={primary || undefined}
              >
                <span className="min-w-0">
                  <span className="today-task-label">{label}</span>
                  <span className="today-task-detail">{detail}</span>
                </span>
                <ArrowUpRight aria-hidden="true" size={16} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
