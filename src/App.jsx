import React, { useState } from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { AppProvider, useApp } from './context/AppContext.jsx';
import { Layout } from './components/Layout.jsx';
import { Modal } from './components/CommonUI.jsx';
import { LoginPage } from './pages/LoginPage.jsx';
import { DashboardPage } from './pages/DashboardPage.jsx';
import {
  BranchMasterPage,
  LineInvestEntryPage,
  LineMasterPage,
  LineRoutePointPage,
} from './pages/MasterPages.jsx';
import { CustomerPage } from './pages/CustomerPage.jsx';
import { LoanEntryPage } from './pages/LoanEntryPage.jsx';
import { CollectionsPage } from './pages/CollectionsPage.jsx';
import { PendingListPage } from './pages/PendingListPage.jsx';
import { ReportsPage } from './pages/ReportsPage.jsx';
import { AccountsPage } from './pages/AccountsPage.jsx';
import {
  AttendancePage,
  SalarySlipPage,
  StaffMasterPage,
} from './pages/StaffPages.jsx';
import { MobileAppPage } from './pages/MobileAppPage.jsx';
import {
  CompanyProfilePage,
  LoanAppDesignPage,
  MultiLanguagePage,
  PrefixSettingsPage,
  ReceiptDesignPage,
} from './pages/SettingsPages.jsx';
import { ApprovalsHubModal } from './components/ApprovalsHubModal.jsx';
import { PassbookQRModal } from './components/PassbookQRModal.jsx';
import {
  BackupRestorePage,
  DeviceSecurityPage,
  DocumentVaultPage,
  LoanSchemeBuilderPage,
  ReferralTrackerPage,
} from './pages/Phase3ToolsPages.jsx';

