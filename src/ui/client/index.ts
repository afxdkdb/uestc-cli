export { examDay, isActiveExam } from '../../modules/examData.js';
export { localElectionResults, otherSections } from './selection.js';
export {
  canAccessAuthModule,
  isAuthModule,
  isSessionInactive,
  normalizeSessionHealth,
  selectHydrationModules,
  shouldFetchPortalNotices,
  type HydrationModuleKey,
  type SessionHealth,
} from './sessionGuard.js';
export { initCampusExtensions } from './campusExtensions.js';
export { createStudyRoom } from './studyRoom.js';
export { initCharger } from './charger.js';
export { academicPlan, remainingPlan, targetGpa, graduationRoute, readLearningFile, studyCards, markStudyCard,
  estimateFinal, retakeImpact, auditGroups, reviewChapters, studySummary, answerEvidence, reviewLines, reviewMarkdown, reviewWord } from './degree.js';
export { initSelection } from './selection.js';
