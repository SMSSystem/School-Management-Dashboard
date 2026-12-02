import { PDFViewer, PDFDownloadLink } from "@react-pdf/renderer";
import { computeGridsheetPDF, type GridsheetData } from "@/lib/attendanceGridsheet";
import type { InstitutionTerm } from "@/hooks/useInstitutionTerms";
import ExportMenu from "@/components/ExportMenu";
import { exportGridsheetCSV, exportGridsheetXLSX } from "@/lib/gridsheetExports";
import { GridsheetPDF } from "./GridsheetPDF";
import { useKeepAliveWhileOpen } from "@/hooks/useKeepAliveWhileOpen";
import DialogShell from "@/components/DialogShell";

// The "Preview Gridsheet" modal. It lives in its own file, loaded with React.lazy by the page,
// because it is the only thing on the page that needs the PDF engine (@react-pdf/renderer is
// roughly 1.5 MB). Keeping it out of the page's imports keeps that engine out of the first load.

function fmtTermRange(startISO: string, endISO: string): string {
  const [sy, sm] = startISO.split("-").map(Number);
  const [ey, em] = endISO.split("-").map(Number);
  const startAbbr = new Date(sy, sm - 1, 1)
    .toLocaleDateString("en-US", { month: "short" })
    .toUpperCase();
  const endAbbr = new Date(ey, em - 1, 1)
    .toLocaleDateString("en-US", { month: "short" })
    .toUpperCase();
  if (sy === ey) return `${startAbbr} - ${endAbbr} ${ey}`;
  return `${startAbbr} ${sy} - ${endAbbr} ${ey}`;
}

interface GridsheetPDFModalProps {
  gridData: GridsheetData;
  selectedTerm: InstitutionTerm;
  effectiveClassName: string;
  onClose: () => void;
}

export default function GridsheetPDFModal({
  gridData,
  selectedTerm,
  effectiveClassName,
  onClose,
}: GridsheetPDFModalProps) {
  useKeepAliveWhileOpen();
  // The shared dialog's fullscreen look (components/DialogShell.tsx), like the report viewers: a dark bar with the
  // title, Download PDF, the CSV/Excel export and the X, and the document below. Escape and the X close it.
  return (
    <DialogShell
      title={`Attendance Summary Register${effectiveClassName ? ` — ${effectiveClassName}` : ""} — ${fmtTermRange(selectedTerm.startDate, selectedTerm.endDate)} — PDF Preview`}
      onClose={onClose}
      fullscreen
      headerActions={
        <div className="flex items-center gap-2">
          <PDFDownloadLink
            document={
              <GridsheetPDF
                data={gridData}
                termEndDate={selectedTerm.endDate}
                className={effectiveClassName}
              />
            }
            fileName={`attendance-register-${effectiveClassName || "class"}-${selectedTerm.name}.pdf`}
            className="inline-flex min-h-11 items-center rounded-md bg-sky-700 px-3 text-sm font-medium text-white hover:bg-sky-800"
          >
            {({ loading }) => (loading ? "Preparing…" : "Download PDF")}
          </PDFDownloadLink>
          <ExportMenu
            formats={["csv", "xlsx"]}
            onExport={(format) => {
              const pdfRows = computeGridsheetPDF(gridData);
              if (format === "csv") {
                exportGridsheetCSV(
                  pdfRows,
                  gridData.monthKeys,
                  selectedTerm,
                  effectiveClassName,
                );
              } else {
                exportGridsheetXLSX(
                  pdfRows,
                  gridData.monthKeys,
                  selectedTerm,
                  effectiveClassName,
                );
              }
            }}
          />
        </div>
      }
    >
      <PDFViewer width="100%" height="100%" showToolbar={false}>
        <GridsheetPDF
          data={gridData}
          termEndDate={selectedTerm.endDate}
          className={effectiveClassName}
        />
      </PDFViewer>
    </DialogShell>
  );
}