function AppShell() {
  const { authUser, toast, applyNavFilter, clearNavFilter } = useApp();
  const [activePage, setActivePage] = useState('dashboard');
  const [preselectedLoanId, setPreselectedLoanId] = useState(null);
  const [mobileApkOpen, setMobileApkOpen] = useState(false);
  const [approvalsOpen, setApprovalsOpen] = useState(false);
  const [passbookOpen, setPassbookOpen] = useState(false);
  const [passbookQuery, setPassbookQuery] = useState('');

  const handleNavigate = (page, filterPayload = null) => {
    if (filterPayload) {
      applyNavFilter(filterPayload);
    } else {
      clearNavFilter();
    }
    setActivePage(page);
  };

  const handleQuickCollect = (loanId) => {
    clearNavFilter();
    setPreselectedLoanId(loanId);
    setActivePage('collections');
  };

  const handleOpenPassbookQR = (query = '') => {
    setPassbookQuery(query || '');
    setPassbookOpen(true);
  };

  const renderPage = () => {
    switch (activePage) {
      case 'dashboard':
        return <DashboardPage onNavigate={handleNavigate} onQuickCollect={handleQuickCollect} />;
      case 'master-branch':
        return <BranchMasterPage />;
      case 'master-line':
        return <LineMasterPage />;
      case 'master-line-route':
        return <LineRoutePointPage />;
      case 'master-line-invest':
        return <LineInvestEntryPage />;
      case 'master-vault':
        return <DocumentVaultPage />;
      case 'customer':
        return <CustomerPage onOpenPassbookQR={handleOpenPassbookQR} />;
      case 'loan-entry':
        return <LoanEntryPage onQuickCollect={handleQuickCollect} onOpenPassbookQR={handleOpenPassbookQR} />;
      case 'collections':
        return (
          <CollectionsPage
            preselectedLoanId={preselectedLoanId}
            onClearPreselected={() => setPreselectedLoanId(null)}
            onOpenApprovals={() => setApprovalsOpen(true)}
          />
        );
      case 'pending-list':
        return <PendingListPage onQuickCollect={handleQuickCollect} />;

      // Dedicated Reports Sidebar Dropdown Pages
      case 'report-collection':
        return <ReportsPage reportType="collection" />;
      case 'report-demand-vs-collection':
        return <ReportsPage reportType="demand-vs-collection" />;
      case 'report-outstanding':
        return <ReportsPage reportType="outstanding" />;
      case 'report-paid-nonpaid':
        return <ReportsPage reportType="paid-nonpaid" />;
      case 'report-customer-ledger':
        return <ReportsPage reportType="customer-ledger" />;
      case 'report-closed':
        return <ReportsPage reportType="closed" />;
      case 'report-branch-summary':
        return <ReportsPage reportType="branch-summary" />;
      case 'report-line-investment':
        return <ReportsPage reportType="line-investment" />;

      // Dedicated Accounts Sidebar Dropdown Pages
      case 'account-ledger-create':
        return <AccountsPage activeTab="ledger-create" />;
      case 'account-voucher-entry':
        return <AccountsPage activeTab="voucher-entry" />;
      case 'account-daybook':
        return <AccountsPage activeTab="daybook" />;
      case 'account-cashbook':
        return <AccountsPage activeTab="cashbook" />;
      case 'account-bankbook':
        return <AccountsPage activeTab="bankbook" />;
      case 'account-trial':
        return <AccountsPage activeTab="trial" />;
      case 'account-pnl':
        return <AccountsPage activeTab="pnl" />;
      case 'account-bs':
        return <AccountsPage activeTab="bs" />;

      case 'staff-master':
        return <StaffMasterPage />;
      case 'staff-attendance':
        return <AttendancePage />;
      case 'staff-salary':
        return <SalarySlipPage />;
      case 'staff-referrals':
        return <ReferralTrackerPage />;
      case 'staff-devices':
        return <DeviceSecurityPage />;
      case 'settings-company':
        return <CompanyProfilePage />;
      case 'settings-prefix':
        return <PrefixSettingsPage />;
      case 'settings-language':
        return <MultiLanguagePage />;
      case 'settings-receipt':
        return <ReceiptDesignPage />;
      case 'settings-loan-app':
        return <LoanAppDesignPage />;
      case 'settings-schemes':
        return <LoanSchemeBuilderPage />;
      case 'settings-backup':
        return <BackupRestorePage />;
      default:
        return <DashboardPage onNavigate={handleNavigate} onQuickCollect={handleQuickCollect} />;
    }
  };

  return (
    <>
      {!authUser ? (
        <LoginPage />
      ) : (
        <Layout
          activePage={activePage}
          setActivePage={handleNavigate}
          onQuickCollect={handleQuickCollect}
          onOpenMobileApk={() => setMobileApkOpen(true)}
          onOpenApprovals={() => setApprovalsOpen(true)}
          onOpenPassbookQR={handleOpenPassbookQR}
        >
          {renderPage()}
        </Layout>
      )}

      {/* Top-Bar Approvals Hub Modal */}
      <ApprovalsHubModal open={approvalsOpen} onClose={() => setApprovalsOpen(false)} />

      {/* Top-Bar Customer Passbook / QR Lookup Modal */}
      <PassbookQRModal
        open={passbookOpen}
        onClose={() => setPassbookOpen(false)}
        initialQuery={passbookQuery}
      />

      {/* Mobile App APK Hub Modal triggered from Top Header Bar */}
      <Modal
        open={mobileApkOpen}
        onClose={() => setMobileApkOpen(false)}
        title="Vasool360 Mobile App APK Hub"
        subtitle="React Native Admin & Collection Staff Android APKs synced live with your workspace"
        size="xl"
      >
        <MobileAppPage isModal />
      </Modal>

      {toast && (
        <div className="fixed bottom-5 right-5 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900/95 backdrop-blur-md text-white text-xs font-medium shadow-lg no-print">
          {toast.type === 'error' ? (
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
          ) : (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          )}
          <span>{toast.message}</span>
        </div>
      )}
    </>
  );
}

export default function App() {
  return (
    <AppProvider>
      <AppShell />
    </AppProvider>
  );
}
