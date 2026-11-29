import React from 'react';
import { useSearchParams } from 'react-router-dom';
import { TourDiary } from './TourDiary';

/**
 * TourDiaryResume - Chromeless full-screen page for resuming a draft tour diary.
 * 
 * This is a separate page component that renders the TourDiary component
 * with startInEditor=true and resumeDraft=true to open the editor in resume mode.
 * 
 * Accepts optional draftId query parameter: ?draftId=<draft-id>
 * 
 * Similar pattern to SeedDealerInspection, FertilizerDealerInspection pages.
 * 
 * Routing: /officer-toolkit/tour-diary-resume?draftId=<id>
 */
export function TourDiaryResume() {
  const [searchParams] = useSearchParams();
  const draftId = searchParams.get('draftId') || undefined;

  return <TourDiary startInEditor resumeDraft initialDraftId={draftId} />;
}
