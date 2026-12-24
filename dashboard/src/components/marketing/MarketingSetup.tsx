'use client';

import DomainDashboardSetup from '../studio/DomainDashboardSetup';

export default function MarketingSetup(props:Omit<React.ComponentProps<typeof DomainDashboardSetup>,'template'|'title'|'description'>){
 return <DomainDashboardSetup {...props} template="MARKETING" title="Marketing dashboard" description="Analyze supported marketing outcomes from the prepared dataset version." />;
}
