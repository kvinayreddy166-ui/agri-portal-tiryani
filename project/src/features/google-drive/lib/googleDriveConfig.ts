/**
 * Google Drive Folder Structure Configuration for AGRONIX
 *
 * Maps document types to their respective Google Drive folder paths.
 * All documents are stored under the officer's "My Drive/AGRONIX/" folder.
 */

export type DocumentType =
  // Tour Diaries
  | 'tour_diary_pdf'
  | 'tour_diary_excel'

  // Statutory Documents
  | 'statutory_seed_form'
  | 'statutory_fertilizer_form'
  | 'statutory_pesticide_form'
  | 'seed_covering_letter'
  | 'fertilizer_covering_letter'
  | 'pesticide_covering_letter'

  // Inspection Reports
  | 'seed_dealer_inspection'
  | 'fertilizer_dealer_inspection'
  | 'insecticide_dealer_inspection'
  | 'inspection_report'

  // Sampling Reports
  | 'seed_sampling_report'
  | 'fertilizer_sampling_report'
  | 'pesticide_sampling_report'
  | 'reanalysis_report'

  // Enforcement Documents
  | 'show_cause_notice'
  | 'stop_sale_notice'
  | 'seizure_notice'

  // Dealer Documents
  | 'dealer_license'
  | 'dealer_registration'
  | 'dealer_permit'

  // Excel Reports
  | 'officer_report_excel'
  | 'inspection_excel'
  | 'analytics_excel'

  // Government Orders
  | 'government_order'
  | 'circular'
  | 'notification'

  // Other
  | 'other_document';

export interface DriveFolderMapping {
  documentType: DocumentType;
  folderPath: string;
  description: string;
}

/**
 * Drive folder structure:
 * My Drive/
 * └── AGRONIX/
 *     ├── 01. Tour Diaries/
 *     │   ├── 2026/
 *     │   └── 2027/
 *     ├── 02. Statutory Documents/
 *     │   ├── Seeds/
 *     │   ├── Fertilizers/
 *     │   └── Pesticides/
 *     ├── 03. Inspection Reports/
 *     ├── 04. Sampling Reports/
 *     ├── 05. Show Cause Notices/
 *     ├── 06. Dealer Documents/
 *     ├── 07. Excel Reports/
 *     ├── 08. Government Orders/
 *     └── 09. Other Documents/
 */
