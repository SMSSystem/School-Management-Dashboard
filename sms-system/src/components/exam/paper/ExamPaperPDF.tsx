import {
  Document,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
} from "@react-pdf/renderer";
import { ACTIVITY_NOTES } from "@/lib/examActivityReport";
import { PAPER_FONT_STACK, type CoverFigures } from "@/lib/examPaperPdfLogic";
import type { PaperPdfQuestion, PaperPdfView } from "@/lib/examPaperPdfView";

// Students' exam papers as a PDF (docs/miscellaneous-specs/EXAM_PAPER_REVIEW_SPEC.md §8.2): one student, or the class
// with a cover page first. Each student starts on a new page, and every page repeats the exam and the student's name.
// Real text, never pictures of text; results are words, never colour alone. The words come from examPaperPdfView.ts;
// this file only lays them out. Loaded only when a download is asked for (examPaperDownload.ts), as the PDF engine is large.

const styles = StyleSheet.create({
  page: {
    paddingTop: 54,
    paddingBottom: 44,
    paddingHorizontal: 36,
    fontSize: 10,
    color: "#111827",
    fontFamily: PAPER_FONT_STACK,
  },
  header: {
    position: "absolute",
    top: 20,
    left: 36,
    right: 36,
    fontSize: 8,
    color: "#4b5563",
    borderBottomWidth: 1,
    borderBottomColor: "#d1d5db",
    paddingBottom: 4,
    flexDirection: "row",
    justifyContent: "space-between",
  },
  footer: {
    position: "absolute",
    bottom: 20,
    left: 36,
    right: 36,
    fontSize: 8,
    color: "#6b7280",
    textAlign: "right",
  },
  title: {
    fontSize: 16,
    fontFamily: PAPER_FONT_STACK,
    fontWeight: "bold",
    marginBottom: 4,
  },
  heading: {
    fontSize: 12,
    fontFamily: PAPER_FONT_STACK,
    fontWeight: "bold",
    marginTop: 12,
    marginBottom: 6,
  },
  muted: { color: "#4b5563" },
  small: { fontSize: 8, color: "#4b5563" },
  bold: { fontFamily: PAPER_FONT_STACK, fontWeight: "bold" },
  notice: { backgroundColor: "#f0f9ff", padding: 6, marginVertical: 6 },
  review: { backgroundColor: "#fffbeb", padding: 6, marginVertical: 4 },
  question: {
    borderWidth: 1,
    borderColor: "#d1d5db",
    borderRadius: 4,
    padding: 8,
    marginBottom: 8,
  },
  questionHead: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 4,
  },
  option: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 2,
    paddingHorizontal: 4,
  },
  optionChosen: { backgroundColor: "#f1f5f9" },
  optionText: { flexShrink: 1, paddingRight: 8 },
  picture: {
    maxWidth: 320,
    maxHeight: 240,
    objectFit: "contain",
    marginVertical: 4,
  },
  row: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderBottomColor: "#e5e7eb",
    paddingVertical: 2,
  },
  figures: { flexDirection: "row", flexWrap: "wrap", marginVertical: 6 },
  figure: { width: "33%", marginBottom: 6 },
});

type Props = {
  exam: { title?: string; subtitle: string; teacherName?: string };
  /** One view per student, in the order to print them. */
  views: readonly PaperPdfView[];
  /** `pack:id` -> a PNG or JPEG data URL. */
  images: ReadonlyMap<string, string>;
  /** The class PDF's cover page; absent for one student. */
  cover?: CoverFigures;
};

const pct = (n: number | null) => (n === null ? "—" : `${n}%`);

function PageFrame({ left, right }: { left: string; right: string }) {
  return (
    <>
      <View style={styles.header} fixed>
        <Text>{left}</Text>
        <Text>{right}</Text>
      </View>
      <Text
        style={styles.footer}
        fixed
        render={({ pageNumber, totalPages }) =>
          `Page ${pageNumber} of ${totalPages}`
        }
      />
    </>
  );
}

function Question({
  q,
  images,
}: {
  q: PaperPdfQuestion;
  images: ReadonlyMap<string, string>;
}) {
  const src = q.imageKey ? images.get(q.imageKey) : undefined;
  return (
    <View style={styles.question} wrap={false}>
      <View style={styles.questionHead}>
        <Text style={styles.bold}>Question {q.number}</Text>
        <Text>{[q.result, q.points].filter(Boolean).join(" · ")}</Text>
      </View>
      <Text>{q.text}</Text>
      {q.imageKey ? (
        src ? (
          <Image src={src} style={styles.picture} />
        ) : (
          <Text style={styles.small}>The picture could not be shown.</Text>
        )
      ) : null}
      {q.imageKey && q.alt ? (
        <Text style={styles.small}>Picture: {q.alt}</Text>
      ) : null}
      <View style={{ marginTop: 4 }}>
        {q.options.map((o) => (
          <View
            key={o.id}
            style={
              o.marks.includes("Chosen")
                ? [styles.option, styles.optionChosen]
                : styles.option
            }
          >
            <Text style={styles.optionText}>{o.text}</Text>
            {o.marks ? <Text style={styles.bold}>{o.marks}</Text> : null}
          </View>
        ))}
      </View>
    </View>
  );
}

