import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { doc, getDoc, serverTimestamp, setDoc } from "firebase/firestore";
import { db } from "@/lib/firebase";
import { DATA_MODE } from "@/lib/data";
import { COUNT_STALE_MS } from "@/lib/queryPolicies";
import {
  APP_CONFIG_PATH,
  TOTAL_COUNTER_PATH,
  schoolCounterPath,
} from "@/lib/submissionUpload/uploadBatches";
import { freeSpaceNow } from "@/lib/submissionUpload/spaceUsage";

// The space meters and the pause switch (SUBMISSION_FILES_SPEC.md S6, S16, S35, PR E2). One read per counter, cached
// like the Home counts; Free space now and the switch refresh what they change. A missing counter is 0 bytes and a
// missing switch is off.

const ROOT = "submissionSpace";
const live = DATA_MODE === "live";

async function readBytes(path: string): Promise<number> {
  const snap = await getDoc(doc(db, path));
  return Number(snap.data()?.bytes ?? 0);
}

/** A school's bytes. Pass null (no school yet, or "*") to read nothing. */
export function useSchoolSubmissionBytes(institutionId: string | null) {
  return useQuery({
    queryKey: [ROOT, "school", institutionId ?? ""],
    queryFn: () => readBytes(schoolCounterPath(institutionId as string)),
    enabled: live && !!institutionId && institutionId !== "*",
    staleTime: COUNT_STALE_MS,
  });
}

/** Every school's bytes together. */
export function useTotalSubmissionBytes() {
  return useQuery({
    queryKey: [ROOT, "total"],
    queryFn: () => readBytes(TOTAL_COUNTER_PATH),
    enabled: live,
    staleTime: COUNT_STALE_MS,
  });
}

/** Whether large submissions are paused. */
export function useLargePaused() {
  return useQuery({
    queryKey: [ROOT, "paused"],
    queryFn: async () =>
      (await getDoc(doc(db, APP_CONFIG_PATH))).data()?.largePaused === true,
    enabled: live,
    staleTime: COUNT_STALE_MS,
  });
}

/** Sets the pause switch (super_admin only, by the rules). */
export function useSetLargePaused() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (largePaused: boolean) =>
      setDoc(doc(db, APP_CONFIG_PATH), {
        largePaused,
        updatedAt: serverTimestamp(),
      }),
    onSuccess: () => client.invalidateQueries({ queryKey: [ROOT, "paused"] }),
  });
}

/** Free space now for one school; refreshes its meter and the total after. */
export function useFreeSpaceNow(institutionId: string | null) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: () => freeSpaceNow(db, institutionId as string),
    onSettled: () => client.invalidateQueries({ queryKey: [ROOT] }),
  });
}
