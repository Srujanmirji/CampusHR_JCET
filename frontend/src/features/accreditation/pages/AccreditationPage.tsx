import { useQuery } from '@tanstack/react-query';
import { Download } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/shared/EmptyState';
import { MetricCard } from '@/components/shared/MetricCard';
import { PageHeader, SectionHeader } from '@/components/shared/PageHeader';
import { PageTransition } from '@/components/shared/PageTransition';
import { StatusBadge } from '@/components/shared/StatusBadge';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { apiRequest } from '@/services/api';

interface AccreditationResponse {
  data: {
    overview: {
      totalFaculty: number;
      phdCount: number;
      phdPercentage: number;
      avgExperienceYears: number;
    };
    cadreRatio: {
      professors: number;
      associateProfessors: number;
      assistantProfessors: number;
      otherTeaching: number;
      requiredProfessors: number;
      requiredAssociates: number;
      idealRatio: string;
      compliant: boolean;
    };
    research: {
      journal: number;
      conference: number;
      bookChapter: number;
      patent: number;
      total: number;
    };
    departments: Array<{
      departmentId: number;
      code: string;
      name: string;
      totalFaculty: number;
      phdCount: number;
      professors: number;
      associateProfessors: number;
      assistantProfessors: number;
      publications: number;
      patents: number;
    }>;
    faculty: Array<{
      employeeId: string;
      employeeCode: string;
      name: string;
      departmentCode: string;
      designation: string;
      joiningDate: string;
      serviceYears: number;
      highestQualification: string;
      isPhd: boolean;
      totalPublications: number;
      patent: number;
    }>;
  };
}

export default function AccreditationPage() {
  const query = useQuery({
    queryKey: ['accreditation', 'summary'],
    queryFn: async () =>
      (await apiRequest('/accreditation/summary')) as AccreditationResponse,
  });

  async function handleDownloadCsv() {
    try {
      const blob = (await apiRequest('/accreditation/summary?format=csv', {
        responseType: 'blob',
      })) as Blob;
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = 'naac-nba-faculty-master.csv';
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      toast.error('Could not export NAAC/NBA faculty master sheet.');
    }
  }

  const data = query.data?.data;

  return (
    <PageTransition>
      <PageHeader
        title="NAAC & NBA Accreditation"
        description="Criterion 2.4 faculty qualifications, NBA Criterion 5 cadre ratio (1:2:6), and Criterion 3.3 research outputs."
        action={
          <Button onClick={() => void handleDownloadCsv()}>
            <Download />
            Export master CSV
          </Button>
        }
      />

      {query.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
        </div>
      ) : query.isError || !data ? (
        <div
          role="alert"
          className="rounded-lg border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          Could not load NAAC/NBA accreditation metrics.
        </div>
      ) : data.overview.totalFaculty === 0 ? (
        <EmptyState
          title="No active teaching faculty records"
          description="Add active teaching faculty and qualifications to populate accreditation metrics."
        />
      ) : (
        <div className="flex flex-col gap-8">
          <section
            aria-label="Accreditation overview"
            className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4"
          >
            <MetricCard
              label="PhD faculty (NAAC 2.4.2)"
              value={`${data.overview.phdCount} / ${data.overview.totalFaculty}`}
              detail={`${data.overview.phdPercentage}% doctorate ratio`}
            />
            <MetricCard
              label="NBA cadre ratio (1:2:6)"
              value={`${data.cadreRatio.professors}:${data.cadreRatio.associateProfessors}:${data.cadreRatio.assistantProfessors}`}
              detail={
                data.cadreRatio.compliant
                  ? 'Meets Professor / Associate norms'
                  : `Target: ${data.cadreRatio.requiredProfessors} Prof, ${data.cadreRatio.requiredAssociates} Assoc`
              }
            />
            <MetricCard
              label="Research & patents (NAAC 3.3)"
              value={data.research.total}
              detail={`${data.research.journal} journals · ${data.research.conference} conf · ${data.research.patent} patents`}
            />
            <MetricCard
              label="Avg institutional service"
              value={`${data.overview.avgExperienceYears} yrs`}
              detail={`Across ${data.departments.length} departments`}
            />
          </section>

          <section className="flex flex-col gap-3">
            <SectionHeader
              title="Department breakdown"
              description="Cadre distribution and research output by department."
              action={
                <StatusBadge
                  status={data.cadreRatio.compliant ? 'Approved' : 'Near Limit'}
                  label={
                    data.cadreRatio.compliant
                      ? 'NBA 1:2:6 norms met'
                      : 'Cadre gap present'
                  }
                />
              }
            />
            <Card className="overflow-hidden py-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-medium">Department</th>
                      <th className="px-4 py-3 text-right font-medium">
                        Faculty
                      </th>
                      <th className="px-4 py-3 text-right font-medium">PhD</th>
                      <th className="px-4 py-3 text-right font-medium">
                        Prof / Assoc / Asst
                      </th>
                      <th className="px-4 py-3 text-right font-medium">
                        Publications
                      </th>
                      <th className="px-4 py-3 text-right font-medium">
                        Patents
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y tabular-nums">
                    {data.departments.map((dept) => (
                      <tr key={dept.departmentId} className="hover:bg-muted/30">
                        <td className="px-4 py-3 font-medium">
                          {dept.name}{' '}
                          <span className="font-mono text-xs text-muted-foreground">
                            {dept.code}
                          </span>
                        </td>
                        <td className="px-4 py-3 text-right">
                          {dept.totalFaculty}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {dept.phdCount}
                        </td>
                        <td className="px-4 py-3 text-right font-mono text-xs">
                          {dept.professors} / {dept.associateProfessors} /{' '}
                          {dept.assistantProfessors}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {dept.publications}
                        </td>
                        <td className="px-4 py-3 text-right">{dept.patents}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </section>

          <section className="flex flex-col gap-3">
            <SectionHeader
              title={`Faculty master roster (${data.faculty.length})`}
              description="Active teaching staff included in the NAAC/NBA CSV export."
            />
            <Card className="overflow-hidden py-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                    <tr>
                      <th className="px-4 py-3 font-medium">Code</th>
                      <th className="px-4 py-3 font-medium">Faculty</th>
                      <th className="px-4 py-3 font-medium">Dept</th>
                      <th className="px-4 py-3 font-medium">Designation</th>
                      <th className="px-4 py-3 font-medium">Qualification</th>
                      <th className="px-4 py-3 text-right font-medium">
                        Service
                      </th>
                      <th className="px-4 py-3 text-right font-medium">
                        Outputs
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y tabular-nums">
                    {data.faculty.map((row) => (
                      <tr key={row.employeeId} className="hover:bg-muted/30">
                        <td className="px-4 py-3 font-mono text-xs text-muted-foreground">
                          {row.employeeCode}
                        </td>
                        <td className="px-4 py-3 font-medium">{row.name}</td>
                        <td className="px-4 py-3">{row.departmentCode}</td>
                        <td className="px-4 py-3 text-muted-foreground">
                          {row.designation}
                        </td>
                        <td className="px-4 py-3">
                          <span>{row.highestQualification}</span>
                          {row.isPhd && (
                            <Badge
                              variant="outline"
                              className="ml-2 text-[11px]"
                            >
                              PhD
                            </Badge>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          {row.serviceYears} yrs
                        </td>
                        <td className="px-4 py-3 text-right">
                          {row.totalPublications}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Card>
          </section>
        </div>
      )}
    </PageTransition>
  );
}
