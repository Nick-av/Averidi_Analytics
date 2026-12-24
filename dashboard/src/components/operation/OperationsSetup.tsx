'use client';

import DomainDashboardSetup,{type DomainDashboardSetupProps} from '../studio/DomainDashboardSetup';

export default function OperationsSetup(props:Omit<DomainDashboardSetupProps,'template'|'title'|'description'>){
 return <DomainDashboardSetup {...props} template="OPERATIONS" title="Operations dashboard" description="Analyze supported operational outcomes from the prepared dataset version." />;
}
