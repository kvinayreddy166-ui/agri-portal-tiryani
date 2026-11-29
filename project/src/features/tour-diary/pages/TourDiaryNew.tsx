import React from 'react';
import { TourDiary } from './TourDiary';

/**
 * TourDiaryNew - Chromeless full-screen page for creating a new tour diary.
 * 
 * This is a separate page component that renders the TourDiary component
 * with startInEditor=true to directly open the editor interface.
 * 
 * Similar pattern to SeedDealerInspection, FertilizerDealerInspection pages.
 * 
 * Routing: /officer-toolkit/tour-diary-new
 */
export function TourDiaryNew() {
  return <TourDiary startInEditor />;
}
