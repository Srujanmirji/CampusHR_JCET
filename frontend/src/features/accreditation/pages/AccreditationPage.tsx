import { useQuery } from '@tanstack/react-query';
import { Award, BookOpen, CheckCircle2, Download, GraduationCap, TriangleAlert } from 'lucide-react';
import { toast } from 'sonner';
import { EmptyState } from '@/components/shared/EmptyState';
import { PageHeader } from '@/components/shared/PageHeader';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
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
    <div className="flex flex-col gap-6">
      <PageHeader
        title="NAAC & NBA Accreditation Reports"
        description="Live Criterion 2.4 faculty strength, NBA Criterion 5 cadre ratio (1:2:6), and Criterion 3.3/3.4 research outputs."
        action={
          <Button onClick={() => void handleDownloadCsv()}>
            <Download className="size-4" />
            Export Faculty Master CSV
          </Button>
        }
      />

      {query.isLoading ? (
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
          <Skeleton className="h-28 rounded-xl" />
        </div>
      ) : query.isError || !data ? (
        <div
          role="alert"
          className="rounded-xl border border-destructive/30 bg-destructive/10 p-4 text-sm text-destructive"
        >
          Could not load NAAC/NBA accreditation metrics.
        </div>
      ) : data.overview.totalFaculty === 0 ? (
        <EmptyState
          title="No active teaching faculty records"
          description="Add active teaching faculty and academic qualifications to populate NAAC/NBA reports."
        />
      ) : (
        <>
          {/* KPI Cards */}
          <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <GraduationCap className="size-4 text-primary" />
                PhD Faculty (NAAC 2.4.2)
              </div>
              <div className="mt-2 text-2xl font-semibold">
                {data.overview.phdCount} / {data.overview.totalFaculty}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {data.overview.phdPercentage}% doctorate ratio
              </p>
            </div>

            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <Award className="size-4 text-primary" />
                NBA Cadre Ratio (1:2:6)
              </div>
              <div className="mt-2 text-2xl font-semibold">
                {data.cadreRatio.professors} :{' '}
                {data.cadreRatio.associateProfessors} :{' '}
                {data.cadreRatio.assistantProfessors}
              </div>
              <div className="mt-1">
                {data.cadreRatio.compliant ? (
                  <Badge
                    variant="secondary"
                    className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300"
                  >
                    <CheckCircle2 className="mr-1 size-3" />
                    Norms met
                  </Badge>
                ) : (
                  <Badge
                    variant="secondary"
                    className="bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                  >
                    <TriangleAlert className="mr-1 size-3" />
                    Need {data.cadreRatio.requiredProfessors} Prof /{' '}
                    {data.cadreRatio.requiredAssociates} Assoc
                  </Badge>
                )}
              </div>
            </div>

            <div className="rounded-xl border bg-card p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
                <BookOpen className="size-4 text-primary" />
                Research & Patents (NAAC 3.3)
              </div>
              <div className="mt-2 text-2xl font-semibold">
                {data.research.total}
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                {data.research.journal} Journals · {data.research.conference}{' '}
                Conf · {data.research.patent} Patents
              </p>
            </div>

            <div className="rounded-xl border bg-card p-4">
              <div className="text-xs font-medium text-muted-foreground">
                Avg Institutional Experience
              </div>
              <div className="mt-2 text-2xl font-semibold">
                {data.overview.avgExperienceYears} yrs
              </div>
              <p className="mt-1 text-xs text-muted-foreground">
                Across {data.departments.length} active departments
              </p>
            </div>
          </div>

          {/* Department Breakdown */}
          <section className="rounded-xl border bg-card overflow-hidden">
            <div className="border-b px-4 py-3">
              <h3 className="text-sm font-semibold">
                Department-Wise Accreditation Summary
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Department</th>
                    <th className="px-4 py-2.5 font-medium">Faculty</th>
                    <th className="px-4 py-2.5 font-medium">PhD</th>
                    <th className="px-4 py-2.5 font-medium">
                      Prof / Assoc / Asst
                    </th>
                    <th className="px-4 py-2.5 font-medium">Publications</th>
                    <th className="px-4 py-2.5 font-medium">Patents</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.departments.map((dept) => (
                    <tr key={dept.departmentId} className="hover:bg-muted/20">
                      <td className="px-4 py-2.5 font-medium">
                        {dept.name}{' '}
                        <span className="text-xs text-muted-foreground">
                          ({dept.code})
                        </span>
                      </td>
                      <td className="px-4 py-2.5">{dept.totalFaculty}</td>
                      <td className="px-4 py-2.5">{dept.phdCount}</td>
                      <td className="px-4 py-2.5 font-mono text-xs">
                        {dept.professors} / {dept.associateProfessors} /{' '}
                        {dept.assistantProfessors}
                      </td>
                      <td className="px-4 py-2.5">{dept.publications}</td>
                      <td className="px-4 py-2.5">{dept.patents}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Faculty Master Roster Preview */}
          <section className="rounded-xl border bg-card overflow-hidden">
            <div className="border-b px-4 py-3">
              <h3 className="text-sm font-semibold">
                Faculty Master Roster ({data.faculty.length})
              </h3>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b bg-muted/40 text-xs text-muted-foreground">
                  <tr>
                    <th className="px-4 py-2.5 font-medium">Code</th>
                    <th className="px-4 py-2.5 font-medium">Faculty</th>
                    <th className="px-4 py-2.5 font-medium">Dept</th>
                    <th className="px-4 py-2.5 font-medium">Designation</th>
                    <th className="px-4 py-2.5 font-medium">Qualification</th>
                    <th className="px-4 py-2.5 font-medium">Service</th>
                    <th className="px-4 py-2.5 font-medium">Research</th>
                  </tr>
                </thead>
                <tbody className="divide-y">
                  {data.faculty.map((row) => (
                    <tr key={row.employeeId} className="hover:bg-muted/20">
                      <td className="px-4 py-2.5 font-mono text-xs">
                        {row.employeeCode}
                      </td>
                      <td className="px-4 py-2.5 font-medium">{row.name}</td>
                      <td className="px-4 py-2.5">{row.departmentCode}</td>
                      <td className="px-4 py-2.5">{row.designation}</td>
                      <td className="px-4 py-2.5">
                        {row.highestQualification}{' '}
                        {row.isPhd && (
                          <Badge variant="secondary" className="ml-1 text-[10px]">
                            PhD
                          </Badge>
                        )}
                      </td>
                      <td className="px-4 py-2.5">{row.serviceYears} yrs</td>
                      <td className="px-4 py-2.5">{row.totalPublications}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
