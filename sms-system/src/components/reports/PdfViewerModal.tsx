import { Suspense, type ReactElement } from 'react';
import { PDFDownloadLink, PDFViewer } from '@react-pdf/renderer';
import type { DocumentProps } from '@react-pdf/renderer';
import DialogShell from '@/components/DialogShell';
import { useKeepAliveWhileOpen } from '@/hooks/useKeepAliveWhileOpen';

type Props = {
  /** The line in the dark bar above the viewer. */
  title: string;
  /** The name "Download PDF" saves the file as. */
  fileName: string;
  /** The PDF document element to show and to download. */
  document: ReactElement<DocumentProps>;
  onClose: () => void;
};

// The full-screen PDF viewer the Report Card, Progress Report and Report Builder pages open: the shared dialog's
// fullscreen look (components/DialogShell.tsx), with a dark bar holding the title, "Download PDF" and the X, and the
// document below. Escape and the X close it (while the focus is inside the document, the browser's own viewer has the
// keys, so the X is the way out). Each page's own modal file builds the document and the names and is loaded with
// React.lazy, so the PDF engine (this file imports it) stays out of the first load. While it is open the person
// counts as active: a PDF viewer is an iframe, and its mouse and keyboard events never reach the page that the
// inactivity logout listens to.
export default function PdfViewerModal({ title, fileName, document, onClose }: Props) {
  useKeepAliveWhileOpen();
  return (
    <DialogShell
      title={title}
      onClose={onClose}
      fullscreen
      headerActions={
        <Suspense fallback={<span className="text-gray-300 text-xs">Preparing…</span>}>
          <PDFDownloadLink
            document={document}
            fileName={fileName}
            className="text-sky-300 hover:underline text-xs"
          >
            {({ loading }) => (loading ? 'Preparing…' : 'Download PDF')}
          </PDFDownloadLink>
        </Suspense>
      }
    >
      <Suspense
        fallback={
          <div role="status" className="flex items-center justify-center h-full text-sm">
            Loading PDF renderer…
          </div>
        }
      >
        <PDFViewer width="100%" height="100%" showToolbar={false}>
          {document}
        </PDFViewer>
      </Suspense>
    </DialogShell>
  );
}