function Activity({ a }: { a: NonNullable<PaperPdfView["activity"]> }) {
  return (
    <View>
      <Text style={styles.heading}>When the exam page was left</Text>
      <Text style={styles.bold}>{a.figures}</Text>
      {a.review ? (
        <Text style={styles.review}>
          Review: more than the usual for an exam of this length. Worth a look;
          not a finding.
        </Text>
      ) : null}
      {a.lines.length === 0 ? (
        <Text style={{ marginTop: 4 }}>
          No timeline was kept for this student.
        </Text>
      ) : (
        <View style={{ marginTop: 4 }}>
          <View style={styles.row}>
            <Text style={[styles.small, { width: "20%" }]}>Into the exam</Text>
            <Text style={[styles.small, { width: "55%" }]}>What</Text>
            <Text style={[styles.small, { width: "25%" }]}>Away for</Text>
          </View>
          {a.lines.map((l, i) => (
            <View key={`${l.when}-${i}`} style={styles.row} wrap={false}>
              <Text style={{ width: "20%" }}>{l.when}</Text>
              <Text style={{ width: "55%" }}>{l.what}</Text>
              <Text style={{ width: "25%" }}>{l.away}</Text>
            </View>
          ))}
        </View>
      )}
      {a.partial ? (
        <Text style={[styles.small, { marginTop: 4 }]}>
          The timeline holds the longest spells away; there were more leaves
          than are listed.
        </Text>
      ) : null}
      {ACTIVITY_NOTES.map((n) => (
        <Text key={n} style={[styles.small, { marginTop: 3 }]}>
          • {n}
        </Text>
      ))}
    </View>
  );
}

function StudentPages({
  view,
  examLine,
  images,
}: {
  view: PaperPdfView;
  examLine: string;
  images: ReadonlyMap<string, string>;
}) {
  return (
    <Page size="A4" style={styles.page}>
      <PageFrame left={examLine} right={view.name} />
      <Text style={styles.title}>{view.name}</Text>
      <Text>{view.scoreLine}</Text>
      {view.submittedLine ? (
        <Text style={styles.muted}>{view.submittedLine}</Text>
      ) : null}
      {view.summary ? (
        <Text style={[styles.bold, { marginTop: 6 }]}>{view.summary}</Text>
      ) : null}
      {view.notice ? <Text style={styles.notice}>{view.notice}</Text> : null}
      <View style={{ marginTop: 6 }}>
        {view.questions.map((q) => (
          <Question key={q.id} q={q} images={images} />
        ))}
      </View>
      {view.activity ? <Activity a={view.activity} /> : null}
    </Page>
  );
}

function CoverPage({
  exam,
  cover,
  examLine,
}: {
  exam: Props["exam"];
  cover: CoverFigures;
  examLine: string;
}) {
  const s = cover.stats;
  const figures: [string, string][] = [
    ["Average", s.average === null ? "—" : `${s.average} / ${cover.maxScore}`],
    ["Lowest", s.min === null ? "—" : `${s.min} / ${cover.maxScore}`],
    ["Highest", s.max === null ? "—" : `${s.max} / ${cover.maxScore}`],
    ["Students graded", String(s.count)],
    ["Papers in this file", String(cover.papers)],
  ];
  return (
    <Page size="A4" style={styles.page}>
      <PageFrame left={examLine} right="Cover" />
      <Text style={styles.title}>{exam.title || "Untitled exam"}</Text>
      <Text style={styles.muted}>{exam.subtitle}</Text>
      {exam.teacherName ? (
        <Text style={styles.muted}>Teacher: {exam.teacherName}</Text>
      ) : null}
      <Text style={styles.heading}>The class</Text>
      <View style={styles.figures}>
        {figures.map(([label, value]) => (
          <View key={label} style={styles.figure}>
            <Text style={styles.small}>{label}</Text>
            <Text style={styles.bold}>{value}</Text>
          </View>
        ))}
      </View>
      <Text style={styles.heading}>Question difficulty</Text>
      <Text style={[styles.small, { marginBottom: 4 }]}>{cover.source}</Text>
      <View style={styles.row}>
        <Text style={[styles.small, { width: "7%" }]}>#</Text>
        <Text style={[styles.small, { width: "58%" }]}>Question</Text>
        <Text style={[styles.small, { width: "12%" }]}>Answered</Text>
        <Text style={[styles.small, { width: "12%" }]}>Got it right</Text>
        <Text style={[styles.small, { width: "11%" }]}>Share right</Text>
      </View>
      {cover.questions.map((q) => (
        <View key={q.number} style={styles.row} wrap={false}>
          <Text style={{ width: "7%" }}>{q.number}</Text>
          <Text style={{ width: "58%", paddingRight: 6 }}>{q.text}</Text>
          <Text style={{ width: "12%" }}>{q.answered}</Text>
          <Text style={{ width: "12%" }}>{q.correct}</Text>
          <Text style={{ width: "11%" }}>{pct(q.percent)}</Text>
        </View>
      ))}
    </Page>
  );
}

export default function ExamPaperPDF({ exam, views, images, cover }: Props) {
  const examLine = [exam.title || "Untitled exam", exam.subtitle]
    .filter(Boolean)
    .join(" · ");
  const docTitle = cover
    ? `${exam.title || "Exam"}: all papers`
    : `${exam.title || "Exam"}: ${views[0]?.name ?? "paper"}`;
  return (
    <Document title={docTitle}>
      {cover ? (
        <CoverPage exam={exam} cover={cover} examLine={examLine} />
      ) : null}
      {views.map((view, i) => (
        <StudentPages
          key={`${view.name}-${i}`}
          view={view}
          examLine={examLine}
          images={images}
        />
      ))}
    </Document>
  );
}
