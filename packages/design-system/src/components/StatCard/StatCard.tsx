import { cx, type CommonProps } from '../../internal/cx';

export interface StatCardProps extends CommonProps {
  label: string;
  value: string;
  detail?: string;
  tone?: 'neutral' | 'leaf' | 'blush' | 'lilac' | 'amber';
}

export function StatCard({
  label,
  value,
  detail,
  tone = 'neutral',
  className,
  id,
  'data-testid': testId,
}: StatCardProps) {
  return (
    <div className={cx('kl-stat', 'kl-tone-' + tone, className)} id={id} data-testid={testId}>
      <span>{label}</span>
      <output className="display-lg">{value}</output>
      {detail && <small>{detail}</small>}
    </div>
  );
}
