'use client';

import DomainDashboardSetup,{type DomainDashboardSetupProps} from '../studio/DomainDashboardSetup';

export default function MarketingSetup(props:Omit<DomainDashboardSetupProps,'template'|'title'|'description'>){
 return <DomainDashboardSetup {...props} template="MARKETING" title="Marketing dashboard" description="Analyze supported marketing outcomes from the prepared dataset version." />;
}
