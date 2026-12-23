import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
import { PageTransition } from '@/components/shared/PageTransition';
import { useSession } from '@/features/auth/hooks/useSession';
import { TrainingRecords } from '../components/TrainingRecords';

export default function TrainingPage() {
  const session = useSession();
  const employeeId =
    session.status === 'signedIn' ? session.user.employeeId : null;

  return (
    <PageTransition>
      <PageHeader
        title="Training"
        description="Courses, workshops and faculty development programmes you have completed."
      />
      {employeeId ? (
        <TrainingRecords employeeId={employeeId} />
      ) : (
        <EmptyState
          title="Your login is not linked to a staff record"
          description="Training is kept on a staff record. Ask the HR office to link your login."
        />
      )}
    </PageTransition>
  );
}
