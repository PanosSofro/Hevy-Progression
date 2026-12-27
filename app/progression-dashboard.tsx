"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import {
  AlertDialog,
  Avatar,
  Badge,
  Box,
  Button,
  Callout,
  Card,
  Container,
  Dialog,
  Flex,
  Grid,
  Heading,
  Select,
  Separator,
  Spinner,
  Text,
} from "@radix-ui/themes";

interface UserProfile {
  user_id: string;
  username: string | null;
  profile_pic: string | null;
}

interface Routine {
  id: string;
  title: string;
  folderName: string | null;
}

interface ExerciseSuggestion {
  exerciseTemplateId: string;
  name: string;
  status:
    | "progressing"
    | "plateau"
    | "deload"
    | "awaiting_new_weight"
    | "insufficient_data";
  exposureCount: number;
  firstEstimated1RmKg: number | null;
  latestEstimated1RmKg: number | null;
  changePercent: number | null;
  latestDate: string | null;
  recommendation: string;
  currentWorkingWeightsKg?: number[];
  suggestedWorkingWeightsKg?: number[] | null;
  newWeightWorkoutCount?: number;
  requiredNewWeightWorkouts?: number;
}

interface RoutineAnalysis {
  routine: { id: string; title: string };
  weeks: number;
  unit: string;
  workoutCount: number;
  exercises: ExerciseSuggestion[];
}

type RoutineChangeAction = "progress" | "plateau" | "deload";

interface PendingRoutineChange {
  exerciseTemplateId: string;
  exerciseName: string;
  action: RoutineChangeAction;
}

interface BulkRoutineChange extends PendingRoutineChange {
  status: Exclude<
    ExerciseSuggestion["status"],
    "awaiting_new_weight" | "insufficient_data"
  >;
  recommendation: string;
}

