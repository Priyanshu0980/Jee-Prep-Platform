import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { BarChart3, Edit3, ExternalLink, FileText, GitCompare, Plus, Sparkles, Trash2, Upload } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Badge, Card, EmptyState, StatCard } from '../../components/ui/Card';
import { useAuth } from '../../hooks/useAuth';
import { db } from '../../lib/offline/db';
import { mutateLocalAndEnqueue } from '../../lib/offline/syncEngine';
import { computeTestAnalytics } from '../../lib/analytics/calculations';
import { supabase } from '../../lib/supabase/client';
import { trackProductEvent } from '../../services/analyticsTracker';
import type {
  ChapterResultEntry,
  ExamType,
  MockTest,
  QuestionTypeResultEntry,
  Subject,
  SubjectResultEntry,
  TestPaper,
  TestScope,
  TestSource,
} from '../../types/domain';

const SUBJECTS: Subject[] = ['Physics', 'Chemistry', 'Mathematics'];
const SOURCES: TestSource[] = ['Quizrr', 'Offline Coaching', 'Other Test Series', 'Custom'];
const SCOPES: TestScope[] = ['Full Syllabus', 'Part Test', 'Chapter Test'];

type PaperFormState = {
  max_marks: number;
  marks_obtained: string;
  duration_minutes: number;
  subject_results: Record<Subject, SubjectResultEntry>;
  chapter_results: ChapterResultEntry[];
  question_type_results: QuestionTypeResultEntry[];
};

function emptyPaperState(maxMarks = 180, duration = 180): PaperFormState {
  return {
    max_marks: maxMarks,
    marks_obtained: '',
    duration_minutes: duration,
    subject_results: {
      Physics: { correct: 0, incorrect: 0, unattempted: 0, marks: null, time_minutes: 0 },
      Chemistry: { correct: 0, incorrect: 0, unattempted: 0, marks: null, time_minutes: 0 },
      Mathematics: { correct: 0, incorrect: 0, unattempted: 0, marks: null, time_minutes: 0 },
    },
    chapter_results: [],
    question_type_results: [],
  };
}

