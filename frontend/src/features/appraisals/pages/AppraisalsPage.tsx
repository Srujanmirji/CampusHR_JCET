import { useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
import { PageTransition } from '@/components/shared/PageTransition';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useScope } from '@/features/auth/hooks/useCan';
import { useSession } from '@/features/auth/hooks/useSession';
import { errorMessage, getAppraisal } from '../api/appraisals';
import {
  AppraisalFacts,
  MarksList,
  SelfReportView,
} from '../components/AppraisalReport';
import { AppraisalStatusBadge } from '../components/AppraisalStatusBadge';
import { MyAppraisals } from '../components/MyAppraisals';
import { SelfAppraisalForm } from '../components/SelfAppraisalForm';
import { TeamAppraisals } from '../components/TeamAppraisals';

export default function AppraisalsPage() {
  const scopeOf = useScope();
  const [params, setParams] = useSearchParams();
  const openId = params.get('open');
  const tab = params.get('tab') ?? 'mine';
  const open = (id: string) => setParams({ tab, open: id });

  const ownList = scopeOf('appraisal.submit') !== undefined;
  const readScope = scopeOf('appraisal.read');
  const teamList = readScope === 'all' || readScope === 'department';

  return (
    <PageTransition>
      <PageHeader
        title="Appraisals"
        description="The yearly self-appraisal, reviewed by the HOD and the Principal."
      />
      {openId ? (
        <AppraisalDetail
          key={openId}
          id={openId}
          onBack={() => setParams({ tab })}
        />
      ) : ownList && teamList ? (
        <Tabs
          value={tab === 'team' ? 'team' : 'mine'}
          onValueChange={(value) => setParams({ tab: value })}
        >
          <TabsList className="leave-tabs mb-4">
            <TabsTrigger value="mine">My appraisals</TabsTrigger>
            <TabsTrigger value="team">Department</TabsTrigger>
          </TabsList>
          <TabsContent value="mine">
            <MyAppraisals onOpen={open} />
          </TabsContent>
          <TabsContent value="team">
            <TeamAppraisals onOpen={open} />
          </TabsContent>
        </Tabs>
      ) : teamList ? (
        <TeamAppraisals onOpen={open} />
      ) : (
        <MyAppraisals onOpen={open} />
      )}
    </PageTransition>
  );
}

function AppraisalDetail({ id, onBack }: { id: string; onBack: () => void }) {
  const session = useSession();
  const queryClient = useQueryClient();
  const queryKey = ['appraisals', 'detail', id];
  const query = useQuery({ queryKey, queryFn: () => getAppraisal(id) });
  const appraisal = query.data;
  const isOwn =
    session.status === 'signedIn' &&
    session.user.employeeId === appraisal?.employee.id;

  return (
    <div className="flex flex-col gap-5">
      <Button variant="ghost" className="self-start" onClick={onBack}>
        <ArrowLeft />
        All appraisals
      </Button>
      {query.isPending ? (
        <div role="status">
          <span className="sr-only">Loading the appraisal…</span>
          <Skeleton className="h-96 w-full" />
        </div>
      ) : !appraisal ? (
        <div role="alert">
          <EmptyState
            title="The appraisal could not be loaded"
            description={errorMessage(query.error)}
            actionLabel="Try again"
            onAction={() => void query.refetch()}
          />
        </div>
      ) : (
        <>
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="workspace-section-title">
              {isOwn ? '' : `${appraisal.employee.name}, `}
              {appraisal.year.name}
            </h2>
            <AppraisalStatusBadge row={appraisal} />
          </div>
          <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1fr)_20rem]">
            <Card>
              <CardContent className="flex flex-col gap-6">
                {isOwn && appraisal.status === 'DRAFT' ? (
                  <SelfAppraisalForm
                    appraisal={appraisal}
                    onChanged={(next) => {
                      queryClient.setQueryData(queryKey, next);
                      void queryClient.invalidateQueries({
                        queryKey: ['appraisals', 'mine'],
                      });
                    }}
                    onDeleted={() => {
                      void queryClient.invalidateQueries({
                        queryKey: ['appraisals', 'mine'],
                      });
                      onBack();
                    }}
                    onReload={async () => (await query.refetch()).data}
                  />
                ) : (
                  <>
                    {appraisal.finalReview && (
                      <MarksList
                        title="Final marks"
                        result={appraisal.finalReview}
                        scoring={appraisal.scoring}
                      />
                    )}
                    <SelfReportView report={appraisal.selfReport} />
                  </>
                )}
              </CardContent>
            </Card>
            <Card>
              <CardContent>
                <AppraisalFacts
                  facts={appraisal.facts}
                  isDraft={appraisal.status === 'DRAFT'}
                />
              </CardContent>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