interface SelectedRoutinePlan {
  routineId: string;
  routineTitle: string;
  changes: BulkRoutineChange[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

async function responseError(response: Response): Promise<string> {
  let payload: unknown;
  try {
    payload = await response.json();
  } catch {
    return `Request failed (${response.status})`;
  }

  return isRecord(payload) && typeof payload.error === "string"
    ? payload.error
    : `Request failed (${response.status})`;
}

function parseRoutines(payload: unknown): Routine[] {
  if (!isRecord(payload) || !Array.isArray(payload.routines)) {
    return [];
  }

  return payload.routines.flatMap((value) => {
    if (!isRecord(value)) {
      return [];
    }

    const id =
      typeof value.id === "string"
        ? value.id
        : typeof value.routine_id === "string"
          ? value.routine_id
          : null;
    if (!id) {
      return [];
    }

    const folder = isRecord(value.folder) ? value.folder : null;
    const folderName =
      (typeof value.folder_name === "string" && value.folder_name) ||
      (typeof value.folder === "string" && value.folder) ||
      (folder &&
        (typeof folder.name === "string"
          ? folder.name
          : typeof folder.title === "string"
            ? folder.title
            : null)) ||
      (typeof value.folder_id === "string" || typeof value.folder_id === "number"
        ? `Folder ${value.folder_id}`
        : null);

    return [{
      id,
      title: typeof value.title === "string" ? value.title : "Untitled routine",
      folderName,
    }];
  });
}

function actionSummary(action: RoutineChangeAction): string {
  switch (action) {
    case "progress":
    case "plateau":
      return "increase load";
    case "deload":
      return "deload";
  }
}

function formatWorkingWeights(weights: unknown, unit: string): string {
  if (!Array.isArray(weights)) {
    return "Unavailable";
  }

  if (weights.length === 0) {
    return "No weighted sets";
  }

  const counts = new Map<number, number>();
  for (const value of weights) {
    if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) {
      continue;
    }
    const weight = value;
    counts.set(weight, (counts.get(weight) ?? 0) + 1);
  }

  if (counts.size === 0) {
    return "No weighted sets";
  }

  return [...counts]
    .map(([weight, count]) => {
      const formattedWeight = new Intl.NumberFormat(undefined, {
        maximumFractionDigits: 1,
      }).format(weight);
      return `${count > 1 ? `${count} × ` : ""}${formattedWeight} ${unit}`;
    })
    .join(" + ");
}

function getSuggestedWorkingWeightLabel(
  exercise: ExerciseSuggestion,
  unit: string,
): string {
  if (exercise.suggestedWorkingWeightsKg === undefined) {
    return "Unavailable";
  }
  if (exercise.suggestedWorkingWeightsKg !== null) {
    return formatWorkingWeights(exercise.suggestedWorkingWeightsKg, unit);
  }
  if (exercise.status === "awaiting_new_weight") {
    return "Waiting for workout check";
  }
  if (exercise.status === "insufficient_data") {
    return "Not ready yet";
  }
  return "No editable weighted sets";
}

const statusLabels: Record<ExerciseSuggestion["status"], string> = {
  progressing: "Progressing",
  plateau: "Plateau",
  deload: "Deload candidate",
  awaiting_new_weight: "Try new weight",
  insufficient_data: "Not enough data",
};

const exerciseStatusOrder: Record<ExerciseSuggestion["status"], number> = {
  progressing: 0,
  plateau: 1,
  deload: 2,
  awaiting_new_weight: 3,
  insufficient_data: 4,
};

export default function ProgressionDashboard() {
  const reduceMotion = useReducedMotion();
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [routines, setRoutines] = useState<Routine[]>([]);
  const [selectedRoutineId, setSelectedRoutineId] = useState("");
  const [weeks, setWeeks] = useState(6);
  const [analysis, setAnalysis] = useState<RoutineAnalysis | null>(null);
  const [analysisRevision, setAnalysisRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [analysisLoading, setAnalysisLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [restoreStatusError, setRestoreStatusError] = useState<string | null>(
    null,
  );
  const [routineBaselineStatus, setRoutineBaselineStatus] = useState<
    Record<string, boolean>
  >({});
  const [routineActionMessage, setRoutineActionMessage] = useState<string | null>(
    null,
  );
  const [applyingExerciseId, setApplyingExerciseId] = useState<string | null>(
    null,
  );
  const [pendingRoutineChange, setPendingRoutineChange] =
    useState<PendingRoutineChange | null>(null);
  const [bulkPlan, setBulkPlan] = useState<SelectedRoutinePlan | null>(null);
  const [updatingBulkPlan, setUpdatingBulkPlan] = useState(false);
  const [pendingRoutineRevert, setPendingRoutineRevert] = useState(false);
  const [revertingRoutine, setRevertingRoutine] = useState(false);
  const [authenticated, setAuthenticated] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadDashboard() {
      try {
        const meResponse = await fetch("/api/me", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (meResponse.status === 401) {
          setAuthenticated(false);
          return;
        }
        if (!meResponse.ok) {
          throw new Error(await responseError(meResponse));
        }

        const user = (await meResponse.json()) as UserProfile;
        setProfile(user);
        setAuthenticated(true);

        const routinesResponse = await fetch("/api/routines", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!routinesResponse.ok) {
          throw new Error(await responseError(routinesResponse));
        }

        const nextRoutines = parseRoutines(await routinesResponse.json());
        setRoutines(nextRoutines);
        setSelectedRoutineId((current) =>
          nextRoutines.some((routine) => routine.id === current)
            ? current
            : (nextRoutines[0]?.id ?? ""),
        );
      } catch (loadError) {
        if (!controller.signal.aborted) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : "Unable to load your Hevy account.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setLoading(false);
        }
      }
    }

    void loadDashboard();
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (!authenticated || !selectedRoutineId) {
      return;
    }

    const controller = new AbortController();

    async function loadAnalysis() {
      setAnalysisLoading(true);
      setError(null);
      try {
        const response = await fetch(
          `/api/routines/${encodeURIComponent(selectedRoutineId)}/suggestions?weeks=${weeks}`,
          { cache: "no-store", signal: controller.signal },
        );
        if (!response.ok) {
          throw new Error(await responseError(response));
        }

        const nextAnalysis = (await response.json()) as RoutineAnalysis;
        if (!controller.signal.aborted) {
          setAnalysis(nextAnalysis);
        }
      } catch (analysisError) {
        if (!controller.signal.aborted) {
          setAnalysis(null);
          setError(
            analysisError instanceof Error
              ? analysisError.message
              : "Unable to analyze this routine.",
          );
        }
      } finally {
        if (!controller.signal.aborted) {
          setAnalysisLoading(false);
        }
      }
    }

    void loadAnalysis();
    return () => controller.abort();
  }, [analysisRevision, authenticated, selectedRoutineId, weeks]);

  useEffect(() => {
    if (!authenticated || !selectedRoutineId) {
      return;
    }

    const controller = new AbortController();

    async function checkRoutineBaseline() {
      setRestoreStatusError(null);
      try {
        const response = await fetch(
          `/api/routines/${encodeURIComponent(selectedRoutineId)}/revert`,
          { cache: "no-store", signal: controller.signal },
        );
        if (!response.ok) {
          throw new Error(await responseError(response));
        }

        const payload: unknown = await response.json();
        if (!isRecord(payload) || typeof payload.available !== "boolean") {
          throw new Error("Unable to check the routine restore point.");
        }
        const available = payload.available;

        if (!controller.signal.aborted) {
          setRoutineBaselineStatus((current) =>
            current[selectedRoutineId] === true
              ? current
              : { ...current, [selectedRoutineId]: available },
          );
        }
      } catch (statusError) {
        if (!controller.signal.aborted) {
          setRestoreStatusError(
            statusError instanceof Error
              ? statusError.message
              : "Unable to check the routine restore point.",
          );
        }
      }
    }

    void checkRoutineBaseline();
    return () => controller.abort();
  }, [authenticated, selectedRoutineId]);

  async function logout() {
    const response = await fetch("/auth/logout", { method: "POST" });
    if (!response.ok) {
      setError(await responseError(response));
      return;
    }

    setAuthenticated(false);
    setProfile(null);
    setRoutines([]);
    setRoutineBaselineStatus({});
    setSelectedRoutineId("");
    setAnalysis(null);
    setAnalysisLoading(false);
    setRestoreStatusError(null);
  }

  async function applySuggestion(
    exerciseTemplateId: string,
    action: RoutineChangeAction,
  ) {
    setApplyingExerciseId(exerciseTemplateId);
    setError(null);
    setRoutineActionMessage(null);

    try {
      const response = await fetch(
        `/api/routines/${encodeURIComponent(selectedRoutineId)}`,
        {
          method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          exerciseTemplateId,
          action,
        }),
        },
      );
      if (!response.ok) {
        throw new Error(await responseError(response));
      }

      const payload: unknown = await response.json();
      const adjustedSets =
        isRecord(payload) && typeof payload.adjustedSets === "number"
          ? payload.adjustedSets
          : 0;
      const removedSets =
        isRecord(payload) && typeof payload.removedSets === "number"
          ? payload.removedSets
          : 0;
      const changeDescription =
        action === "progress" || action === "plateau"
          ? `Increased ${adjustedSets} working-set load${adjustedSets === 1 ? "" : "s"}.`
          : `Reduced ${adjustedSets} working-set load${adjustedSets === 1 ? "" : "s"} by about 7.5% and removed ${removedSets} set${removedSets === 1 ? "" : "s"}.`;
      const currentRoutine = routines.find(
        (routine) => routine.id === selectedRoutineId,
      );
      setRoutineBaselineStatus((current) => ({
        ...current,
        [selectedRoutineId]: true,
      }));
      setRestoreStatusError(null);
      setRoutineActionMessage(
        `Updated "${currentRoutine?.title ?? "your routine"}" in Hevy. ${changeDescription}`,
      );
      setAnalysis(null);
      setAnalysisRevision((current) => current + 1);
    } catch (actionError) {
      setError(
        actionError instanceof Error
          ? actionError.message
          : "Unable to update the selected routine.",
      );
    } finally {
      setApplyingExerciseId(null);
    }
  }

  async function applyBulkUpdates(plan: SelectedRoutinePlan) {
    setUpdatingBulkPlan(true);
    setError(null);
    setRoutineActionMessage(null);

    try {
      const response = await fetch(
        `/api/routines/${encodeURIComponent(plan.routineId)}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            changes: plan.changes.map(({ exerciseTemplateId, action }) => ({
              exerciseTemplateId,
              action,
            })),
          }),
        },
      );
      if (!response.ok) {
        throw new Error(await responseError(response));
      }

      const payload: unknown = await response.json();
      const adjustedSets =
        isRecord(payload) && typeof payload.adjustedSets === "number"
          ? payload.adjustedSets
          : 0;
      const removedSets =
        isRecord(payload) && typeof payload.removedSets === "number"
          ? payload.removedSets
          : 0;
      setRoutineBaselineStatus((current) => ({
        ...current,
        [plan.routineId]: true,
      }));
      setRestoreStatusError(null);
      setRoutineActionMessage(
        `Updated ${plan.changes.length} exercise${plan.changes.length === 1 ? "" : "s"} in "${plan.routineTitle}" in Hevy. ${adjustedSets} sets adjusted; ${removedSets} removed.`,
      );
      setAnalysis(null);
      setAnalysisRevision((current) => current + 1);
    } catch (updateError) {
      setError(
        updateError instanceof Error
          ? updateError.message
          : "Unable to update the selected routine.",
      );
    } finally {
      setUpdatingBulkPlan(false);
    }
  }

  async function restoreSelectedRoutine() {
    if (!selectedRoutineId) {
      return;
    }

    setRevertingRoutine(true);
    setError(null);
    setRoutineActionMessage(null);

    try {
      const response = await fetch(
        `/api/routines/${encodeURIComponent(selectedRoutineId)}/revert`,
        { method: "POST" },
      );
      if (!response.ok) {
        throw new Error(await responseError(response));
      }

      const currentRoutine = routines.find(
        (routine) => routine.id === selectedRoutineId,
      );
      setRoutineBaselineStatus((current) => ({
        ...current,
        [selectedRoutineId]: true,
      }));
      setRoutineActionMessage(
        `Restored "${currentRoutine?.title ?? "your routine"}" to its saved state from before the first app update after restore points were enabled. Earlier changes present then are part of the restore point.`,
      );
      setAnalysis(null);
      setAnalysisRevision((current) => current + 1);
      setPendingRoutineRevert(false);
    } catch (revertError) {
      setError(
        revertError instanceof Error
          ? revertError.message
          : "Unable to restore the selected routine.",
      );
    } finally {
      setRevertingRoutine(false);
    }
  }

  const visibleAnalysis =
    analysis?.routine.id === selectedRoutineId ? analysis : null;
  const hasSelectedRoutineBaseline =
    routineBaselineStatus[selectedRoutineId] === true;
  const bulkChangeCount = bulkPlan?.changes.length ?? 0;
  const availableSelectedChangeCount =
    visibleAnalysis?.exercises.filter(
      (exercise) =>
        exercise.status !== "insufficient_data" &&
        exercise.status !== "awaiting_new_weight",
    ).length ?? 0;
  const statusBreakdown = visibleAnalysis
    ? (
        [
          "progressing",
          "plateau",
          "deload",
          "awaiting_new_weight",
          "insufficient_data",
        ] as const
      )
        .map((status) => ({
          status,
          label: statusLabels[status],
          count: visibleAnalysis.exercises.filter(
            (exercise) => exercise.status === status,
          ).length,
        }))
        .filter((item) => item.count > 0)
    : [];
  function reviewSelectedRoutineUpdates() {
    if (!visibleAnalysis) {
      return;
    }

    const changes = visibleAnalysis.exercises.flatMap((exercise) => {
      if (
        exercise.status === "insufficient_data" ||
        exercise.status === "awaiting_new_weight"
      ) {
        return [];
      }
      const action: RoutineChangeAction =
        exercise.status === "progressing"
          ? "progress"
          : exercise.status === "plateau"
            ? "plateau"
            : "deload";
      return [
        {
          exerciseTemplateId: exercise.exerciseTemplateId,
          exerciseName: exercise.name,
          action,
          status: exercise.status,
          recommendation: exercise.recommendation,
        },
      ];
    });

    setBulkPlan({
      routineId: visibleAnalysis.routine.id,
      routineTitle: visibleAnalysis.routine.title,
      changes,
    });
  }
  const routinesByFolder = new Map<string, Routine[]>();
  for (const routine of routines) {
    const folderName = routine.folderName ?? "Unfiled";
    const folderRoutines = routinesByFolder.get(folderName) ?? [];
    folderRoutines.push(routine);
    routinesByFolder.set(folderName, folderRoutines);
  }
  const routineGroups = [...routinesByFolder.entries()].sort(([a], [b]) => {
    if (a === "Unfiled") return 1;
    if (b === "Unfiled") return -1;
    return a.localeCompare(b);
  });

  if (loading) {
    return (
      <Box className="app-shell">
        <Flex align="center" className="login-wrap" direction="column" gap="3">
          <Spinner size="3" />
          <Text color="gray" size="2">
            Loading your Hevy account...
          </Text>
        </Flex>
      </Box>
    );
  }

  if (!authenticated) {
    return (
      <Box className="app-shell">
        <Container size="1">
          <Flex align="center" className="login-wrap" direction="column">
            <Card className="login-card" size="4" variant="surface">
              <Flex align="center" direction="column" gap="5">
                <Box className="brand-mark">H</Box>
                <Flex align="center" className="dashboard-action" direction="column" gap="2">
                  <Heading align="center" size="7">
                    Know when to hold, add, or back off.
                  </Heading>
                  <Text align="center" color="gray" size="3">
                    Connect Hevy to see what your working sets suggest for each
                    routine.
                  </Text>
                </Flex>
                {error && (
                  <Callout.Root color="red" role="alert" variant="soft">
                    <Callout.Text>{error}</Callout.Text>
                  </Callout.Root>
                )}
                <Button asChild radius="full" size="3">
                  <a href="/auth/hevy/login">Connect with Hevy</a>
                </Button>
                <Text align="center" color="gray" size="1">
                  Your training data stays private to your account.
                </Text>
              </Flex>
            </Card>
          </Flex>
        </Container>
      </Box>
    );
  }

  return (
    <Box className="app-shell app-shell-dashboard">
      <Container className="dashboard-container stage-wrapper" size="4">
        <Flex align="center" className="app-topbar" justify="between">
          <a className="skip-link" href="#dashboard-main">
            Skip to main content
          </a>
          <a className="brand-lockup" href="/" aria-label="Hevy Progression home">
            <span aria-hidden="true" className="brand-mark">H</span>
            <span>
              <span className="brand-name">Hevy progression</span>
              <span className="brand-caption">Training analysis</span>
            </span>
          </a>
          <Flex align="center" className="account-area" gap="3">
            <Avatar
              alt={profile?.username ?? "Hevy profile"}
              fallback={
                <span className="avatar-fallback">
                  {profile?.username?.slice(0, 1).toUpperCase() ?? "H"}
                </span>
              }
              radius="full"
              size="2"
              src={profile?.profile_pic ?? undefined}
              variant="soft"
            />
            <Text className="hidden sm:block" color="gray" size="2">
              {profile?.username ?? "Connected"}
            </Text>
            <Button
              color="gray"
              onClick={() => void logout()}
              size="2"
              variant="ghost"
            >
              Disconnect
            </Button>
          </Flex>
        </Flex>
        <Separator className="topbar-separator" size="4" />

        <Box asChild className="dashboard-main stage-body">
          <main id="dashboard-main">
            <header className="dashboard-hero">
              <div className="hero-copy-wrap">
                <Text className="hero-kicker">Routine analysis</Text>
                <Heading as="h1" className="hero-title" size="8">
                  {visibleAnalysis?.routine.title ??
                    (routines.length > 0 ? "Your progress" : "Your training plan")}
                </Heading>
                <Text className="hero-copy" color="gray" size="3">
                  {visibleAnalysis
                    ? `${visibleAnalysis.workoutCount} workouts across the last ${visibleAnalysis.weeks} weeks.`
                    : analysisLoading
                      ? "Reading your recent sessions and working sets."
                      : routines.length === 0
                        ? "Create a routine in Hevy, then return to review its working sets."
                        : "Choose a routine and time window to review your recent working sets."}
                </Text>
              </div>
              <div className="hero-window">
                Last {visibleAnalysis?.weeks ?? weeks} weeks
              </div>
            </header>

            {error && (
              <Callout.Root
                className="control-card"
                color="red"
                role="alert"
                variant="soft"
              >
                <Callout.Text>{error}</Callout.Text>
              </Callout.Root>
            )}

            {restoreStatusError && (
              <Callout.Root
                className="control-card"
                color="red"
                role="alert"
                variant="soft"
              >
                <Callout.Text>{restoreStatusError}</Callout.Text>
              </Callout.Root>
            )}

            {routineActionMessage && (
              <Callout.Root
                className="control-card action-confirmation"
                color="green"
                role="status"
                variant="soft"
              >
                <Callout.Text>{routineActionMessage}</Callout.Text>
              </Callout.Root>
            )}

            <Box className="routine-controls">
              <Grid
                columns={{ initial: "1", sm: "2" }}
                gap="3"
              >
                <Flex direction="column" gap="1">
                  <Text as="label" htmlFor="routine-select" size="1" weight="medium">
                    Routine
                  </Text>
                  {routines.length > 0 ? (
                    <Select.Root
                      onValueChange={setSelectedRoutineId}
                      value={selectedRoutineId || undefined}
                    >
                      <Select.Trigger
                        id="routine-select"
                        placeholder="Choose a routine"
                      />
                      <Select.Content position="popper">
                        {routineGroups.map(([folderName, folderRoutines]) => (
                          <Select.Group key={folderName}>
                            <Select.Label>{folderName}</Select.Label>
                            {folderRoutines.map((routine) => (
                              <Select.Item key={routine.id} value={routine.id}>
                                {routine.title}
                              </Select.Item>
                            ))}
                          </Select.Group>
                        ))}
                      </Select.Content>
                    </Select.Root>
                  ) : (
                    <Text color="gray" size="2">
                      No routines found
                    </Text>
                  )}
                </Flex>
                <Flex direction="column" gap="1">
                  <Text as="label" htmlFor="window-select" size="1" weight="medium">
                    Analysis window
                  </Text>
                  <Select.Root
                    onValueChange={(value) => setWeeks(Number(value))}
                    value={String(weeks)}
                  >
                    <Select.Trigger id="window-select" />
                    <Select.Content position="popper">
                      {[4, 6, 8].map((value) => (
                        <Select.Item key={value} value={String(value)}>
                          Last {value} weeks
                        </Select.Item>
                      ))}
                    </Select.Content>
                  </Select.Root>
                </Flex>
              </Grid>
            </Box>

            <AnimatePresence initial={false} mode="wait">
              {visibleAnalysis && (
                <motion.section
                  key={`${visibleAnalysis.routine.id}:${visibleAnalysis.weeks}`}
                  aria-labelledby="training-signal-title"
                  aria-busy={analysisLoading}
                  className="training-signal"
                  initial={reduceMotion ? false : { opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={reduceMotion ? undefined : { opacity: 0, y: -4 }}
                  transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }}
                >
                <Flex
                  align="end"
                  className="signal-heading"
                  justify="between"
                  wrap="wrap"
                  gap="3"
                >
                  <Box>
                    <Heading as="h2" id="training-signal-title" size="5">
                      Strength signal
                    </Heading>
                    <Text color="gray" mt="1" size="2">
                      {visibleAnalysis.exercises.length} tracked{" "}
                      {visibleAnalysis.exercises.length === 1
                        ? "exercise"
                        : "exercises"} in this routine
                    </Text>
                  </Box>
                </Flex>
                <ul className="signal-status-list" aria-label="Exercise status counts">
                  {statusBreakdown.length > 0 ? (
                    statusBreakdown.map((item, index) => (
                      <motion.li
                        className={`signal-stat signal-stat-${item.status}`}
                        key={item.status}
                        initial={reduceMotion ? false : { opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: reduceMotion ? 0 : 0.14, delay: reduceMotion ? 0 : index * 0.025 }}
                      >
                        <span className="signal-stat-label">
                          <span aria-hidden="true" className="signal-dot" />
                          {item.label}
                        </span>
                        <span className="signal-count">{item.count}</span>
                      </motion.li>
                    ))
                  ) : (
                    <li className="signal-empty">No exercise signals yet</li>
                  )}
                </ul>
                </motion.section>
              )}
            </AnimatePresence>

            {selectedRoutineId && (
              <Box className="restore-card">
                <Flex align="center" justify="between" gap="3" wrap="wrap">
                  <Box>
                    <Text size="2" weight="medium">
                      Routine restore point
                    </Text>
                    <Text color="gray" mt="1" size="1">
                      {hasSelectedRoutineBaseline
                        ? "Saved from this routine before app updates. Later changes can be reverted."
                        : restoreStatusError
                          ? "Unable to check the saved restore point."
                          : routineBaselineStatus[selectedRoutineId] === false
                            ? "A restore point will be saved before the first app update after restore points are enabled."
                            : "Checking for a saved restore point..."}
                    </Text>
                  </Box>
                  <Button
                    className="recovery-action"
                    color="red"
                    disabled={
                      !hasSelectedRoutineBaseline ||
                      applyingExerciseId !== null ||
                      updatingBulkPlan ||
                      revertingRoutine
                    }
                    onClick={() => setPendingRoutineRevert(true)}
                    size="2"
                    variant="soft"
                  >
                    {revertingRoutine ? (
                      <>
                        <Spinner />
                        Restoring...
                      </>
                    ) : (
                      "Restore saved state"
                    )}
                  </Button>
                </Flex>
              </Box>
            )}

            {routines.length === 0 && (
              <Box className="empty-state">
                <Text color="gray" size="2">
                  Create a routine in Hevy, then return here to review its working sets.
                </Text>
              </Box>
            )}

            {analysisLoading && (
              <Flex align="center" gap="2" py="3" role="status" aria-live="polite">
                <Spinner />
                <Text color="gray" size="2">
                  Analyzing recent workouts...
                </Text>
              </Flex>
            )}

            {visibleAnalysis && (
              <Flex className="routine-panel" direction="column" gap="4">
                <Flex
                  align="center"
                  className="dashboard-toolbar"
                  justify="between"
                  wrap="wrap"
                  gap="3"
                >
                  <Box>
                    <Heading as="h2" size="5">Exercise review</Heading>
                    <Text color="gray" mt="1" size="1">
                      Suggested changes from your logged working sets.
                    </Text>
                  </Box>
                  <Flex gap="2" wrap="wrap">
                    <Dialog.Root>
                      <Dialog.Trigger>
                        <Button size="2" variant="soft">
                          How recommendations work
                        </Button>
                      </Dialog.Trigger>
                      <Dialog.Content maxWidth="560px">
                        <Dialog.Title>How your recommendations work</Dialog.Title>
                        <Dialog.Description size="2">
                          The app looks at your selected routine and the last{" "}
                          {visibleAnalysis.weeks} weeks of workouts. It uses
                          logged working sets with both weight and reps, and
                          ignores warmups.
                        </Dialog.Description>
                        <Flex direction="column" gap="3" mt="4">
                          <Box>
                            <Heading size="3">What counts as progress?</Heading>
                            <Text color="gray" mt="1" size="2">
                              For each workout, the app uses your strongest
                              recorded set to estimate how your strength is
                              changing. It needs at least 3 trackable workouts
                              for an exercise. An improvement of 2% or more
                              across your latest 3 appearances counts as
                              progress.
                            </Text>
                          </Box>
                          <Box>
                            <Heading size="3">When is a deload suggested?</Heading>
                            <Text color="gray" mt="1" size="2">
                              A single weaker workout is not enough. A deload
                              appears only after strength estimates drop by at
                              least 5% in each of 2 workouts in a row. If
                              neither rule applies, the exercise is treated as
                              a plateau—not an automatic deload.
                            </Text>
                          </Box>
                          <Box>
                            <Heading size="3">Why might a change be paused?</Heading>
                            <Text color="gray" mt="1" size="2">
                              After a routine update changes an exercise&apos;s
                              working weight, the app waits until you log that
                              exercise at the new weight in 2 separate
                              workouts. This gives you time to see how the new
                              load feels before another change is suggested.
                            </Text>
                          </Box>
                          <Box>
                            <Heading size="3">What happens if I update?</Heading>
                            <Text color="gray" mt="1" size="2">
                              After you confirm, only this routine is changed:
                              progression and plateau suggestions increase
                              working-set loads while keeping rep targets the
                              same. Dumbbell weights increase by 1 kg up to 10
                              kg, then by 2.5 kg; cable weights by 2 kg;
                              machine weights by 2 kg; and plate or barbell
                              weights by 1 kg. A deload lowers working-set loads
                              by about 7.5% and removes roughly one-third of
                              working sets. Warmups and other routines are left
                              alone.
                            </Text>
                          </Box>
                          <Text color="gray" size="1">
                            These are simple training guidelines based on your
                            logs, not a medical assessment. Review routine
                            changes in Hevy before your next workout.
                          </Text>
                        </Flex>
                        <Flex justify="end" mt="4">
                          <Dialog.Close>
                            <Button size="2">Got it</Button>
                          </Dialog.Close>
                        </Flex>
                      </Dialog.Content>
                    </Dialog.Root>
                  </Flex>
                </Flex>

                {visibleAnalysis.exercises.length === 0 ? (
                  <Box className="empty-state">
                    <Text color="gray" size="2">
                      This routine has no exercises with trackable exercise
                      templates.
                    </Text>
                  </Box>
                ) : (
                  <Grid
                    className="exercise-list"
                    gap="3"
                  >
                    {[...visibleAnalysis.exercises]
                      .sort(
                        (a, b) =>
                          exerciseStatusOrder[a.status] -
                          exerciseStatusOrder[b.status],
                      )
                      .map((exercise) => (
                      <motion.article
                        aria-labelledby={`exercise-title-${exercise.exerciseTemplateId}`}
                        className={`exercise-card exercise-row exercise-status-${exercise.status}`}
                        id={`exercise-panel-${exercise.exerciseTemplateId}`}
                        key={exercise.exerciseTemplateId}
                        layout={!reduceMotion}
                        initial={reduceMotion ? false : { opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: reduceMotion ? 0 : 0.18 }}
                      >
                        <Flex
                          className="exercise-card-content"
                          direction="column"
                          gap="3"
                        >
                          <Flex align="start" justify="between" gap="3">
                            <Box>
                              <Heading
                                as="h3"
                                id={`exercise-title-${exercise.exerciseTemplateId}`}
                                size="3"
                              >
                                {exercise.name}
                              </Heading>
                              <Text color="gray" mt="1" size="1">
                                {exercise.exposureCount} trackable exposures
                              </Text>
                              {exercise.status === "awaiting_new_weight" && (
                                <Text color="gray" mt="1" size="1">
                                  New weight used in{" "}
                                  {exercise.newWeightWorkoutCount ?? 0}/
                                  {exercise.requiredNewWeightWorkouts ?? 2}{" "}
                                  workouts
                                </Text>
                              )}
                            </Box>
                            <Text as="p" className="exercise-status-label">
                              {statusLabels[exercise.status]}
                            </Text>
                          </Flex>
                          <Flex
                            align="center"
                            className="exercise-weight-comparison"
                            gap="3"
                            justify="between"
                            wrap="wrap"
                          >
                            <Box className="weight-value-panel">
                              <Text as="div" color="gray" size="1" weight="bold">
                                Current working weight
                              </Text>
                              <Text
                                as="div"
                                className="metric-value"
                                mt="1"
                                size="4"
                                weight="bold"
                              >
                                {formatWorkingWeights(
                                  exercise.currentWorkingWeightsKg,
                                  visibleAnalysis.unit,
                                )}
                              </Text>
                            </Box>
                            <Text
                              aria-hidden="true"
                              className="weight-separator"
                            >
                              to
                            </Text>
                            <Box className="weight-value-panel">
                              <Text as="div" color="gray" size="1" weight="bold">
                                After update
                              </Text>
                              <Text
                                as="div"
                                className="metric-value"
                                color={
                                  exercise.suggestedWorkingWeightsKg?.length
                                    ? "green"
                                    : "gray"
                                }
                                mt="1"
                                size="4"
                                weight="bold"
                              >
                                {getSuggestedWorkingWeightLabel(
                                  exercise,
                                  visibleAnalysis.unit,
                                )}
                              </Text>
                            </Box>
                          </Flex>
                          <Text color="gray" size="2">
                            {exercise.recommendation}
                          </Text>
                          {exercise.status !== "insufficient_data" &&
                            exercise.status !== "awaiting_new_weight" && (
                            <Button
                              className="primary-action"
                              disabled={
                                applyingExerciseId !== null ||
                                updatingBulkPlan ||
                                revertingRoutine
                              }
                              onClick={() => {
                                const action =
                                  exercise.status === "progressing"
                                    ? "progress"
                                    : exercise.status === "plateau"
                                      ? "plateau"
                                      : "deload";
                                setPendingRoutineChange({
                                  exerciseTemplateId:
                                    exercise.exerciseTemplateId,
                                  exerciseName: exercise.name,
                                  action,
                                });
                              }}
                              size="2"
                              variant="soft"
                            >
                              {applyingExerciseId === exercise.exerciseTemplateId ? (
                                <>
                                  <Spinner />
                                  Updating...
                                </>
                              ) : (
                                <>
                                  Update routine:{" "}
                                  {exercise.status === "deload"
                                    ? "deload"
                                    : "increase load"}
                                </>
                              )}
                            </Button>
                          )}
                        </Flex>
                      </motion.article>
                      ))}
                  </Grid>
                )}

                <Text color="gray" size="1">
                  Updates apply only to this routine after confirmation.
                  Guidance is based on logged sets and workout trends, not
                  medical advice.
                </Text>
                <Flex className="bulk-actions" justify="start">
                  <Button
                    className="bulk-action"
                    disabled={
                      availableSelectedChangeCount === 0 ||
                      updatingBulkPlan ||
                      applyingExerciseId !== null ||
                      revertingRoutine
                    }
                    onClick={reviewSelectedRoutineUpdates}
                    size="2"
                  >
                    {updatingBulkPlan ? (
                      <>
                        <Spinner />
                        Updating...
                      </>
                    ) : (
                      `Update ${availableSelectedChangeCount} suggestions`
                    )}
                  </Button>
                </Flex>
              </Flex>
            )}
          </main>
        </Box>
      </Container>
      <AlertDialog.Root
        onOpenChange={(open) => {
          if (!open) {
            setPendingRoutineChange(null);
            setBulkPlan(null);
            setPendingRoutineRevert(false);
          }
        }}
        open={
          pendingRoutineChange !== null ||
          bulkPlan !== null ||
          pendingRoutineRevert
        }
      >
        <AlertDialog.Content
          maxWidth={bulkPlan !== null && !pendingRoutineRevert ? "600px" : "450px"}
        >
          <AlertDialog.Title>
            {pendingRoutineRevert
              ? "Restore saved routine state?"
              : bulkPlan !== null
                ? bulkPlan.changes.length > 0
                  ? `Review ${bulkChangeCount} updates for the selected routine`
                  : "No routine updates available"
                : "Update your current routine?"}
          </AlertDialog.Title>
          <AlertDialog.Description size="2">
            {pendingRoutineRevert
              ? `This replaces "${routines.find((routine) => routine.id === selectedRoutineId)?.title ?? "your selected routine"}" with the restore point saved before the first app update after restore points were enabled. Changes already present at that time are included. Any later changes, including manual edits in Hevy, will be overwritten.`
              : bulkPlan !== null
                ? bulkPlan.changes.length > 0
                  ? `${bulkChangeCount} exercise changes will be applied only to "${bulkPlan.routineTitle}". Only exercises with sufficient data are included. This updates the existing routine in Hevy; it does not create a copy.${hasSelectedRoutineBaseline ? "" : " The current routine will be saved as the restore point before these changes; earlier edits remain part of that snapshot."}`
                  : `No exercises in your ${weeks}-week analysis window currently have enough data for a suggested routine update.`
                : pendingRoutineChange &&
                  `This will directly update ${pendingRoutineChange.exerciseName} in "${routines.find((routine) => routine.id === selectedRoutineId)?.title ?? "your selected routine"}" in Hevy. ${
                    pendingRoutineChange.action === "progress"
                      ? "Working-set loads will increase. Dumbbells increase by 1 kg up to 10 kg, then by 2.5 kg; cables by 2 kg; machines by 2 kg; and plate or barbell exercises by 1 kg."
                      : pendingRoutineChange.action === "plateau"
                        ? "Working-set loads will increase while rep targets stay the same. Dumbbells increase by 1 kg up to 10 kg, then by 2.5 kg; cables by 2 kg; machines by 2 kg; and plate or barbell exercises by 1 kg."
                        : "Working-set loads will decrease by about 7.5%, and about one-third of working sets will be removed."
                  } This does not create a copy.${hasSelectedRoutineBaseline ? "" : " The current routine will be saved as the restore point before this change; earlier edits remain part of that snapshot."}`}
          </AlertDialog.Description>
          {bulkPlan !== null && bulkPlan.changes.length > 0 && (
            <Box className="bulk-update-list">
              <Heading size="3">{bulkPlan.routineTitle}</Heading>
              <Flex direction="column" gap="3" mt="3">
                {bulkPlan.changes.map((change) => (
                  <Box key={change.exerciseTemplateId}>
                    <Flex align="center" gap="2" wrap="wrap">
                      <Text size="2" weight="medium">
                        {change.exerciseName}
                      </Text>
                      <Badge
                        color="gray"
                        radius="full"
                        variant="soft"
                      >
                        {actionSummary(change.action)}
                      </Badge>
                    </Flex>
                    <Text color="gray" size="1">
                      {change.recommendation}
                    </Text>
                  </Box>
                ))}
              </Flex>
            </Box>
          )}
          <Flex gap="3" justify="end" mt="4">
            <AlertDialog.Cancel>
              <Button color="gray" variant="soft">
                Cancel
              </Button>
            </AlertDialog.Cancel>
            {pendingRoutineRevert ? (
              <AlertDialog.Action>
                <Button
                  color="red"
                  disabled={revertingRoutine}
                  onClick={() => void restoreSelectedRoutine()}
                >
                  Restore saved state
                </Button>
              </AlertDialog.Action>
            ) : bulkPlan !== null && bulkPlan.changes.length > 0 ? (
              <AlertDialog.Action>
                <Button
                  color="teal"
                  disabled={updatingBulkPlan || revertingRoutine}
                  onClick={() => void applyBulkUpdates(bulkPlan)}
                >
                  Update selected routine
                </Button>
              </AlertDialog.Action>
            ) : pendingRoutineChange ? (
              <AlertDialog.Action>
                <Button
                  color={
                    pendingRoutineChange.action === "deload" ? "red" : "teal"
                  }
                  onClick={() =>
                    void applySuggestion(
                      pendingRoutineChange.exerciseTemplateId,
                      pendingRoutineChange.action,
                    )
                  }
                >
                  Update current routine
                </Button>
              </AlertDialog.Action>
            ) : null}
          </Flex>
        </AlertDialog.Content>
      </AlertDialog.Root>
    </Box>
  );
}
