import { useState } from 'react';
import { Text, View } from 'react-native';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useAuth } from '../../lib/auth-context';
import { confirmAction } from '../../lib/dialogs';
import {
  addPublication,
  addQualification,
  canManageAcademicRecords,
  getAcademicRecords,
  publicationTypes,
  removeAcademicRecord,
  type PublicationType,
} from '../../lib/academic-records-api';
import { Button } from '../ui/Button';
import { Input } from '../ui/Input';
import { SegmentedControl } from '../ui/SegmentedControl';
import { styles } from './ProfileDetails';

type Kind = 'qualifications' | 'publications';
const emptyQualification = {
  degree: '',
  specialization: '',
  institution: '',
  year: '',
};
const emptyPublication = {
  title: '',
  type: 'JOURNAL' as PublicationType,
  venue: '',
  year: '',
  url: '',
};
const typeOptions = Object.entries(publicationTypes).map(([value, label]) => ({
  value: value as PublicationType,
  label,
}));

/** Degrees and publications: list, add, remove. No approval step. */
export function AcademicRecords() {
  const { user, accessToken } = useAuth();
  const client = useQueryClient();
  const key = ['academic-records', user?.employeeId];
  const records = useQuery({
    queryKey: key,
    queryFn: () => getAcademicRecords(user, accessToken),
    retry: false,
  });
  const canEdit = canManageAcademicRecords(user);
  const [adding, setAdding] = useState<Kind | null>(null);
  const [degree, setDegree] = useState(emptyQualification);
  const [paper, setPaper] = useState(emptyPublication);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function run(task: () => Promise<void>) {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await task();
      await client.invalidateQueries({ queryKey: key });
    } catch (caught) {
      const issue = (caught as { issues?: { message: string }[] }).issues?.[0];
      setError(
        issue?.message ??
          (caught instanceof Error ? caught.message : 'Could not save.'),
      );
    } finally {
      setBusy(false);
    }
  }

  const save = () =>
    run(async () => {
      if (adding === 'qualifications') {
        await addQualification(user, accessToken, degree);
        setDegree(emptyQualification);
      } else {
        await addPublication(user, accessToken, paper);
        setPaper(emptyPublication);
      }
      setAdding(null);
    });

  const remove = async (kind: Kind, id: string, name: string) => {
    if (
      await confirmAction(
        'Remove record?',
        `“${name}” will be removed from your profile.`,
        'Remove',
      )
    )
      void run(() => removeAcademicRecord(user, accessToken, kind, id));
  };

  if (records.isPending)
    return <Text style={styles.text}>Loading degrees and publications…</Text>;
  if (records.isError)
    return (
      <View style={styles.section}>
        <Text accessibilityRole="alert" style={styles.error}>
          Degrees and publications could not be loaded.
        </Text>
        <Button variant="outline" onPress={() => void records.refetch()}>
          Retry
        </Button>
      </View>
    );

  const { qualifications, publications } = records.data;
  const group = (
    kind: Kind,
    title: string,
    rows: { id: string; name: string; detail: string }[],
    emptyText: string,
  ) => (
    <View style={styles.section}>
      <Text accessibilityRole="header" style={styles.groupLabel}>
        {title}
      </Text>
      <View style={styles.recordGroup}>
        {rows.length === 0 ? (
          <View style={styles.recordRow}>
            <Text style={styles.text}>{emptyText}</Text>
          </View>
        ) : (
          rows.map((row, index) => (
            <View
              key={row.id}
              style={[
                styles.recordRow,
                index < rows.length - 1 && styles.divider,
              ]}
            >
              <Text selectable style={styles.body}>
                {row.name}
              </Text>
              <Text selectable style={styles.text}>
                {row.detail}
              </Text>
              {canEdit && (
                <Button
                  variant="text"
                  disabled={busy}
                  accessibilityLabel={`Remove ${row.name}`}
                  onPress={() => void remove(kind, row.id, row.name)}
                >
                  Remove
                </Button>
              )}
            </View>
          ))
        )}
      </View>
      {canEdit && adding !== kind && (
        <Button
          variant="outline"
          disabled={busy || adding !== null}
          onPress={() => {
            setError('');
            setAdding(kind);
          }}
        >
          {kind === 'qualifications' ? 'Add degree' : 'Add publication'}
        </Button>
      )}
      {adding === kind && form}
    </View>
  );

  const form = (
    <View style={styles.section}>
      {adding === 'qualifications' ? (
        <>
          <Input
            label="Degree"
            placeholder="e.g. M.Tech"
            value={degree.degree}
            onChangeText={(degreeName) =>
              setDegree({ ...degree, degree: degreeName })
            }
            autoCapitalize="words"
            disabled={busy}
          />
          <Input
            label="Specialization (optional)"
            value={degree.specialization}
            onChangeText={(specialization) =>
              setDegree({ ...degree, specialization })
            }
            autoCapitalize="words"
            disabled={busy}
          />
          <Input
            label="University or institution"
            value={degree.institution}
            onChangeText={(institution) =>
              setDegree({ ...degree, institution })
            }
            autoCapitalize="words"
            disabled={busy}
          />
          <Input
            label="Year completed"
            value={degree.year}
            onChangeText={(year) => setDegree({ ...degree, year })}
            keyboardType="number-pad"
            maxLength={4}
            disabled={busy}
          />
        </>
      ) : (
        <>
          <Input
            label="Title"
            value={paper.title}
            onChangeText={(title) => setPaper({ ...paper, title })}
            autoCapitalize="sentences"
            multiline
            disabled={busy}
          />
          <SegmentedControl
            label="Type"
            options={typeOptions}
            value={paper.type}
            onChange={(type) => setPaper({ ...paper, type })}
          />
          <Input
            label="Journal, conference or publisher"
            value={paper.venue}
            onChangeText={(venue) => setPaper({ ...paper, venue })}
            autoCapitalize="words"
            disabled={busy}
          />
          <Input
            label="Year"
            value={paper.year}
            onChangeText={(year) => setPaper({ ...paper, year })}
            keyboardType="number-pad"
            maxLength={4}
            disabled={busy}
          />
          <Input
            label="Link or DOI URL (optional)"
            placeholder="https://"
            value={paper.url}
            onChangeText={(url) => setPaper({ ...paper, url })}
            keyboardType="url"
            disabled={busy}
          />
        </>
      )}
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      <Button onPress={() => void save()} loading={busy}>
        {busy ? 'Saving…' : 'Save'}
      </Button>
      <Button variant="text" disabled={busy} onPress={() => setAdding(null)}>
        Cancel
      </Button>
    </View>
  );

  return (
    <>
      {group(
        'qualifications',
        'Degrees',
        qualifications.map((q) => ({
          id: q.id,
          name: q.specialization
            ? `${q.degree}, ${q.specialization}`
            : q.degree,
          detail: `${q.institution} · ${q.year}`,
        })),
        'No degrees added yet.',
      )}
      {group(
        'publications',
        'Publications',
        publications.map((p) => ({
          id: p.id,
          name: p.title,
          detail: `${publicationTypes[p.type]} · ${p.venue} · ${p.year}${p.url ? `\n${p.url}` : ''}`,
        })),
        'No publications added yet.',
      )}
      {!!error && adding === null && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
    </>
  );
}