export const DRIVE_FOLDER_MAPPINGS: DriveFolderMapping[] = [
  // 01. Tour Diaries
  {
    documentType: 'tour_diary_pdf',
    folderPath: '01. Tour Diaries/{year}',
    description: 'Tour diary PDF reports organized by year',
  },
  {
    documentType: 'tour_diary_excel',
    folderPath: '01. Tour Diaries/{year}',
    description: 'Tour diary Excel reports organized by year',
  },

  // 02. Statutory Documents - Seeds
  {
    documentType: 'statutory_seed_form',
    folderPath: '02. Statutory Documents/Seeds',
    description: 'Seed statutory forms (Form J, K, P)',
  },
  {
    documentType: 'seed_covering_letter',
    folderPath: '02. Statutory Documents/Seeds',
    description: 'Seed sample covering letters',
  },

  // 02. Statutory Documents - Fertilizers
  {
    documentType: 'statutory_fertilizer_form',
    folderPath: '02. Statutory Documents/Fertilizers',
    description: 'Fertilizer statutory forms (Form J, K, P)',
  },
  {
    documentType: 'fertilizer_covering_letter',
    folderPath: '02. Statutory Documents/Fertilizers',
    description: 'Fertilizer sample covering letters',
  },

  // 02. Statutory Documents - Pesticides
  {
    documentType: 'statutory_pesticide_form',
    folderPath: '02. Statutory Documents/Pesticides',
    description: 'Pesticide statutory forms',
  },
  {
    documentType: 'pesticide_covering_letter',
    folderPath: '02. Statutory Documents/Pesticides',
    description: 'Pesticide sample covering letters',
  },

  // 03. Inspection Reports
  {
    documentType: 'seed_dealer_inspection',
    folderPath: '03. Inspection Reports',
    description: 'Seed dealer inspection reports',
  },
  {
    documentType: 'fertilizer_dealer_inspection',
    folderPath: '03. Inspection Reports',
    description: 'Fertilizer dealer inspection reports',
  },
  {
    documentType: 'insecticide_dealer_inspection',
    folderPath: '03. Inspection Reports',
    description: 'Insecticide dealer inspection reports',
  },
  {
    documentType: 'inspection_report',
    folderPath: '03. Inspection Reports',
    description: 'General inspection reports',
  },

  // 04. Sampling Reports
  {
    documentType: 'seed_sampling_report',
    folderPath: '04. Sampling Reports',
    description: 'Seed sampling analysis reports',
  },
  {
    documentType: 'fertilizer_sampling_report',
    folderPath: '04. Sampling Reports',
    description: 'Fertilizer sampling analysis reports',
  },
  {
    documentType: 'pesticide_sampling_report',
    folderPath: '04. Sampling Reports',
    description: 'Pesticide sampling analysis reports',
  },
  {
    documentType: 'reanalysis_report',
    folderPath: '04. Sampling Reports',
    description: 'Sample reanalysis reports',
  },

  // 05. Show Cause Notices
  {
    documentType: 'show_cause_notice',
    folderPath: '05. Show Cause Notices',
    description: 'Show cause notices issued to dealers',
  },
  {
    documentType: 'stop_sale_notice',
    folderPath: '05. Show Cause Notices',
    description: 'Stop sale notices',
  },
  {
    documentType: 'seizure_notice',
    folderPath: '05. Show Cause Notices',
    description: 'Seizure notices',
  },

  // 06. Dealer Documents
  {
    documentType: 'dealer_license',
    folderPath: '06. Dealer Documents',
    description: 'Dealer license documents',
  },
  {
    documentType: 'dealer_registration',
    folderPath: '06. Dealer Documents',
    description: 'Dealer registration documents',
  },
  {
    documentType: 'dealer_permit',
    folderPath: '06. Dealer Documents',
    description: 'Dealer permit documents',
  },

  // 07. Excel Reports
  {
    documentType: 'officer_report_excel',
    folderPath: '07. Excel Reports',
    description: 'Officer activity Excel reports',
  },
  {
    documentType: 'inspection_excel',
    folderPath: '07. Excel Reports',
    description: 'Inspection Excel exports',
  },
  {
    documentType: 'analytics_excel',
    folderPath: '07. Excel Reports',
    description: 'Analytics Excel reports',
  },

  // 08. Government Orders
  {
    documentType: 'government_order',
    folderPath: '08. Government Orders',
    description: 'Government orders (GOs)',
  },
  {
    documentType: 'circular',
    folderPath: '08. Government Orders',
    description: 'Department circulars',
  },
  {
    documentType: 'notification',
    folderPath: '08. Government Orders',
    description: 'Official notifications',
  },

  // 09. Other Documents
  {
    documentType: 'other_document',
    folderPath: '09. Other Documents',
    description: 'Uncategorized documents',
  },
];

/**
 * Get the Drive folder path for a given document type.
 * Supports dynamic year substitution for tour diaries.
 *
 * @param documentType - The type of document
 * @param year - Optional year for dynamic folder paths (e.g., tour diaries)
 * @returns The full folder path under AGRONIX/
 */
export function getDriveFolderPath(
  documentType: DocumentType,
  year?: number
): string {
  const mapping = DRIVE_FOLDER_MAPPINGS.find(m => m.documentType === documentType);
  if (!mapping) {
    return '09. Other Documents';
  }

  let path = mapping.folderPath;
  if (year && path.includes('{year}')) {
    path = path.replace('{year}', String(year));
  }

  return path;
}

/**
 * Get all document types that belong to a specific folder.
 *
 * @param folderPath - The folder path to filter by
 * @returns Array of document types in that folder
 */
export function getDocumentTypesByFolder(folderPath: string): DocumentType[] {
  return DRIVE_FOLDER_MAPPINGS
    .filter(m => m.folderPath === folderPath || m.folderPath.startsWith(folderPath.split('{year}')[0]))
    .map(m => m.documentType);
}