export function TestsPage() {
  const { user } = useAuth();
  const [searchParams] = useSearchParams();

  const [examFilter, setExamFilter] = useState<'JEE Main' | 'JEE Advanced'>('JEE Main');
  const [sourceFilter, setSourceFilter] = useState<'All' | TestSource>('All');
  const [viewTab, setViewTab] = useState<'list' | 'compare'>('list');
  const [showForm, setShowForm] = useState(searchParams.get('new') === '1');
  const [showImport, setShowImport] = useState(false);
  const [importText, setImportText] = useState('');
  const [importFileName, setImportFileName] = useState('');
  const [importImageBase64, setImportImageBase64] = useState<string | null>(null);
  const [importImageMime, setImportImageMime] = useState<string | null>(null);
  const [importStatus, setImportStatus] = useState<string | null>(null);
  const [importDuplicateWarn, setImportDuplicateWarn] = useState<string | null>(null);
  const [entryMode, setEntryMode] = useState<'quick' | 'detailed'>('quick');
  const [editingTestId, setEditingTestId] = useState<string | null>(null);
  const [selectedTestId, setSelectedTestId] = useState<string | null>(null);
  const [compareA, setCompareA] = useState<string>('');
  const [compareB, setCompareB] = useState<string>('');

  // Form State
  const [name, setName] = useState('');
  const [source, setSource] = useState<TestSource>('Quizrr');
  const [examType, setExamType] = useState<ExamType>('JEE Main');
  const [testScope, setTestScope] = useState<TestScope>('Full Syllabus');
  const [testDate, setTestDate] = useState(new Date().toISOString().slice(0, 10));
  const [durationMinutes, setDurationMinutes] = useState(180);
  const [maxMarks, setMaxMarks] = useState(300);
  const [marksObtained, setMarksObtained] = useState('');
  const [isCombinedAdv, setIsCombinedAdv] = useState(true);
  const [posMark, setPosMark] = useState(4);
  const [negMark, setNegMark] = useState(1);
  const [schemeLabel, setSchemeLabel] = useState('Standard +4/-1');
  const [userRank, setUserRank] = useState('');
  const [userPercentile, setUserPercentile] = useState('');
  const [observations, setObservations] = useState('');
  const [paper1, setPaper1] = useState<PaperFormState>(() => emptyPaperState(300, 180));
  const [paper2, setPaper2] = useState<PaperFormState>(() => emptyPaperState(180, 180));

  const tests = useLiveQuery(
    async () =>
      user
        ? db.tests.where('user_id').equals(user.id).and((t) => !t.deleted_at).toArray()
        : [],
    [user?.id],
  );
  const papers = useLiveQuery(
    async () =>
      user
        ? db.test_papers.where('user_id').equals(user.id).and((p) => !p.deleted_at).toArray()
        : [],
    [user?.id],
  );

  const enrichedTests = useMemo(() => {
    const pList = papers ?? [];
    return [...(tests ?? [])]
      .sort((a, b) => (a.test_date < b.test_date ? 1 : -1))
      .map((t) => ({
        test: t,
        papers: pList.filter((p) => p.test_id === t.id),
        analytics: computeTestAnalytics(t, pList),
      }));
  }, [papers, tests]);

  const filteredTests = useMemo(
    () =>
      enrichedTests.filter(
        (x) =>
          x.test.exam_type === examFilter &&
          (sourceFilter === 'All' || x.test.source === sourceFilter),
      ),
    [enrichedTests, examFilter, sourceFilter],
  );

  const scoredInView = useMemo(
    () => filteredTests.filter((x) => !x.test.is_draft && x.analytics.percentage !== null),
    [filteredTests],
  );

  const summaryStats = useMemo(() => {
    if (!scoredInView.length) return { count: 0, avgPct: null, bestPct: null, avgAcc: null };
    const pcts = scoredInView.map((x) => x.analytics.percentage!);
    const accs = scoredInView.map((x) => x.analytics.accuracyPct).filter((a): a is number => a !== null);
    return {
      count: scoredInView.length,
      avgPct: Math.round((pcts.reduce((a, b) => a + b, 0) / pcts.length) * 10) / 10,
      bestPct: Math.max(...pcts),
      avgAcc: accs.length ? Math.round((accs.reduce((a, b) => a + b, 0) / accs.length) * 10) / 10 : null,
    };
  }, [scoredInView]);

  const trendData = useMemo(() => {
    return [...scoredInView]
      .reverse()
      .map((x) => ({
        name: x.test.name,
        pct: x.analytics.percentage,
        accuracy: x.analytics.accuracyPct,
      }));
  }, [scoredInView]);

  const resetForm = () => {
    setEditingTestId(null);
    setName('');
    setSource('Quizrr');
    setExamType(examFilter);
    setTestScope('Full Syllabus');
    setTestDate(new Date().toISOString().slice(0, 10));
    setDurationMinutes(examFilter === 'JEE Advanced' ? 360 : 180);
    setMaxMarks(examFilter === 'JEE Advanced' ? 360 : 300);
    setMarksObtained('');
    setIsCombinedAdv(examFilter === 'JEE Advanced');
    setPosMark(examFilter === 'JEE Advanced' ? 3 : 4);
    setNegMark(1);
    setSchemeLabel(examFilter === 'JEE Advanced' ? 'Custom Adv Scheme' : 'Standard +4/-1');
    setUserRank('');
    setUserPercentile('');
    setObservations('');
    setPaper1(emptyPaperState(examFilter === 'JEE Advanced' ? 180 : 300, 180));
    setPaper2(emptyPaperState(180, 180));
  };

  const openEdit = (t: MockTest, pList: TestPaper[]) => {
    setEditingTestId(t.id);
    setName(t.name);
    setSource(t.source);
    setExamType(t.exam_type);
    setTestScope(t.test_scope);
    setTestDate(t.test_date);
    setDurationMinutes(t.duration_minutes);
    setMaxMarks(t.max_marks);
    setMarksObtained(t.marks_obtained !== null ? String(t.marks_obtained) : '');
    setIsCombinedAdv(t.is_combined_advanced);
    setPosMark(t.marking_scheme.correct);
    setNegMark(t.marking_scheme.incorrect);
    setSchemeLabel(t.marking_scheme.schemeLabel);
    setUserRank(t.user_rank !== null ? String(t.user_rank) : '');
    setUserPercentile(t.user_percentile !== null ? String(t.user_percentile) : '');
    setObservations(t.observations);

    const p1 = pList.find((p) => p.paper_number === 1);
    const p2 = pList.find((p) => p.paper_number === 2);
    if (p1) {
      setPaper1({
        max_marks: p1.max_marks,
        marks_obtained: p1.marks_obtained !== null ? String(p1.marks_obtained) : '',
        duration_minutes: p1.duration_minutes,
        subject_results: {
          Physics: p1.subject_results.Physics ?? { correct: 0, incorrect: 0, unattempted: 0, marks: null, time_minutes: 0 },
          Chemistry: p1.subject_results.Chemistry ?? { correct: 0, incorrect: 0, unattempted: 0, marks: null, time_minutes: 0 },
          Mathematics: p1.subject_results.Mathematics ?? { correct: 0, incorrect: 0, unattempted: 0, marks: null, time_minutes: 0 },
        },
        chapter_results: p1.chapter_results ?? [],
        question_type_results: p1.question_type_results ?? [],
      });
      setEntryMode('detailed');
    } else {
      setPaper1(emptyPaperState(t.max_marks, t.duration_minutes));
    }

    if (p2) {
      setPaper2({
        max_marks: p2.max_marks,
        marks_obtained: p2.marks_obtained !== null ? String(p2.marks_obtained) : '',
        duration_minutes: p2.duration_minutes,
        subject_results: {
          Physics: p2.subject_results.Physics ?? { correct: 0, incorrect: 0, unattempted: 0, marks: null, time_minutes: 0 },
          Chemistry: p2.subject_results.Chemistry ?? { correct: 0, incorrect: 0, unattempted: 0, marks: null, time_minutes: 0 },
          Mathematics: p2.subject_results.Mathematics ?? { correct: 0, incorrect: 0, unattempted: 0, marks: null, time_minutes: 0 },
        },
        chapter_results: p2.chapter_results ?? [],
        question_type_results: p2.question_type_results ?? [],
      });
    } else {
      setPaper2(emptyPaperState(180, 180));
    }
    setShowForm(true);
  };

  const computePaperTotal = (p: PaperFormState): number | null => {
    if (p.marks_obtained.trim() !== '') return Number(p.marks_obtained);
    let any = false;
    let total = 0;
    for (const s of SUBJECTS) {
      const r = p.subject_results[s];
      if (r.marks !== null) {
        total += r.marks;
        any = true;
      } else if (r.correct > 0 || r.incorrect > 0) {
        total += r.correct * posMark - r.incorrect * negMark;
        any = true;
      }
    }
    return any ? total : null;
  };

  const handleSaveTest = async (saveAsDraft: boolean) => {
    if (!user || !name.trim()) return;
    const id = editingTestId || crypto.randomUUID();
    const now = new Date().toISOString();

    let totalMax = maxMarks;
    let totalObtained = marksObtained.trim() === '' ? null : Number(marksObtained);

    if (entryMode === 'detailed') {
      const p1Score = computePaperTotal(paper1);
      const p2Score = examType === 'JEE Advanced' && isCombinedAdv ? computePaperTotal(paper2) : null;
      totalMax =
        examType === 'JEE Advanced' && isCombinedAdv
          ? paper1.max_marks + paper2.max_marks
          : paper1.max_marks;
      if (p1Score !== null || p2Score !== null) {
        totalObtained = (p1Score ?? 0) + (p2Score ?? 0);
      }

      const existingPapers = (papers ?? []).filter((p) => p.test_id === id);
      const p1Id = existingPapers.find((p) => p.paper_number === 1)?.id || crypto.randomUUID();
      const paper1Row: TestPaper = {
        id: p1Id,
        user_id: user.id,
        test_id: id,
        paper_number: 1,
        max_marks: paper1.max_marks,
        marks_obtained: p1Score,
        duration_minutes: paper1.duration_minutes,
        subject_results: paper1.subject_results,
        chapter_results: paper1.chapter_results,
        question_type_results: paper1.question_type_results,
        version: 1,
        updated_at: now,
        deleted_at: null,
      };
      await mutateLocalAndEnqueue(user.id, 'test_papers', p1Id, 'upsert', paper1Row as unknown as Record<string, unknown>);

      if (examType === 'JEE Advanced' && isCombinedAdv) {
        const p2Id = existingPapers.find((p) => p.paper_number === 2)?.id || crypto.randomUUID();
        const paper2Row: TestPaper = {
          id: p2Id,
          user_id: user.id,
          test_id: id,
          paper_number: 2,
          max_marks: paper2.max_marks,
          marks_obtained: p2Score,
          duration_minutes: paper2.duration_minutes,
          subject_results: paper2.subject_results,
          chapter_results: paper2.chapter_results,
          question_type_results: paper2.question_type_results,
          version: 1,
          updated_at: now,
          deleted_at: null,
        };
        await mutateLocalAndEnqueue(user.id, 'test_papers', p2Id, 'upsert', paper2Row as unknown as Record<string, unknown>);
      }
    }

    const row: MockTest = {
      id,
      user_id: user.id,
      name: name.trim(),
      source,
      exam_type: examType,
      test_scope: testScope,
      test_date: testDate,
      duration_minutes: durationMinutes,
      max_marks: totalMax,
      marks_obtained: totalObtained,
      is_draft: saveAsDraft,
      is_combined_advanced: examType === 'JEE Advanced' && isCombinedAdv,
      marking_scheme: { correct: posMark, incorrect: negMark, partial: 0, schemeLabel },
      user_rank: userRank.trim() === '' ? null : Number(userRank),
      user_percentile: userPercentile.trim() === '' ? null : Number(userPercentile),
      observations: observations.trim(),
      version: 1,
      updated_at: now,
      deleted_at: null,
    };

    await mutateLocalAndEnqueue(user.id, 'tests', id, 'upsert', row as unknown as Record<string, unknown>);
    trackProductEvent('test_created', { exam_type: examType });
    setShowForm(false);
    resetForm();
  };

  const handleImportFileSelect = async (file: File | undefined) => {
    if (!file || !user) return;
    setImportFileName(file.name);
    setImportStatus(null);
    setImportDuplicateWarn(null);

    if (file.type.startsWith('image/')) {
      const reader = new FileReader();
      reader.onload = () => {
        const res = String(reader.result || '');
        const [, b64] = res.split(',');
        if (b64) {
          setImportImageBase64(b64);
          setImportImageMime(file.type);
          setImportStatus(`Loaded screenshot (${file.name}). Click Extract Preview to run Myno AI extraction.`);
        }
      };
      reader.readAsDataURL(file);
    } else {
      const text = await file.text();
      setImportText(text.slice(0, 12000));
      setImportImageBase64(null);
      setImportStatus(`Loaded ${file.name}. Click Extract Preview to parse scores & detect duplicates.`);
    }

    // Upload private original attachment if online & Supabase connected
    if (supabase && navigator.onLine) {
      const path = `${user.id}/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`;
      const up = await supabase.storage.from('test-reports').upload(path, file, { upsert: false });
      if (!up.error) {
        await supabase.from('test_attachments').insert({
          user_id: user.id,
          file_name: file.name,
          mime_type: file.type || 'application/octet-stream',
          file_size_bytes: file.size,
          storage_path: path,
          extraction_status: 'extracted',
        });
      }
    }
  };

  const handleExtractImportPreview = async () => {
    setImportStatus(null);
    setImportDuplicateWarn(null);

    // Deterministic CSV / text extraction fallback + Myno AI extraction when online & key configured
    if (supabase && navigator.onLine && (importImageBase64 || importText.trim())) {
      try {
        const { data } = await supabase.auth.getSession();
        const token = data.session?.access_token;
        const base = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.trim().replace(/\/$/, '');
        if (token && base) {
          const res = await fetch(`${base}/functions/v1/ai-chat`, {
            method: 'POST',
            headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: 'test_import_extract',
              messages: [{ role: 'user', text: importText.trim() || `Extract test metrics from attached screenshot ${importFileName}` }],
              contextSummary: `Known user tests count: ${tests?.length ?? 0}`,
              allowedSections: ['tests'],
              imageBase64: importImageBase64,
              imageMimeType: importImageMime,
              stream: false,
            }),
          });
          const payload = await res.json().catch(() => ({}));
          if (res.ok && payload.text) {
            const parsed = JSON.parse(String(payload.text).replace(/^```json\s*/i, '').replace(/```$/i, '').trim());
            if (parsed.name) setName(String(parsed.name));
            if (parsed.source) setSource(parsed.source);
            if (parsed.exam_type === 'JEE Main' || parsed.exam_type === 'JEE Advanced') setExamType(parsed.exam_type);
            if (parsed.test_date) setTestDate(String(parsed.test_date));
            if (parsed.max_marks) setMaxMarks(Number(parsed.max_marks));
            if (parsed.marks_obtained !== null && parsed.marks_obtained !== undefined) setMarksObtained(String(parsed.marks_obtained));
            if (parsed.user_percentile !== null && parsed.user_percentile !== undefined) setUserPercentile(String(parsed.user_percentile));
            if (parsed.user_rank !== null && parsed.user_rank !== undefined) setUserRank(String(parsed.user_rank));
            const dup = (tests ?? []).find(
              (t) => t.name.toLowerCase() === String(parsed.name || '').toLowerCase() || (parsed.test_date && t.test_date === parsed.test_date && Math.abs((t.marks_obtained ?? -999) - Number(parsed.marks_obtained ?? 999)) < 1),
            );
            if (dup) {
              setImportDuplicateWarn(`Possible duplicate detected: "${dup.name}" on ${dup.test_date}. Review before confirming.`);
            }
            setShowImport(false);
            setShowForm(true);
            return;
          }
        }
      } catch {
        // Fallback to local regex / CSV extraction below
      }
    }

    // Local deterministic extraction from pasted text / CSV lines
    const scoreMatch = importText.match(/(\d+(?:\.\d+)?)\s*\/\s*(\d+(?:\.\d+)?)/);
    if (scoreMatch) {
      setMarksObtained(scoreMatch[1]);
      setMaxMarks(Number(scoreMatch[2]));
    }
    const percMatch = importText.match(/(\d{1,3}(?:\.\d+)?)\s*(?:%ile|percentile)/i);
    if (percMatch) setUserPercentile(percMatch[1]);
    if (importFileName) setName(importFileName.replace(/\.[^.]+$/, ''));

    const dup = (tests ?? []).find((t) => t.test_date === testDate);
    if (dup) {
      setImportDuplicateWarn(`Note: You already have "${dup.name}" recorded on ${testDate}. Confirm whether this is a separate test.`);
    }
    setShowImport(false);
    setShowForm(true);
  };

  const selectedEntry = enrichedTests.find((x) => x.test.id === selectedTestId) ?? null;

  const cmpAEntry = enrichedTests.find((x) => x.test.id === compareA) ?? scoredInView[1] ?? null;
  const cmpBEntry = enrichedTests.find((x) => x.test.id === compareB) ?? scoredInView[0] ?? null;

  const renderPaperEditor = (label: string, state: PaperFormState, setState: (s: PaperFormState) => void) => (
    <div className="space-y-3 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h4 className="text-sm font-bold text-[var(--accent)]">{label}</h4>
        <div className="flex items-center gap-2 text-xs">
          <label className="flex items-center gap-1">
            <span>Max:</span>
            <input
              type="number"
              min={1}
              value={state.max_marks}
              onChange={(e) => setState({ ...state, max_marks: Number(e.target.value) })}
              className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1"
            />
          </label>
          <label className="flex items-center gap-1">
            <span>Direct Score:</span>
            <input
              type="number"
              value={state.marks_obtained}
              placeholder="auto"
              onChange={(e) => setState({ ...state, marks_obtained: e.target.value })}
              className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1"
            />
          </label>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-[var(--border-subtle)] text-left text-[var(--text-muted)]">
              <th className="py-2 pr-2">Subject</th>
              <th className="py-2 px-1">Correct</th>
              <th className="py-2 px-1">Wrong</th>
              <th className="py-2 px-1">Unattempted</th>
              <th className="py-2 px-1">Time (m)</th>
              <th className="py-2 pl-1">Marks</th>
            </tr>
          </thead>
          <tbody>
            {SUBJECTS.map((sub) => {
              const row = state.subject_results[sub];
              const updateSub = (patch: Partial<SubjectResultEntry>) =>
                setState({
                  ...state,
                  subject_results: {
                    ...state.subject_results,
                    [sub]: { ...row, ...patch },
                  },
                });
              return (
                <tr key={sub} className="border-b border-[var(--border-subtle)] last:border-0">
                  <td className="py-2 pr-2 font-medium">{sub}</td>
                  <td className="py-2 px-1">
                    <input
                      type="number"
                      min={0}
                      value={row.correct}
                      onChange={(e) => updateSub({ correct: Math.max(0, Number(e.target.value)) })}
                      className="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1"
                    />
                  </td>
                  <td className="py-2 px-1">
                    <input
                      type="number"
                      min={0}
                      value={row.incorrect}
                      onChange={(e) => updateSub({ incorrect: Math.max(0, Number(e.target.value)) })}
                      className="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1"
                    />
                  </td>
                  <td className="py-2 px-1">
                    <input
                      type="number"
                      min={0}
                      value={row.unattempted}
                      onChange={(e) => updateSub({ unattempted: Math.max(0, Number(e.target.value)) })}
                      className="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1"
                    />
                  </td>
                  <td className="py-2 px-1">
                    <input
                      type="number"
                      min={0}
                      value={row.time_minutes}
                      onChange={(e) => updateSub({ time_minutes: Math.max(0, Number(e.target.value)) })}
                      className="w-16 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1"
                    />
                  </td>
                  <td className="py-2 pl-1">
                    <input
                      type="number"
                      value={row.marks ?? ''}
                      placeholder={String(row.correct * posMark - row.incorrect * negMark)}
                      onChange={(e) => updateSub({ marks: e.target.value === '' ? null : Number(e.target.value) })}
                      className="w-20 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-card)] px-2 py-1"
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold">Mock Tests &amp; Analytics</h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Manual test entry for Quizrr, offline coaching &amp; custom tests. Main and Advanced schemes are analyzed separately.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <a
            href="https://app.quizrr.in/v2/home"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => trackProductEvent('quizrr_shortcut_clicked')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-cyan)] hover:border-[var(--accent-electric)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Open Quizrr
          </a>
          <button
            type="button"
            onClick={() => setShowImport((v) => !v)}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-medium hover:border-[var(--border-strong)]"
          >
            <Upload className="h-3.5 w-3.5" />
            Import Report
          </button>
          <button
            type="button"
            onClick={() => setViewTab(viewTab === 'list' ? 'compare' : 'list')}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3.5 py-2 text-xs font-medium"
          >
            <GitCompare className="h-4 w-4" />
            {viewTab === 'list' ? 'Compare Tests' : 'Back to Tests'}
          </button>
          <button
            type="button"
            onClick={() => {
              resetForm();
              setShowForm(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
          >
            <Plus className="h-4 w-4" />
            Enter Mock Test
          </button>
        </div>
      </div>

      {/* Import Test Report Workflow (Upload -> Extract -> Duplicate Check -> Preview -> Confirm) */}
      {showImport && (
        <Card className="border-[var(--accent-electric)]/30 bg-[var(--bg-card)]">
          <div className="flex items-center justify-between gap-2">
            <h2 className="inline-flex items-center gap-2 font-display text-base font-bold">
              <Sparkles className="h-4 w-4 text-[var(--accent-cyan)]" />
              Import Mock Test Report (Screenshot / PDF / CSV / Excel Text)
            </h2>
            <button type="button" onClick={() => setShowImport(false)} className="text-xs text-[var(--text-muted)]">
              Close
            </button>
          </div>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Workflow: 1. Upload or paste score summary → 2. Extract structured fields → 3. Duplicate check → 4. Edit preview &amp; confirm before saving.
          </p>
          <div className="mt-3 space-y-3">
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,.pdf,.csv,.txt,.xlsx"
              onChange={(e) => void handleImportFileSelect(e.target.files?.[0])}
              className="block w-full text-xs text-[var(--text-secondary)]"
            />
            <textarea
              rows={3}
              value={importText}
              onChange={(e) => setImportText(e.target.value)}
              placeholder="Or paste raw test summary / CSV rows (e.g. Quizrr QFT-12, 218/300, 99.1 percentile)..."
              className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-3 text-xs"
            />
            {importStatus && <p className="text-xs text-[var(--accent-cyan)]">{importStatus}</p>}
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => void handleExtractImportPreview()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Extract Editable Preview
              </button>
            </div>
          </div>
        </Card>
      )}

      {importDuplicateWarn && (
        <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-2.5 text-xs text-amber-200">
          {importDuplicateWarn}
        </div>
      )}

      {/* Exam Switcher & Source Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] p-1">
          {(['JEE Main', 'JEE Advanced'] as const).map((ex) => (
            <button
              key={ex}
              type="button"
              onClick={() => setExamFilter(ex)}
              className={`rounded-lg px-4 py-1.5 text-xs font-semibold transition ${
                examFilter === ex ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
              }`}
            >
              {ex}
            </button>
          ))}
        </div>

        <select
          aria-label="Filter by test source"
          value={sourceFilter}
          onChange={(e) => setSourceFilter(e.target.value as 'All' | TestSource)}
          className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-card)] px-3 py-2 text-xs"
        >
          <option value="All">All sources</option>
          {SOURCES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {/* KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label={`${examFilter} Taken`} value={summaryStats.count} />
        <StatCard
          label="Average Score %"
          value={summaryStats.avgPct !== null ? `${summaryStats.avgPct}%` : '—'}
          tone="accent"
        />
        <StatCard
          label="Best Score %"
          value={summaryStats.bestPct !== null ? `${summaryStats.bestPct}%` : '—'}
          tone="ok"
        />
        <StatCard
          label="Average Accuracy"
          value={summaryStats.avgAcc !== null ? `${summaryStats.avgAcc}%` : '—'}
        />
      </div>

      {viewTab === 'compare' ? (
        <Card>
          <h2 className="text-base font-semibold">Side-by-Side Test Comparison</h2>
          <p className="mt-1 text-xs text-[var(--text-secondary)]">
            Compare any two tests within compatible contexts. Normalized % helps compare across varying max marks.
          </p>
          {scoredInView.length < 2 ? (
            <div className="mt-4">
              <EmptyState
                icon={<BarChart3 className="h-5 w-5" />}
                title="Need at least 2 scored tests"
                description={`Log two ${examFilter} test results to unlock comparison charts.`}
              />
            </div>
          ) : (
            <div className="mt-4 space-y-5">
              <div className="grid gap-3 sm:grid-cols-2">
                <select
                  value={cmpAEntry?.test.id || ''}
                  onChange={(e) => setCompareA(e.target.value)}
                  aria-label="Test A"
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                >
                  {scoredInView.map((x) => (
                    <option key={x.test.id} value={x.test.id}>
                      {x.test.name} ({x.test.test_date}) · {x.analytics.percentage}%
                    </option>
                  ))}
                </select>
                <select
                  value={cmpBEntry?.test.id || ''}
                  onChange={(e) => setCompareB(e.target.value)}
                  aria-label="Test B"
                  className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                >
                  {scoredInView.map((x) => (
                    <option key={x.test.id} value={x.test.id}>
                      {x.test.name} ({x.test.test_date}) · {x.analytics.percentage}%
                    </option>
                  ))}
                </select>
              </div>

              {cmpAEntry && cmpBEntry && (
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
                    <div className="text-xs text-[var(--text-muted)]">Score % Delta (B vs A)</div>
                    <div className="mt-1 font-mono-num text-2xl font-bold">
                      {((cmpBEntry.analytics.percentage ?? 0) - (cmpAEntry.analytics.percentage ?? 0)).toFixed(1)}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
                    <div className="text-xs text-[var(--text-muted)]">Test A</div>
                    <div className="mt-1 text-sm font-semibold">{cmpAEntry.test.name}</div>
                    <div className="font-mono-num text-xs text-[var(--text-secondary)]">
                      {cmpAEntry.analytics.totalMarksObtained}/{cmpAEntry.analytics.totalMaxMarks} · Acc{' '}
                      {cmpAEntry.analytics.accuracyPct ?? '—'}%
                    </div>
                  </div>
                  <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-4">
                    <div className="text-xs text-[var(--text-muted)]">Test B</div>
                    <div className="mt-1 text-sm font-semibold">{cmpBEntry.test.name}</div>
                    <div className="font-mono-num text-xs text-[var(--text-secondary)]">
                      {cmpBEntry.analytics.totalMarksObtained}/{cmpBEntry.analytics.totalMaxMarks} · Acc{' '}
                      {cmpBEntry.analytics.accuracyPct ?? '—'}%
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}
        </Card>
      ) : (
        <>
          {/* Trend Chart */}
          {trendData.length >= 2 && (
            <Card>
              <h2 className="mb-3 text-base font-semibold">{examFilter} Score % &amp; Accuracy Trend</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={trendData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="name" stroke="#94a3b8" fontSize={11} />
                    <YAxis domain={[0, 100]} stroke="#94a3b8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Line type="monotone" dataKey="pct" name="Score %" stroke="var(--accent)" strokeWidth={2.5} />
                    <Line type="monotone" dataKey="accuracy" name="Accuracy %" stroke="var(--ok)" strokeWidth={2} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Card>
          )}

          {/* Test List */}
          <Card>
            <h2 className="mb-4 text-base font-semibold">{examFilter} Tests</h2>
            {filteredTests.length === 0 ? (
              <EmptyState
                icon={<FileText className="h-5 w-5" />}
                title={`No ${examFilter} tests recorded`}
                description="Log your Quizrr mocks, offline coaching exams, or custom full/part tests."
                action={
                  <button
                    type="button"
                    onClick={() => {
                      resetForm();
                      setShowForm(true);
                    }}
                    className="rounded-xl bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-white"
                  >
                    Add First {examFilter} Test
                  </button>
                }
              />
            ) : (
              <div className="divide-y divide-[var(--border-subtle)]">
                {filteredTests.map(({ test, papers: pList, analytics }) => (
                  <div key={test.id} className="flex flex-wrap items-center justify-between gap-3 py-3.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedTestId(selectedTestId === test.id ? null : test.id)}
                          className="text-left font-semibold text-[var(--text-primary)] hover:text-[var(--accent)]"
                        >
                          {test.name}
                        </button>
                        <Badge tone="accent">{test.source}</Badge>
                        <Badge tone="neutral">{test.test_scope}</Badge>
                        {test.is_draft && <Badge tone="warn">Draft</Badge>}
                      </div>
                      <div className="mt-1 text-xs text-[var(--text-secondary)]">
                        {test.test_date} · Scheme: {test.marking_scheme.schemeLabel}
                        {test.user_percentile !== null ? ` · Percentile: ${test.user_percentile}` : ''}
                        {test.user_rank !== null ? ` · Rank: ${test.user_rank}` : ''}
                      </div>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="text-right">
                        <div className="font-mono-num text-sm font-bold">
                          {analytics.totalMarksObtained !== null
                            ? `${analytics.totalMarksObtained} / ${analytics.totalMaxMarks}`
                            : 'Pending'}
                        </div>
                        <div className="font-mono-num text-xs text-[var(--text-muted)]">
                          {analytics.percentage !== null ? `${analytics.percentage}%` : '—'}
                          {analytics.accuracyPct !== null ? ` · ${analytics.accuracyPct}% acc` : ''}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => openEdit(test, pList)}
                        aria-label="Edit test"
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--text-primary)]"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          user &&
                          void mutateLocalAndEnqueue(
                            user.id,
                            'tests',
                            test.id,
                            'delete',
                            test as unknown as Record<string, unknown>,
                          )
                        }
                        aria-label="Delete test"
                        className="rounded-lg p-1.5 text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] hover:text-[var(--bad)]"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        </>
      )}

      {/* Detailed Test Breakdown Drawer/Card */}
      {selectedEntry && (
        <Card className="border-blue-500/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-lg font-bold">{selectedEntry.test.name} — Breakdown</h3>
              <p className="text-xs text-[var(--text-secondary)]">
                {selectedEntry.test.exam_type} · {selectedEntry.test.source} · {selectedEntry.test.test_date}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setSelectedTestId(null)}
              className="text-xs text-[var(--accent)] hover:underline"
            >
              Close
            </button>
          </div>

          {selectedEntry.test.exam_type === 'JEE Advanced' && selectedEntry.papers.length > 0 && (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {selectedEntry.papers.map((p) => (
                <div key={p.id} className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-subtle)] p-3">
                  <div className="text-xs font-semibold text-[var(--text-secondary)]">Paper {p.paper_number}</div>
                  <div className="mt-1 font-mono-num text-lg font-bold">
                    {p.marks_obtained ?? '—'} / {p.max_marks}
                  </div>
                </div>
              ))}
            </div>
          )}

          {selectedEntry.analytics.subjectBreakdown.length > 0 && (
            <div className="mt-4 grid gap-4 lg:grid-cols-2">
              <div className="overflow-x-auto">
                <table className="w-full text-xs">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] text-left text-[var(--text-muted)]">
                      <th className="py-2">Subject</th>
                      <th className="py-2">Marks</th>
                      <th className="py-2">C / W / U</th>
                      <th className="py-2">Acc</th>
                      <th className="py-2">Time</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedEntry.analytics.subjectBreakdown.map((s) => (
                      <tr key={s.subject} className="border-b border-[var(--border-subtle)] last:border-0">
                        <td className="py-2 font-semibold">{s.subject}</td>
                        <td className="py-2 font-mono-num">{s.marks ?? '—'}</td>
                        <td className="py-2 font-mono-num">
                          {s.correct} / {s.incorrect} / {s.unattempted}
                        </td>
                        <td className="py-2 font-mono-num">{s.accuracyPct !== null ? `${s.accuracyPct}%` : '—'}</td>
                        <td className="py-2 font-mono-num">{s.timeMinutes}m</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <div className="h-44">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={selectedEntry.analytics.subjectBreakdown}>
                    <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.12)" />
                    <XAxis dataKey="subject" stroke="#94a3b8" fontSize={11} />
                    <YAxis stroke="#94a3b8" fontSize={11} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-elevated)',
                        borderColor: 'var(--border-subtle)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="marks" fill="var(--accent)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          {selectedEntry.test.observations && (
            <div className="mt-4 rounded-xl bg-[var(--bg-subtle)] p-3 text-xs text-[var(--text-secondary)]">
              <strong>Observations:</strong> {selectedEntry.test.observations}
            </div>
          )}
        </Card>
      )}

      {/* Manual Test Entry Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-black/65 p-4 backdrop-blur-sm" role="dialog" aria-modal="true">
          <div className="my-8 w-full max-w-3xl space-y-5 rounded-3xl border border-[var(--border-strong)] bg-[var(--bg-card)] p-6 shadow-2xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h3 className="font-display text-xl font-bold">{editingTestId ? 'Edit Mock Test' : 'Manual Test Entry'}</h3>
              <div className="inline-flex rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] p-1">
                {(['quick', 'detailed'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setEntryMode(m)}
                    className={`rounded-lg px-3 py-1 text-xs font-semibold capitalize ${
                      entryMode === m ? 'bg-[var(--accent)] text-white' : 'text-[var(--text-secondary)]'
                    }`}
                  >
                    {m} mode
                  </button>
                ))}
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Test name</label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Quizrr QFT-03 or Coaching Major 2"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Test date</label>
                <input
                  type="date"
                  value={testDate}
                  onChange={(e) => setTestDate(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Source</label>
                <select
                  value={source}
                  onChange={(e) => setSource(e.target.value as TestSource)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                >
                  {SOURCES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Exam type</label>
                <select
                  value={examType}
                  onChange={(e) => {
                    const next = e.target.value as ExamType;
                    setExamType(next);
                    if (next === 'JEE Advanced') {
                      setIsCombinedAdv(true);
                      setMaxMarks(360);
                    } else {
                      setMaxMarks(300);
                    }
                  }}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                >
                  <option value="JEE Main">JEE Main</option>
                  <option value="JEE Advanced">JEE Advanced</option>
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Scope</label>
                <select
                  value={testScope}
                  onChange={(e) => setTestScope(e.target.value as TestScope)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                >
                  {SCOPES.map((s) => (
                    <option key={s}>{s}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Duration (min)</label>
                <input
                  type="number"
                  min={10}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                />
              </div>
            </div>

            {/* Configurable Marking Scheme */}
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">Marking Scheme Label</label>
                <input
                  value={schemeLabel}
                  onChange={(e) => setSchemeLabel(e.target.value)}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">+ Marks / Correct</label>
                <input
                  type="number"
                  step={0.5}
                  value={posMark}
                  onChange={(e) => setPosMark(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">- Marks / Wrong</label>
                <input
                  type="number"
                  step={0.25}
                  value={negMark}
                  onChange={(e) => setNegMark(Number(e.target.value))}
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                />
              </div>
            </div>

            {entryMode === 'quick' ? (
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">Marks Obtained</label>
                  <input
                    type="number"
                    value={marksObtained}
                    onChange={(e) => setMarksObtained(e.target.value)}
                    placeholder="Leave blank if upcoming / draft"
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-[var(--text-secondary)]">Maximum Marks</label>
                  <input
                    type="number"
                    min={1}
                    value={maxMarks}
                    onChange={(e) => setMaxMarks(Number(e.target.value))}
                    className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                  />
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                {examType === 'JEE Advanced' && (
                  <label className="flex items-center gap-2 text-xs font-medium">
                    <input
                      type="checkbox"
                      checked={isCombinedAdv}
                      onChange={(e) => setIsCombinedAdv(e.target.checked)}
                      className="accent-[var(--accent)]"
                    />
                    Include both Paper 1 and Paper 2 (Combined JEE Advanced)
                  </label>
                )}
                {renderPaperEditor(examType === 'JEE Advanced' ? 'Paper 1' : 'Subject Breakdown', paper1, setPaper1)}
                {examType === 'JEE Advanced' && isCombinedAdv && renderPaperEditor('Paper 2', paper2, setPaper2)}
              </div>
            )}

            {/* User-supplied Rank/Percentile (optional, never fabricated) */}
            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Actual Rank (optional, user-supplied)
                </label>
                <input
                  type="number"
                  min={1}
                  value={userRank}
                  onChange={(e) => setUserRank(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-[var(--text-secondary)]">
                  Actual Percentile (optional, user-supplied)
                </label>
                <input
                  type="number"
                  step={0.001}
                  min={0}
                  max={100}
                  value={userPercentile}
                  onChange={(e) => setUserPercentile(e.target.value)}
                  placeholder="Optional"
                  className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs text-[var(--text-secondary)]">Observations &amp; takeaways</label>
              <textarea
                rows={2}
                value={observations}
                onChange={(e) => setObservations(e.target.value)}
                placeholder="Time traps, section order notes, silly mistake patterns..."
                className="w-full rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-base)] px-3 py-2 text-sm"
              />
            </div>

            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="rounded-xl border border-[var(--border-subtle)] px-4 py-2 text-sm"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => void handleSaveTest(true)}
                className="rounded-xl border border-[var(--border-strong)] px-4 py-2 text-sm font-medium"
              >
                Save as Draft
              </button>
              <button
                type="button"
                onClick={() => void handleSaveTest(false)}
                className="rounded-xl bg-[var(--accent)] px-5 py-2 text-sm font-semibold text-white"
              >
                Save Test
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
