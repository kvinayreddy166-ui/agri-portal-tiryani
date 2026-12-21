import React from 'react';
import { Navigate } from 'react-router-dom';
import { isModuleHiddenForRole, useRoleModuleVisibility } from '../../shared/lib/roleModuleVisibility';
import { PageLoader, PublicReadOnlyShell, SafeSuspense } from './loading';
import {
  AgrochemicalDatabase,
  AgriInputs,
  ActsAndOrders,
  AcreageCalculator,
  Reports,
  CropAdminDashboard,
  CropManagement,
  CropPage,
  CropDoctor,
  Dashboard,
  DealerManagement,
  DealerStockPortal,
  Disclaimer,
  EnforcementTracker,
  QCDashboard,
  OfficeRecords,
  FarmCalculators,
  FarmerDatabase,
  Feedback,
  FeedbackAdmin,
  FarmMechanization,
  FertilizerCalculator,
  FertilizerDealerInspection,
  DocumentRepository,
  GosCirculars,
  InsecticideDealerInspection,
  InspectionCompliance,
  IrrigationCalculator,
  KnowledgeAnalytics,
  KnowledgeAssistant,
  KnowledgeCategories,
  KnowledgeDashboard,
  KnowledgeDocumentLibrary,
  KnowledgeDocumentViewer,
  KnowledgeProcessingQueue,
  KnowledgeSearch,
  KnowledgeSettings,
  KnowledgeUpload,
  LandingPage,
  LicenseServices,
  ModuleDirectory,
  OfficerContacts,
  OfficerContactsAdmin,
  OfficersToolkit,
  GovernmentPortalsPage,
  OfficerSignUp,
  ForgotPassword,
  PesticideCalculator,
  PlantPopulationCalculator,
  PrivacyPolicy,
  ProfitabilityCalculator,
  SeedDealerInspection,
  SeedRateCalculator,
  SecurityTrust,
  SoilHealthMeter,
  Settings,
  CommandCenter,
  StockReceiptsSales,
  SmartSampling,
  FormsLibrary,
  PublicOfficerTools,
  TermsConditions,
  TourDiary,
  TourDiaryNew,
  TourDiaryResume,
  UserManagement,
} from './lazyPages';


interface PageSwitchProps {
  currentPage: string;
  isAdminUser: boolean;
  isTestUser: boolean;
  isOfficerUser?: boolean;
  isElevatedOfficerUser?: boolean;
  officerDesignation?: string | null;
  onNavigate: (page: string) => void;
}

