import React from 'react';
import { Navigate, Route, Routes, useSearchParams } from 'react-router-dom';
import { ModuleErrorBoundary } from '../../components/ui/ModuleErrorBoundary';
import { TheoryDojoHome } from './pages/TheoryDojoHome';
import { Lesson } from './pages/Lesson';
import { CodePuzzle } from './pages/CodePuzzle';
import { PuzzleComplete } from './pages/PuzzleComplete';
import { PuzzlePractice } from './pages/PuzzlePractice';
import { MyProgress } from './pages/MyProgress';

function TheoryDojoIndex() {
  const [params] = useSearchParams();
  const hasLessonTarget = params.has('course') || params.has('lesson');
  return hasLessonTarget ? <Lesson /> : <TheoryDojoHome />;
}

export function TheoryDojoRoutes() {
  return (
    <ModuleErrorBoundary moduleName="Theory Dojo">
      <Routes>
        <Route index element={<TheoryDojoIndex />} />
        <Route path="puzzle" element={<CodePuzzle />} />
        <Route path="result/complete" element={<PuzzleComplete />} />
        <Route path="result/practice" element={<PuzzlePractice />} />
        <Route path="progress" element={<MyProgress />} />
        <Route path="*" element={<Navigate to="/theory-dojo" replace />} />
      </Routes>
    </ModuleErrorBoundary>
  );
}

export default TheoryDojoRoutes;
