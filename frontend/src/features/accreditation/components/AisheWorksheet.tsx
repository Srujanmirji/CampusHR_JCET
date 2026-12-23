import { useState } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Download, LoaderCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';
import { EmptyState } from '@/components/shared/EmptyState';
import { SectionHeader } from '@/components/shared/PageHeader';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { showDate } from '@/features/employees/utils/dates';
import { downloadCsv } from '@/lib/csv';
import { ApiError } from '@/services/api';
import { getAisheCsv, getAisheWorksheet } from '../api/aishe';

const messageOf = (error: unknown, fallback: string) =>
  error instanceof ApiError ? error.message : fallback;

function People({
  people,
}: {
  people: {
    employeeId: string;
    employeeCode: string;
    name: string;
    department?: string;
    missing?: string[];
  }[];
}) {
  return (
    <Card className="py-0">
      <ul className="divide-y text-sm">
        {people.map((person) => (
          <li
            key={person.employeeId}
            className="grid gap-x-6 gap-y-1 px-4 py-3 md:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] md:items-center"
          >
            <div className="min-w-0">
              <Link
                to={`/employees?employee=${person.employeeId}`}
                className="inline-flex min-h-11 items-center rounded-sm font-medium text-primary underline underline-offset-4 outline-none focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {person.name}
              </Link>
              <p className="text-muted-foreground">
                {[person.employeeCode, person.department]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
            </div>
            {person.missing && (
              <p>
                <span className="text-muted-foreground">Missing: </span>
                {person.missing.join(', ')}
              </p>
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** For HR: who is still missing details for the AISHE return, and the file. */
export function AisheWorksheet() {
  const [asOf, setAsOf] = useState<string>();
  // What is typed in the date box, until it is submitted.
  const [draft, setDraft] = useState<string>();
  const worksheet = useQuery({
    queryKey: ['aishe', asOf],
    queryFn: () => getAisheWorksheet(asOf),
  });
  const data = worksheet.data;
  const download = useMutation({
    mutationFn: async (date: string) =>
      downloadCsv(await getAisheCsv(date), `aishe-teachers-${date}.csv`),
    onError: (error) =>
      toast.error(messageOf(error, 'Could not download the worksheet.')),
  });
  const incomplete = data?.teachers.filter(({ missing }) => missing.length > 0);

  return (
    <div className="flex flex-col gap-8">
      <form
        className="flex flex-wrap items-end gap-3"
        onSubmit={(event) => {
          event.preventDefault();
          setAsOf(draft || undefined);
          setDraft(undefined);
        }}
      >
        <div className="flex flex-col gap-1.5">
          <Label htmlFor="aishe-date">Staff as on</Label>
          <Input
            id="aishe-date"
            type="date"
            className="w-44"
            value={draft ?? asOf ?? data?.asOf ?? ''}
            onChange={(event) => setDraft(event.target.value)}
          />
        </div>
        <Button type="submit" variant="outline">
          Show
        </Button>
      </form>

      {worksheet.isPending ? (
        <div role="status" aria-label="Loading the AISHE worksheet">
          <Skeleton className="h-48 rounded-xl" />
        </div>
      ) : worksheet.isError || !data || !incomplete ? (
        <div
          role="alert"
          className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-destructive"
        >
          {messageOf(worksheet.error, 'Could not load the AISHE worksheet.')}
          <Button variant="outline" onClick={() => void worksheet.refetch()}>
            Try again
          </Button>
        </div>
      ) : (
        <>
          <section className="flex flex-col gap-3">
            <SectionHeader
              title={`${data.teachers.length - incomplete.length} of ${data.teachers.length} teachers complete`}
              description={`Staff as on ${showDate(data.asOf)}, with those who left in the 12 months before.`}
              action={
                <Button
                  aria-describedby="aishe-notice"
                  disabled={download.isPending || data.teachers.length === 0}
                  onClick={() => download.mutate(data.asOf)}
                >
                  {download.isPending ? (
                    <LoaderCircle className="animate-spin" />
                  ) : (
                    <Download />
                  )}
                  Download worksheet
                </Button>
              }
            />
            <p id="aishe-notice" className="max-w-prose text-sm">
              The file holds private details, and each download is recorded. You
              can download it with gaps.
            </p>
            <ul className="max-w-prose list-disc space-y-1 pl-5 text-sm text-muted-foreground">
              <li>Faculty and PAN are blank. Copy PAN from the paper file.</li>
              <li>
                Country is India for everyone. Change it for anyone from abroad.
              </li>
              <li>
                Check the columns and wording against the AISHE portal before
                you submit.
              </li>
            </ul>
          </section>

          {data.leavingDateUnknown.length > 0 && (
            <section className="flex flex-col gap-3">
              <SectionHeader
                title={`Archived, leaving date unknown (${data.leavingDateUnknown.length})`}
                description="Not in the file. Open each profile and add the leaving date under Service history."
              />
              <People people={data.leavingDateUnknown} />
            </section>
          )}

          {data.teachers.length === 0 ? (
            <EmptyState
              title="No teachers on this date"
              description="Choose a later date, or check the joining dates of your teaching staff."
            />
          ) : incomplete.length === 0 ? (
            <p className="text-sm">
              Every teacher in the file has all their details.
            </p>
          ) : (
            <section className="flex flex-col gap-3">
              <SectionHeader
                title={`Details to fill in (${incomplete.length})`}
                description="Open a profile to fill in one person. For many at once, use Bulk Import CSV on the Employees page. For someone who has left, add a missing mobile number or highest qualification in the file."
              />
              <People people={incomplete} />
            </section>
          )}
        </>
      )}
    </div>
  );
}
