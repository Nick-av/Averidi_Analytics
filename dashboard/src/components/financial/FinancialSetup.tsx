'use client';

import DomainDashboardSetup,{type DomainDashboardSetupProps} from '../studio/DomainDashboardSetup';

export default function FinancialSetup(props:Omit<DomainDashboardSetupProps,'template'|'title'|'description'>){
 return <DomainDashboardSetup {...props} template="FINANCIAL" title="Finance dashboard" description="Analyze supported financial outcomes from the prepared dataset version." />;
}
