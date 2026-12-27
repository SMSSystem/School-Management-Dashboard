// How the service worker (src/sw.ts) answers a page load: from the network while online, so a tab gets the current
// version's page after a deploy, and from the stored copy when there is no connection or the network has not answered
// within `timeoutMs` (a connection that hangs instead of failing would otherwise keep the person waiting for the
// browser's own timeout). With nothing stored, it keeps waiting for the network.
//
// Answering every page load from the stored copy, even online, stranded tabs after a deploy: the stored page asks for
// the old version's files, and Vercel keeps only the newest build's (docs/ISSUES_AND_GAPS.md item 102).

export async function networkThenStored(options: {
  network: Promise<Response>;
  stored: () => Promise<Response | undefined>;
  timeoutMs: number;
}): Promise<Response> {
  const { network, stored, timeoutMs } = options;
  network.catch(() => undefined); // handled below; stops an unhandled rejection when the timer wins
  let stopTimer = () => {};
  const late = new Promise<undefined>((resolve) => {
    const timer = setTimeout(resolve, timeoutMs); // its type differs between the worker and the page
    stopTimer = () => clearTimeout(timer);
  });
  try {
    const response = await Promise.race([network, late]);
    if (response?.ok) return response;
  } catch {
    // no connection: use the stored copy
  } finally {
    stopTimer();
  }
  return (await stored()) ?? network;
}