export function PageSwitch({ currentPage, isAdminUser, isTestUser, isOfficerUser = false, isElevatedOfficerUser = false, officerDesignation, onNavigate }: PageSwitchProps) {
  // Full-access officer can VIEW admin modules read-only; write/upload actions
  // stay gated by isAdminUser inside each page. Dealer/user management stay admin-only.
  const canViewAdminModules = isAdminUser || isElevatedOfficerUser;
  const hiddenModulesByRole = useRoleModuleVisibility();
  const isSupervisorHiddenForOfficer = isModuleHiddenForRole(
    hiddenModulesByRole,
    'supervisor-dashboard',
    officerDesignation,
    isAdminUser,
    isElevatedOfficerUser
  );
  if (
    !isAdminUser &&
    !isElevatedOfficerUser &&
    !['dashboard', 'settings', 'all-modules', 'landing', 'home'].includes(currentPage) &&
    isModuleHiddenForRole(hiddenModulesByRole, currentPage, officerDesignation, isAdminUser, isElevatedOfficerUser)
  ) {
    return <Dashboard />;
  }
  if (
    currentPage.startsWith('knowledge') &&
    !isAdminUser &&
    (isModuleHiddenForRole(hiddenModulesByRole, 'knowledge', officerDesignation, isAdminUser, isElevatedOfficerUser) ||
      ['knowledge-upload', 'knowledge-categories', 'knowledge-queue', 'knowledge-analytics', 'knowledge-settings'].includes(currentPage))
  ) {
    return <Dashboard />;
  }
  switch (currentPage) {
    case 'landing':
    case 'home':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <LandingPage />
        </SafeSuspense>
      );
    case 'register':
    case 'officer-register':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <OfficerSignUp />
        </SafeSuspense>
      );
    case 'forgot-password':
    case 'reset-password':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <ForgotPassword />
        </SafeSuspense>
      );
    case 'dashboard':
      return <Dashboard />;
    case 'stock-analytics':
      return canViewAdminModules ? (
        <SafeSuspense fallback={<PageLoader />}>
          <CommandCenter />
        </SafeSuspense>
      ) : (
        <Dashboard />
      );
    case 'stock-receipts-sales':
      return canViewAdminModules ? (
        <SafeSuspense fallback={<PageLoader />}>
          <StockReceiptsSales />
        </SafeSuspense>
      ) : (
        <Dashboard />
      );
    case 'dealer-portal':
      return <DealerStockPortal />;
    case 'dealers':
      // Officers manage their own dealers here; the elevated officer gets the
      // admin-added dealer directory. Admin uses Dealer Management instead.
      return isOfficerUser && !isAdminUser ? <DealerManagement /> : <Dashboard />;
    case 'dealer-management':
      return isAdminUser ? <DealerManagement scopeToCreator /> : <Dashboard />;
    case 'farmer-database':
      return canViewAdminModules ? <FarmerDatabase /> : <Dashboard />;
    case 'crops':
      return <CropManagement />;
    case 'crop-admin':
      return canViewAdminModules ? <CropAdminDashboard /> : <CropManagement />;
    case 'crop-cotton':
      return <CropPage cropType="cotton" />;
    case 'crop-paddy':
      return <CropPage cropType="paddy" />;
    case 'crop-maize':
      return <CropPage cropType="maize" />;
    case 'crop-pulses':
      return <CropPage cropType="pulses" />;
    case 'crop-oilseeds':
      return <CropPage cropType="oilseeds" />;
    case 'forms':
      return <SmartSampling />;
    case 'forms-library':
      return <FormsLibrary />;
    case 'gos-circulars':
      return <GosCirculars />;
    case 'farm-mechanization':
      return isAdminUser ? <FarmMechanization /> : <Dashboard />;
    case 'excel':
      return isAdminUser ? <OfficeRecords /> : <Dashboard />;
    case 'file-directory':
      return isAdminUser ? <DocumentRepository /> : <Dashboard />;
    case 'officer-toolkit':
    case 'field-tools':
      // Hub pages were removed from the authenticated menu — modules are top-level
      // entries now. Redirect any stale/history/back-navigation landing here.
      return <Navigate to="/dashboard" replace />;
    case 'officer-records':
      return <OfficersToolkit isAdmin={isAdminUser} isTestUser={isTestUser} isPublic={false} initialTab="records" fixedTab="records" />;
    case 'government-portals':
      return <GovernmentPortalsPage />;
    case 'license-services':
      return <LicenseServices />;
    case 'agrochemicals':
      return <AgrochemicalDatabase />;
    case 'agri-inputs':
      return <AgriInputs />;
    case 'farm-calculators':
      return <FarmCalculators />;
    case 'acreage-calculator':
      return <AcreageCalculator />;
    case 'fertilizer-calculator':
      return <FertilizerCalculator />;
    case 'crop-doctor':
      return <CropDoctor />;
    case 'pesticide-calculator':
      return <PesticideCalculator />;
    case 'plant-population-calculator':
      return <PlantPopulationCalculator />;
    case 'seed-rate-calculator':
      return <SeedRateCalculator />;
    case 'irrigation-calculator':
      return <IrrigationCalculator />;
    case 'profitability-calculator':
      return <ProfitabilityCalculator />;
    case 'soil-health-meter':
      return <SoilHealthMeter />;
    case 'acts-and-orders':
      return <ActsAndOrders />;
    case 'officer-contacts':
      return <OfficerContacts />;
    case 'officer-contacts-admin':
      return canViewAdminModules ? (
        <SafeSuspense fallback={<PageLoader />}>
          <OfficerContactsAdmin />
        </SafeSuspense>
      ) : (
        <Dashboard />
      );
    case 'tour-diary':
      return <TourDiary />;
    case 'tour-diary-new':
      return <TourDiaryNew />;
    case 'tour-diary-resume':
      return <TourDiaryResume />;
    case 'seed-dealer-inspection':
      return <SeedDealerInspection />;
    case 'fertilizer-dealer-inspection':
      return <FertilizerDealerInspection />;
    case 'insecticide-dealer-inspection':
      return <InsecticideDealerInspection />;
    case 'inspection-enforcement':
      return <InspectionCompliance />;
    case 'enforcement-tracker':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <EnforcementTracker />
        </SafeSuspense>
      );
    case 'supervisor-dashboard':
      return (isAdminUser || isElevatedOfficerUser || (isOfficerUser && !isSupervisorHiddenForOfficer)) ? (
        <SafeSuspense fallback={<PageLoader />}>
          <QCDashboard />
        </SafeSuspense>
      ) : (
        <Dashboard />
      );
    case 'analytics':
      return isElevatedOfficerUser ? <Reports /> : <Dashboard />;
    case 'settings':
      return <Settings />;
    case 'user-management':
      return isAdminUser ? (
        <SafeSuspense fallback={<PageLoader />}>
          <UserManagement />
        </SafeSuspense>
      ) : (
        <Dashboard />
      );
    case 'feedback':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <Feedback />
        </SafeSuspense>
      );
    case 'feedback-admin':
      return isAdminUser ? (
        <SafeSuspense fallback={<PageLoader />}>
          <FeedbackAdmin />
        </SafeSuspense>
      ) : (
        <Dashboard />
      );
    case 'all-modules':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <ModuleDirectory currentPage={currentPage} isAdminUser={isAdminUser} isOfficerUser={isOfficerUser} isElevatedOfficerUser={isElevatedOfficerUser} officerDesignation={officerDesignation} onNavigate={onNavigate} />
        </SafeSuspense>
      );
    case 'knowledge':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <KnowledgeDashboard />
        </SafeSuspense>
      );
    case 'knowledge-library':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <KnowledgeDocumentLibrary />
        </SafeSuspense>
      );
    case 'knowledge-upload':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <KnowledgeUpload />
        </SafeSuspense>
      );
    case 'knowledge-categories':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <KnowledgeCategories />
        </SafeSuspense>
      );
    case 'knowledge-queue':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <KnowledgeProcessingQueue />
        </SafeSuspense>
      );
    case 'knowledge-analytics':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <KnowledgeAnalytics />
        </SafeSuspense>
      );
    case 'knowledge-settings':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <KnowledgeSettings />
        </SafeSuspense>
      );
    case 'knowledge-assistant':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <KnowledgeAssistant />
        </SafeSuspense>
      );
    case 'knowledge-search':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <KnowledgeSearch />
        </SafeSuspense>
      );
    case 'knowledge-viewer':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <KnowledgeDocumentViewer />
        </SafeSuspense>
      );
    case 'disclaimer':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <Disclaimer />
        </SafeSuspense>
      );
    case 'privacy-policy':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <PrivacyPolicy />
        </SafeSuspense>
      );
    case 'terms-conditions':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <TermsConditions />
        </SafeSuspense>
      );
    case 'security-trust':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <SecurityTrust />
        </SafeSuspense>
      );
    default:
      return <Dashboard />;
  }
}

