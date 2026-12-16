# Theory Dojo Module — Frontend Documentation

## 1. Purpose

**Theory Dojo** is DevCraft's interactive learning module. It combines structured lesson notes, an interactive HTML5 lesson video player with mid-video checkpoint quiz popups, multi-question code fill-in-the-blank puzzles, graded review screens, and learner progress tracking.

---

## 2. Frontend Architecture

```
src/modules/theory-dojo/
├── TheoryDojoRoutes.tsx      # Nested module routes wrapped in ModuleErrorBoundary
├── index.ts                  # Public barrel exports
├── pages/
│   ├── Lesson.tsx            # Lesson view (header, sidebar, notes/video tabs, actions)
│   ├── CodePuzzle.tsx        # Multi-question puzzle runner & submission
│   ├── PuzzleComplete.tsx    # Passed (100%) summary + expandable answer review
│   ├── PuzzlePractice.tsx    # Partial-score feedback + missed topics review
│   └── MyProgress.tsx        # Stats, streak/weekly activity, filterable attempt history
├── components/
│   ├── lesson/               # LessonHeader, CourseSidebar, LessonContentPanel,
│   │                         # NotesPanel, VideoPanel, VideoPlayer, CheckpointModal
│   ├── code/                 # CodeBlock (syntax highlighting + __BLANK__ slot)
│   ├── puzzle/               # QuestionStepper, HintPanel
│   ├── result/               # ScoreSegments, AnswerReviewItem
│   └── progress/             # ProgressRow, ScorePill, StatusLabel
├── hooks/
│   └── usePuzzle.ts          # Puzzle index navigation, answer map, and step state
├── services/
│   └── theoryDojoApi.ts      # Dedicated REST client & response mappers
├── types/
│   └── learning.ts           # TypeScript interfaces for lessons, video, puzzles, progress
└── utils/
    ├── highlightCode.ts
    ├── math.ts
    └── puzzle.ts
```

---

## 3. Learner Journey & Routes

| Route | Page Component | Purpose |
| :--- | :--- | :--- |
| `/theory-dojo` | `Lesson` | Loads course curriculum, active lesson (`?lesson=`), and `Notes` / `Video lesson` (`?tab=video`) view |
| `/theory-dojo/puzzle` | `CodePuzzle` | Loads lesson puzzles (`?lesson=`) and submits answers to backend grading |
| `/theory-dojo/result/complete` | `PuzzleComplete` | Displays 100% completion score, streak update, next-lesson navigation, and answer review |
| `/theory-dojo/result/practice` | `PuzzlePractice` | Displays partial score, missed topics, retry link, and per-question review |
| `/theory-dojo/progress` | `MyProgress` | Displays completed lessons, daily streak, weekly activity bars, and attempt history |

---

## 4. API Integration Approach

All Theory Dojo data is fetched and graded through `src/services/theoryDojoApi.ts` using `VITE_THEORY_DOJO_API_URL` (defaulting to `http://localhost:5001/api`).

### Implemented Service Endpoints (`devcraft-theory-dojo-backend`)
- `POST /api/auth/session` — Issues a signed session token (stored in memory in `theoryDojoApi.ts`). Note: `src/utils/auth.ts` in the shared shell currently stores a placeholder learner profile in `localStorage` until DevCraft's shared Auth service is integrated.
- `GET /api/courses/:courseId` — Fetches course metadata.
- `GET /api/lessons?courseId=...` — Fetches ordered lesson list.
- `GET /api/lessons/:lessonId` — Fetches lesson notes, resources, video metadata, timeline markers, and checkpoint prompts (correct answers omitted).
- `POST /api/lessons/:lessonId/checkpoint/verify` — Server-side verification for mid-video checkpoint popups.
- `GET /api/puzzles?courseId=...&lessonId=...` — Fetches puzzle prompts without exposing accepted answers.
- `POST /api/puzzles/submit` — Grades full lesson puzzle attempts on the backend, prevents duplicate XP, persists attempt records, and returns per-question review feedback.
- `GET /api/progress?courseId=...` — Fetches authenticated learner stats, weekly activity, insight, and attempt history.

### Planned Platform Integration
- Replace the temporary `POST /api/auth/session` bridge with DevCraft's unified platform authentication token once the Auth module is merged into `develop`.
