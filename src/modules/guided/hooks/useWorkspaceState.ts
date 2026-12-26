import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { toast } from 'sonner';
import {
  EditorDiagnostic,
  GuidedProject,
  MemeItem,
  MemeReaction,
  MemeTriggerContext,
  ProjectStep,
  TestAssertion,
} from '../types/guided.types';
import { sampleProjects } from '../data/sampleProjects';
import { guidedProjectsList } from '../data/projectsData';
import { mernTaskManagerSteps } from '../data/projectSteps';
import {
  fetchContextualMeme,
  fetchGuidedProjectDetail,
  fetchProjectProgress,
  reactToMeme,
  saveWorkspaceBuffers,
  validateStepCode,
  verifyConceptCheckpoint,
} from '../services/guidedApi';
import { getStoredUser } from '../../../utils/auth';
import { getUserSettings, subscribeUserSettings } from '../../../utils/userSettings';

export function useWorkspaceState(projectId = 'mern-task-manager') {
  const userEmailKey = useMemo(() => getStoredUser().email.toLowerCase(), []);
  const storagePrefix = `devcraft_workspace_${userEmailKey}_`;
  const [remoteProject, setRemoteProject] = useState<GuidedProject | null>(null);
  const [userSettings, setUserSettings] = useState(() => getUserSettings());

  useEffect(() => {
    return subscribeUserSettings(setUserSettings);
  }, []);

  // 1. Find project (prefer backend steps once loaded, fallback to local catalog)
  const project: GuidedProject = useMemo(() => {
    if (remoteProject && remoteProject.id === projectId) {
      return remoteProject;
    }
    const found = sampleProjects.find((p) => p.id === projectId);
    if (found) return found;
    const cat = guidedProjectsList.find((p) => p.id === projectId);
    if (cat) {
      return {
        id: cat.id,
        title: cat.title,
        tagline: cat.description,
        description: cat.overview,
        category: (cat.type === 'Full Stack' ? 'fullstack' : cat.type === 'API' ? 'backend' : 'frontend') as GuidedProject['category'],
        difficulty: cat.difficulty,
        durationMinutes: cat.minutes,
        totalSteps: cat.totalSteps,
        xpPoints: cat.xp,
        technologies: cat.tech,
        color: 'from-blue-600 to-indigo-600',
        iconName: 'CheckSquare',
        steps: mernTaskManagerSteps,
      };
    }
    return sampleProjects[0];
  }, [projectId, remoteProject]);

  // Load real project steps from backend GET /api/guided/projects/:projectId
  useEffect(() => {
    let active = true;
    fetchGuidedProjectDetail(projectId).then((loaded) => {
      if (!active || !loaded) return;
      setRemoteProject(loaded);
      setFileBuffers((prev) => {
        const next = { ...prev };
        loaded.steps.forEach((step) => {
          step.files.forEach((file) => {
            const key = `${step.id}:${file.path}`;
            if (next[key] === undefined) {
              next[key] = file.initialCode;
            }
          });
        });
        return next;
      });
    });
    return () => {
      active = false;
    };
  }, [projectId]);

  // 2. Step index (new users always start at Step 1 / index 0)
  const [activeStepIndex, setActiveStepIndex] = useState<number>(() => {
    try {
      const saved = localStorage.getItem(`${storagePrefix}${project.id}_step_index`);
      if (saved !== null) {
        const idx = parseInt(saved, 10);
        if (!isNaN(idx) && idx >= 0 && idx < project.steps.length) return idx;
      }
    } catch (_err) {
      console.warn('Could not parse step index', _err);
    }
    return 0;
  });
  const currentStep: ProjectStep = project.steps[activeStepIndex] || project.steps[0];

  // 3. User code buffers map: { [fileKey: string]: string }
  const [fileBuffers, setFileBuffers] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem(`${storagePrefix}${project.id}_buffers`);
      if (saved) return JSON.parse(saved);
    } catch (_err) {
      console.warn('Could not parse saved workspace buffers', _err);
    }
    // initialize from project steps
    const initial: Record<string, string> = {};
    project.steps.forEach((step) => {
      step.files.forEach((file) => {
        initial[`${step.id}:${file.path}`] = file.initialCode;
      });
    });
    return initial;
  });

  // 4. Active file tab
  const [activeFileName, setActiveFileName] = useState<string>(
    () => currentStep.defaultActiveFile || currentStep.files[0]?.name || ''
  );

  // Sync active file when step changes
  useEffect(() => {
    setActiveFileName(currentStep.defaultActiveFile || currentStep.files[0]?.name || '');
  }, [currentStep]);

  // 5. Completed steps & Concept check records
  const [completedSteps, setCompletedSteps] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(`${storagePrefix}${project.id}_completed`);
      if (saved) return JSON.parse(saved);
    } catch (_err) {
      console.warn('Could not parse completed steps', _err);
    }
    return {};
  });

  const [conceptChecksCleared, setConceptChecksCleared] = useState<Record<string, boolean>>(() => {
    try {
      const saved = localStorage.getItem(`${storagePrefix}${project.id}_concepts`);
      if (saved) return JSON.parse(saved);
    } catch (_err) {
      console.warn('Could not parse concept checks', _err);
    }
    return {};
  });

  // Restore per-user saved progress from backend on mount
  useEffect(() => {
    let active = true;
    fetchProjectProgress(project.id).then((progress) => {
      if (!active || !progress) return;

      if (Array.isArray(progress.completedSteps)) {
        const nextCompleted: Record<string, boolean> = {};
        progress.completedSteps.forEach((id) => {
          nextCompleted[id] = true;
        });
        setCompletedSteps((prev) => ({ ...prev, ...nextCompleted }));
      }

      if (Array.isArray(progress.clearedConceptChecks)) {
        const nextChecks: Record<string, boolean> = {};
        progress.clearedConceptChecks.forEach((id) => {
          nextChecks[id] = true;
        });
        setConceptChecksCleared((prev) => ({ ...prev, ...nextChecks }));
      }

      if (progress.fileBuffers && Object.keys(progress.fileBuffers).length > 0) {
        setFileBuffers((prev) => ({ ...prev, ...progress.fileBuffers }));
      }

      if (
        typeof progress.currentStepIndex === 'number' &&
        progress.currentStepIndex >= 0
      ) {
        setActiveStepIndex(progress.currentStepIndex);
      }
    });

    return () => {
      active = false;
    };
  }, [project.id]);

  // 6. Validation states
  const [validationStatus, setValidationStatus] = useState<'idle' | 'running' | 'success' | 'failed'>('idle');
  const [testResults, setTestResults] = useState<TestAssertion[]>(() => currentStep.tests);
  const [diagnostics, setDiagnostics] = useState<EditorDiagnostic[]>([]);
  const [failedRuleIds, setFailedRuleIds] = useState<string[]>([]);
  const [previewPayload, setPreviewPayload] = useState<unknown>(undefined);
  const [consecutiveFails, setConsecutiveFails] = useState<number>(0);
  const [executionLogs, setExecutionLogs] = useState<string[]>([
    'DevCraft Virtual Sandbox v1.4.2 [Jest 29.7.0]',
    'Environment: Node.js 20.11 / Express.js 4.21.2',
    'Ready for automated code evaluation.',
  ]);

  // 7. Modals, Locking & Personalized Anti-Boredom Engine
  const hasConceptCheck = Boolean(
    currentStep.conceptCheck?.question &&
      Array.isArray(currentStep.conceptCheck?.options) &&
      currentStep.conceptCheck.options.length > 0
  );
  const isStepConceptCleared = Boolean(
    conceptChecksCleared[currentStep.id] ||
      conceptChecksCleared[`stepNumber:${currentStep.stepNumber}`]
  );
  const isLocked = Boolean(hasConceptCheck && !isStepConceptCleared);
  const [showConceptModal, setShowConceptModal] = useState<boolean>(() => {
    return Boolean(hasConceptCheck && !isStepConceptCleared);
  });
  const [showMemeModal, setShowMemeModal] = useState<boolean>(false);
  const [activeMeme, setActiveMeme] = useState<MemeItem | null>(null);
  const [lastMemeTrigger, setLastMemeTrigger] = useState<MemeTriggerContext['triggerReason']>('consecutive_failures');
  const [snoozedUntil, setSnoozedUntil] = useState<number>(0);
  const sessionStartRef = useRef<number>(Date.now());
  const [showCompletionModal, setShowCompletionModal] = useState<boolean>(false);

  // Sync testResults & clear diagnostics when step changes
  useEffect(() => {
    setTestResults(currentStep.tests);
    setDiagnostics([]);
    setFailedRuleIds([]);
    setPreviewPayload(undefined);
    setValidationStatus('idle');
  }, [currentStep]);

  // Open concept check modal only if the current step has a populated question and hasn't been cleared yet
  useEffect(() => {
    if (hasConceptCheck && !isStepConceptCleared) {
      setShowConceptModal(true);
    } else {
      setShowConceptModal(false);
    }
  }, [currentStep.id, hasConceptCheck, isStepConceptCleared]);

  // 15-minute continuous coding fatigue timer
  useEffect(() => {
    if (!userSettings.editor.antiBoredomBreaks) return;
    const interval = window.setInterval(async () => {
      if (showMemeModal || isLocked || Date.now() < snoozedUntil) return;
      const elapsedMinutes = Math.floor((Date.now() - sessionStartRef.current) / 60000);
      if (elapsedMinutes >= 15) {
        const ctx: MemeTriggerContext = {
          projectId: project.id,
          stepId: currentStep.id,
          technologies: project.technologies,
          failedRuleIds,
          triggerReason: 'fatigue_timer',
          consecutiveFails,
          sessionMinutes: elapsedMinutes,
        };
        const meme = await fetchContextualMeme(ctx);
        setLastMemeTrigger('fatigue_timer');
        setActiveMeme(meme);
        setShowMemeModal(true);
        sessionStartRef.current = Date.now();
      }
    }, 60000);

    return () => window.clearInterval(interval);
  }, [
    userSettings.editor.antiBoredomBreaks,
    showMemeModal,
    isLocked,
    snoozedUntil,
    project.id,
    project.technologies,
    currentStep.id,
    failedRuleIds,
    consecutiveFails,
  ]);

  // Save to user-scoped localStorage + debounced backend autosave
  useEffect(() => {
    if (!userSettings.editor.autoSave) return;
    try {
      localStorage.setItem(`${storagePrefix}${project.id}_buffers`, JSON.stringify(fileBuffers));
      localStorage.setItem(`${storagePrefix}${project.id}_completed`, JSON.stringify(completedSteps));
      localStorage.setItem(`${storagePrefix}${project.id}_concepts`, JSON.stringify(conceptChecksCleared));
      localStorage.setItem(`${storagePrefix}${project.id}_step_index`, String(activeStepIndex));
    } catch (_err) {
      console.warn('Could not save workspace state', _err);
    }

    const timer = window.setTimeout(() => {
      saveWorkspaceBuffers(project.id, fileBuffers, activeStepIndex);
    }, 1500);

    return () => window.clearTimeout(timer);
  }, [
    userSettings.editor.autoSave,
    storagePrefix,
    project.id,
    activeStepIndex,
    fileBuffers,
    completedSteps,
    conceptChecksCleared,
  ]);

  // Active file object & current code
  const activeFile = useMemo(() => {
    return currentStep.files.find((f) => f.name === activeFileName) || currentStep.files[0];
  }, [currentStep, activeFileName]);

  const currentCode = fileBuffers[`${currentStep.id}:${activeFile?.path}`] ?? activeFile?.initialCode ?? '';

  const updateCurrentCode = useCallback(
    (newCode: string) => {
      if (!activeFile) return;
      setFileBuffers((prev) => ({
        ...prev,
        [`${currentStep.id}:${activeFile.path}`]: newCode,
      }));
    },
    [activeFile, currentStep.id]
  );

  const resetCurrentFile = useCallback(() => {
    if (!activeFile) return;
    updateCurrentCode(activeFile.initialCode);
  }, [activeFile, updateCurrentCode]);

  const clearLogs = useCallback(() => {
    setExecutionLogs([]);
  }, []);

  const loadSolution = useCallback(() => {
    if (!activeFile) return;
    updateCurrentCode(activeFile.solutionCode);
  }, [activeFile, updateCurrentCode]);

  // 8. Two-Stage Evaluation runner (AST + Sandbox via guidedApi with fallback)
  const runValidation = useCallback(async () => {
    if (!activeFile) {
      toast.error('No active file open to validate.');
      return;
    }

    setValidationStatus('running');
    setExecutionLogs((prev) => [
      ...prev,
      `[${new Date().toLocaleTimeString()}] Executing AST parser & sandbox runner on ${activeFile.name}...`,
    ]);

    try {
      const result = await validateStepCode(project.id, currentStep, activeFile.name, currentCode);

      setTestResults(result.testResults || []);
      setDiagnostics(result.diagnostics || []);
      setFailedRuleIds(result.failedRuleIds || []);
      if (result.previewPayload !== undefined) {
        setPreviewPayload(result.previewPayload);
      }
      setExecutionLogs((prev) => [...prev, ...(result.logs || [])]);

      if (result.passed) {
        setValidationStatus('success');
        setConsecutiveFails(0);
        setCompletedSteps((prev) => ({ ...prev, [currentStep.id]: true }));
        setShowCompletionModal(true);
        if (userSettings.notifications.validationToasts) {
          toast.success(`All checks passed! +${result.xpAwarded ?? currentStep.xpReward} XP`);
        }
      } else {
        setValidationStatus('failed');
        const nextFails = consecutiveFails + 1;
        setConsecutiveFails(nextFails);

        const failedCount = (result.testResults || []).filter((t) => !t.passed).length;
        const totalCount = (result.testResults || []).length;
        const passedCount = totalCount - failedCount;
        const firstMsg = result.diagnostics?.[0]?.message;
        if (userSettings.notifications.validationToasts) {
          toast.error(
            firstMsg
              ? `Validation failed (${passedCount}/${totalCount} tests passed): ${firstMsg}`
              : `Validation failed (${passedCount}/${totalCount} tests passed).`
          );
        }

        if (
          userSettings.editor.antiBoredomBreaks &&
          nextFails >= 3 &&
          Date.now() >= snoozedUntil
        ) {
          const elapsedMinutes = Math.floor((Date.now() - sessionStartRef.current) / 60000);
          const meme = await fetchContextualMeme({
            projectId: project.id,
            stepId: currentStep.id,
            technologies: project.technologies,
            failedRuleIds: result.failedRuleIds || [],
            triggerReason: 'consecutive_failures',
            consecutiveFails: nextFails,
            sessionMinutes: elapsedMinutes,
          });
          setLastMemeTrigger('consecutive_failures');
          setActiveMeme(meme);
          setShowMemeModal(true);
        }
      }
    } catch (err) {
      setValidationStatus('failed');
      const message = err instanceof Error ? err.message : 'Unexpected validation error';
      setExecutionLogs((prev) => [...prev, `✗ Validation error: ${message}`]);
      toast.error(`Validation error: ${message}`);
    }
  }, [
    activeFile,
    project.id,
    project.technologies,
    currentStep,
    currentCode,
    consecutiveFails,
    snoozedUntil,
    userSettings.editor.antiBoredomBreaks,
    userSettings.notifications.validationToasts,
  ]);

  const handleMemeReaction = useCallback(
    async (reaction: MemeReaction) => {
      if (activeMeme) {
        await reactToMeme(activeMeme.id, reaction, {
          projectId: project.id,
          stepId: currentStep.id,
          triggerReason: lastMemeTrigger,
        });
      }

      if (reaction === 'snooze') {
        setSnoozedUntil(Date.now() + 10 * 60 * 1000);
        setShowMemeModal(false);
      } else if (reaction === 'dismiss') {
        setShowMemeModal(false);
      } else if (reaction === 'upvote' && activeMeme) {
        setActiveMeme((prev) =>
          prev
            ? {
                ...prev,
                upvotesCount: (prev.upvotesCount ?? 0) + 1,
                upvotes: prev.upvotesCount !== undefined ? `${prev.upvotesCount + 1}` : prev.upvotes,
              }
            : prev
        );
      }
    },
    [activeMeme, project.id, currentStep.id, lastMemeTrigger]
  );

  const handleNextMeme = useCallback(async () => {
    const elapsedMinutes = Math.floor((Date.now() - sessionStartRef.current) / 60000);
    const meme = await fetchContextualMeme({
      projectId: project.id,
      stepId: currentStep.id,
      technologies: project.technologies,
      failedRuleIds,
      triggerReason: lastMemeTrigger,
      consecutiveFails,
      sessionMinutes: elapsedMinutes,
    });
    setActiveMeme(meme);
  }, [project.id, project.technologies, currentStep.id, failedRuleIds, lastMemeTrigger, consecutiveFails]);

  // Concept check verification & completion
  const verifyCurrentConceptCheck = useCallback(
    async (selectedOptionId: string): Promise<boolean> => {
      const res = await verifyConceptCheckpoint(project.id, currentStep.id, selectedOptionId);
      return res.passed;
    },
    [project.id, currentStep.id]
  );

  const handlePassConceptCheck = useCallback(() => {
    setConceptChecksCleared((prev) => ({
      ...prev,
      [currentStep.id]: true,
      [`stepNumber:${currentStep.stepNumber}`]: true,
    }));
    setShowConceptModal(false);
    setExecutionLogs((prev) => [
      ...prev,
      `💡 Concept Check Cleared: Prerequisite logic verified for Step ${currentStep.stepNumber}! +10 XP awarded.`,
      `🔓 Editor unlocked: You can now modify and validate code for this step.`,
    ]);
  }, [currentStep.id, currentStep.stepNumber]);

  // Next step
  const goToNextStep = useCallback(() => {
    setShowCompletionModal(false);
    if (activeStepIndex < project.steps.length - 1) {
      setActiveStepIndex((prev) => prev + 1);
      setValidationStatus('idle');
    }
  }, [activeStepIndex, project.steps.length]);

  return {
    project,
    activeStepIndex,
    setActiveStepIndex,
    currentStep,
    activeFileName,
    setActiveFileName,
    activeFile,
    currentCode,
    updateCurrentCode,
    resetCurrentFile,
    loadSolution,
    validationStatus,
    testResults,
    diagnostics,
    previewPayload,
    consecutiveFails,
    executionLogs,
    clearLogs,
    runValidation,
    isLocked,
    isStepConceptCleared,
    conceptChecksCleared,
    showConceptModal,
    setShowConceptModal,
    verifyCurrentConceptCheck,
    handlePassConceptCheck,
    showMemeModal,
    setShowMemeModal,
    activeMeme,
    handleMemeReaction,
    handleNextMeme,
    showCompletionModal,
    setShowCompletionModal,
    completedSteps,
    goToNextStep,
  };
}