interface PublicPageSwitchProps {
  currentPage: string;
  onPublicShellHome: () => void;
}

function PublicToolkitPage({ children, hideLogo = false }: { children: React.ReactNode; hideLogo?: boolean }) {
  return (
    <main>
      <SafeSuspense fallback={<PageLoader hideLogo={hideLogo} />}>
        {children}
      </SafeSuspense>
    </main>
  );
}

// Pages reachable without authentication. Returns null when the page is not public.
export function PublicPageSwitch({ currentPage, onPublicShellHome }: PublicPageSwitchProps) {
  switch (currentPage) {
    case 'landing':
    case 'home':
      return (
        <SafeSuspense fallback={<PageLoader />}>
          <LandingPage />
        </SafeSuspense>
      );
    case 'register':
    case 'officer-register':
      return <PublicToolkitPage><OfficerSignUp /></PublicToolkitPage>;
    case 'forgot-password':
    case 'reset-password':
      return <PublicToolkitPage><ForgotPassword /></PublicToolkitPage>;
    case 'dealers':
      return (
        <PublicReadOnlyShell title="Dealers Directory" onHome={onPublicShellHome}>
          <DealerManagement />
        </PublicReadOnlyShell>
      );
    case 'officer-toolkit':
      return <PublicToolkitPage><OfficersToolkit isAdmin={false} isTestUser={false} isPublic={true} /></PublicToolkitPage>;
    case 'forms':
    case 'forms-library':
      return <PublicToolkitPage><PublicOfficerTools /></PublicToolkitPage>;
    case 'license-services':
      return <PublicToolkitPage><LicenseServices /></PublicToolkitPage>;
    case 'agrochemicals':
      return <PublicToolkitPage><AgrochemicalDatabase /></PublicToolkitPage>;
    case 'agri-inputs':
      return <PublicToolkitPage><AgriInputs /></PublicToolkitPage>;
    case 'farm-calculators':
      return <PublicToolkitPage><FarmCalculators /></PublicToolkitPage>;
    case 'acreage-calculator':
      return <PublicToolkitPage hideLogo><AcreageCalculator /></PublicToolkitPage>;
    case 'fertilizer-calculator':
      return <PublicToolkitPage hideLogo><FertilizerCalculator /></PublicToolkitPage>;
    case 'crop-doctor':
      return <PublicToolkitPage><CropDoctor /></PublicToolkitPage>;
    case 'pesticide-calculator':
      return <PublicToolkitPage><PesticideCalculator /></PublicToolkitPage>;
    case 'plant-population-calculator':
      return <PublicToolkitPage><PlantPopulationCalculator /></PublicToolkitPage>;
    case 'seed-rate-calculator':
      return <PublicToolkitPage><SeedRateCalculator /></PublicToolkitPage>;
    case 'irrigation-calculator':
      return <PublicToolkitPage><IrrigationCalculator /></PublicToolkitPage>;
    case 'profitability-calculator':
      return <PublicToolkitPage><ProfitabilityCalculator /></PublicToolkitPage>;
    case 'soil-health-meter':
      return <PublicToolkitPage><SoilHealthMeter /></PublicToolkitPage>;
    case 'acts-and-orders':
      return <PublicToolkitPage><ActsAndOrders /></PublicToolkitPage>;
    case 'officer-contacts':
      return <PublicToolkitPage><OfficerContacts /></PublicToolkitPage>;
    case 'tour-diary':
      return <PublicToolkitPage><TourDiary /></PublicToolkitPage>;
    case 'tour-diary-new':
      return <PublicToolkitPage><TourDiaryNew /></PublicToolkitPage>;
    case 'tour-diary-resume':
      return <PublicToolkitPage><TourDiaryResume /></PublicToolkitPage>;
    case 'seed-dealer-inspection':
      return <PublicToolkitPage><SeedDealerInspection /></PublicToolkitPage>;
    case 'fertilizer-dealer-inspection':
      return <PublicToolkitPage><FertilizerDealerInspection /></PublicToolkitPage>;
    case 'insecticide-dealer-inspection':
      return <PublicToolkitPage><InsecticideDealerInspection /></PublicToolkitPage>;
    case 'inspection-enforcement':
      return <PublicToolkitPage><InspectionCompliance /></PublicToolkitPage>;
    case 'disclaimer':
      return <PublicToolkitPage><Disclaimer /></PublicToolkitPage>;
    case 'privacy-policy':
      return <PublicToolkitPage><PrivacyPolicy /></PublicToolkitPage>;
    case 'terms-conditions':
      return <PublicToolkitPage><TermsConditions /></PublicToolkitPage>;
    case 'security-trust':
      return <PublicToolkitPage><SecurityTrust /></PublicToolkitPage>;
    default:
      return null;
  }
}
